/* ============================================================================
 * node-ocr.js — 桌面端（Electron / Node）本机离线 OCR 驱动（零第三方依赖、不联网）
 *
 * 三平台原生能力路由：
 *   - Windows 10/11：系统内置 WinRT Windows.Media.Ocr（zh-Hans-CN / zh-Hant / 用户语言）
 *   - macOS 10.15+ ：系统内置 Apple Vision VNRecognizeTextRequest（zh-Hans / zh-Hant / en-US）
 *   - Linux        ：本机 tesseract CLI（若已安装 chi_sim / eng，输出 TSV 坐标）
 *
 * 统一输出格式（与 Android ML Kit 桥 SakuraBridge.ocrImage 完全一致，额外附带词级 els 坐标）：
 *   { ok: true, width, height, lines: [{ t, x, y, w, h, els: [{ t, x, y, w, h }] }] }
 * ==========================================================================*/
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');

let availCache = null;

function execAsync(cmd, args, opts) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, Object.assign({ timeout: 35000, maxBuffer: 16 * 1024 * 1024, windowsHide: true }, opts || {}),
      (err, stdout, stderr) => {
        if (err) {
          err.stdout = stdout;
          err.stderr = stderr;
          reject(err);
          return;
        }
        resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
      });
  });
}

function psEncoded(script) {
  return Buffer.from(script, 'utf16le').toString('base64');
}

function isCjkChar(ch) {
  if (!ch) return false;
  const code = ch.codePointAt(0);
  return (code >= 0x2E80 && code <= 0x9FFF) ||
    (code >= 0xF900 && code <= 0xFAFF) ||
    (code >= 0xFF00 && code <= 0xFFEF);
}

/* WinRT OcrEngine 对中文会把每个汉字拆成一个 OcrWord，默认 OcrLine.Text 会在每个汉字之间加空格。
   这里按相邻词块的真实像素间距智能拼接：同格紧邻汉字直接相连，跨列大间距保留空格并输出 els 供分列。 */
function joinOcrElements(els) {
  if (!Array.isArray(els) || !els.length) return '';
  let out = String(els[0].t || '');
  for (let i = 1; i < els.length; i++) {
    const prev = els[i - 1];
    const cur = els[i];
    const pt = String(prev.t || '');
    const ct = String(cur.t || '');
    if (!ct) continue;
    const refH = Math.max(8, Number(prev.h) || 16, Number(cur.h) || 16);
    const gap = (Number(cur.x) || 0) - ((Number(prev.x) || 0) + (Number(prev.w) || 0));
    const prevLast = pt[pt.length - 1];
    const curFirst = ct[0];
    const bothCjk = isCjkChar(prevLast) && isCjkChar(curFirst);
    const cjkPunct = isCjkChar(prevLast) || isCjkChar(curFirst);
    if (gap > refH * 1.35) {
      out += ' ' + ct;
    } else if (bothCjk || (cjkPunct && gap <= refH * 0.45)) {
      out += ct;
    } else if (gap <= refH * 0.22) {
      out += ct;
    } else {
      out += ' ' + ct;
    }
  }
  return out.trim();
}

async function checkWindowsOcr() {
  const script = [
    '$ProgressPreference = "SilentlyContinue"',
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    'Add-Type -AssemblyName System.Runtime.WindowsRuntime',
    '$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]',
    '$null = [Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]',
    '$tags = @("zh-Hans-CN","zh-CN","zh-Hans","zh-Hant-TW","zh-TW")',
    'foreach ($t in $tags) {',
    '  $l = New-Object Windows.Globalization.Language($t)',
    '  if ([Windows.Media.Ocr.OcrEngine]::IsLanguageSupported($l)) { Write-Output "OK:$t"; exit 0 }',
    '}',
    '$e = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()',
    'if ($e -ne $null) { Write-Output "OK:profile"; exit 0 }',
    'Write-Output "NO"'
  ].join('\n');
  try {
    const { stdout } = await execAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', psEncoded(script)], { timeout: 10000 });
    return stdout.trim().indexOf('OK:') === 0;
  } catch (e) {
    return false;
  }
}

async function checkDarwinOcr() {
  try {
    if (!fs.existsSync('/usr/bin/swift')) return false;
    /* 仅检查 swift 存在不够：还要确认 Vision 框架可编译，否则 ocrAvailable 误报 true */
    await execAsync('/usr/bin/swift', ['-e', 'import Foundation; import Vision; import AppKit'], { timeout: 20000 });
    return true;
  } catch (e) {
    return false;
  }
}

async function checkLinuxOcr() {
  try {
    const { stdout } = await execAsync('tesseract', ['--list-langs'], { timeout: 5000 });
    return /chi_sim|chi_tra|eng/i.test(stdout);
  } catch (e) {
    return false;
  }
}

async function ocrAvailable() {
  if (availCache === true) return true;
  let ok = false;
  if (process.platform === 'win32') ok = await checkWindowsOcr();
  else if (process.platform === 'darwin') ok = await checkDarwinOcr();
  else if (process.platform === 'linux') ok = await checkLinuxOcr();
  /* 只缓存成功结果：首次检测因临时故障失败时不永久锁死，下次可重试 */
  if (ok) availCache = true;
  return ok;
}

/* PowerShell / Swift 输出可能夹杂进度或编译告警，取最后一行合法 JSON */
function parseOcrJson(stdout, label) {
  const lines = String(stdout || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].charAt(0) !== '{' || lines[i].slice(-1) !== '}') continue;
    try { return JSON.parse(lines[i]); } catch (e) { /* 继续向前找 */ }
  }
  throw new Error(label + '返回了无法解析的结果');
}

function decodeDataUrl(dataUrl) {
  const s = String(dataUrl || '').trim();
  const m = s.match(/^data:image\/(png|jpe?g|webp|bmp);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m) {
    const comma = s.indexOf(',');
    if (comma < 0) return null;
    try {
      const buf = Buffer.from(s.slice(comma + 1), 'base64');
      return buf.length > 16 ? { ext: '.jpg', buf } : null;
    } catch (e) { return null; }
  }
  const kind = m[1].toLowerCase();
  const ext = kind === 'png' ? '.png' : kind === 'webp' ? '.webp' : kind === 'bmp' ? '.bmp' : '.jpg';
  const buf = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
  return buf.length > 16 ? { ext, buf } : null;
}

async function runWindowsOcr(imgPath) {
  const script = [
    '$ErrorActionPreference = "Stop"',
    '$ProgressPreference = "SilentlyContinue"',
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    'Add-Type -AssemblyName System.Runtime.WindowsRuntime',
    '$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]',
    '$null = [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]',
    '$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]',
    '$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics, ContentType = WindowsRuntime]',
    '$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]',
    '$null = [Windows.Media.Ocr.OcrResult, Windows.Foundation, ContentType = WindowsRuntime]',
    '$null = [Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]',
    '$asTaskGeneric = @([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {',
    '  $_.Name -eq "AsTask" -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like "IAsyncOperation*"',
    '})[0]',
    'function Await($WinRtTask, $ResultType) {',
    '  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)',
    '  $netTask = $asTask.Invoke($null, @($WinRtTask))',
    '  $netTask.Wait(-1) | Out-Null',
    '  return $netTask.Result',
    '}',
    '$path = $env:SAKURA_OCR_PATH',
    '$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])',
    '$stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])',
    'try {',
    '  $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])',
    '  $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])',
    '  $w = $bitmap.PixelWidth; $h = $bitmap.PixelHeight',
    '} finally {',
    '  if ($stream -ne $null) { $stream.Dispose() }',
    '}',
    '$engine = $null',
    'foreach ($tag in @("zh-Hans-CN","zh-CN","zh-Hans","zh-Hant-TW","zh-TW")) {',
    '  $lang = New-Object Windows.Globalization.Language($tag)',
    '  if ([Windows.Media.Ocr.OcrEngine]::IsLanguageSupported($lang)) {',
    '    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)',
    '    if ($engine -ne $null) { break }',
    '  }',
    '}',
    'if ($engine -eq $null) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }',
    'if ($engine -eq $null) { throw "未找到系统离线 OCR 语言包" }',
    '$res = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])',
    '$lines = New-Object System.Collections.Generic.List[object]',
    'foreach ($ln in $res.Lines) {',
    '  $els = New-Object System.Collections.Generic.List[object]',
    '  $minX = [double]::PositiveInfinity; $minY = [double]::PositiveInfinity',
    '  $maxX = 0.0; $maxY = 0.0',
    '  foreach ($wd in $ln.Words) {',
    '    $r = $wd.BoundingRect',
    '    if ($r.X -lt $minX) { $minX = $r.X }',
    '    if ($r.Y -lt $minY) { $minY = $r.Y }',
    '    if (($r.X + $r.Width) -gt $maxX) { $maxX = $r.X + $r.Width }',
    '    if (($r.Y + $r.Height) -gt $maxY) { $maxY = $r.Y + $r.Height }',
    '    $els.Add(@{ t = $wd.Text; x = [Math]::Round($r.X); y = [Math]::Round($r.Y); w = [Math]::Max(1, [Math]::Round($r.Width)); h = [Math]::Max(1, [Math]::Round($r.Height)) })',
    '  }',
    '  if ($els.Count -gt 0) {',
    '    $lines.Add(@{ t = $ln.Text; x = [Math]::Round($minX); y = [Math]::Round($minY); w = [Math]::Max(1, [Math]::Round($maxX - $minX)); h = [Math]::Max(1, [Math]::Round($maxY - $minY)); els = $els })',
    '  }',
    '}',
    '$out = @{ ok = $true; width = $w; height = $h; lines = $lines }',
    '$out | ConvertTo-Json -Depth 6 -Compress'
  ].join('\n');

  const env = Object.assign({}, process.env, { SAKURA_OCR_PATH: imgPath });
  const { stdout } = await execAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', psEncoded(script)], { env });
  const parsed = parseOcrJson(stdout, 'Windows 离线 OCR');
  const lines = (parsed.lines || []).map(ln => {
    const els = Array.isArray(ln.els) ? ln.els : [];
    const smartText = els.length ? joinOcrElements(els) : String(ln.t || '').trim();
    return {
      t: smartText || String(ln.t || '').trim(),
      x: Number(ln.x) || 0,
      y: Number(ln.y) || 0,
      w: Math.max(1, Number(ln.w) || 1),
      h: Math.max(1, Number(ln.h) || 1),
      els
    };
  }).filter(ln => ln.t);
  return { ok: true, width: Number(parsed.width) || 0, height: Number(parsed.height) || 0, lines };
}

async function runDarwinOcr(imgPath) {
  const swiftCode = [
    'import Foundation',
    'import Vision',
    'import AppKit',
    'let path = ProcessInfo.processInfo.environment["SAKURA_OCR_PATH"] ?? ""',
    'guard let img = NSImage(contentsOfFile: path),',
    '      let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else {',
    '  print("{\\"ok\\":false,\\"error\\":\\"图片解码失败\\"}"); exit(0)',
    '}',
    'let w = Double(cg.width), h = Double(cg.height)',
    'let req = VNRecognizeTextRequest()',
    'req.recognitionLevel = .accurate',
    'req.recognitionLanguages = ["zh-Hans", "zh-Hant", "en-US"]',
    'req.usesLanguageCorrection = true',
    'let handler = VNImageRequestHandler(cgImage: cg, options: [:])',
    'do { try handler.perform([req]) } catch {',
    '  print("{\\"ok\\":false,\\"error\\":\\"识别失败\\"}"); exit(0)',
    '}',
    'var lines: [[String: Any]] = []',
    'for obs in (req.results ?? []) {',
    '  guard let top = obs.topCandidates(1).first else { continue }',
    '  let b = obs.boundingBox',
    '  let x = Int(round(b.origin.x * w))',
    '  let y = Int(round((1.0 - b.origin.y - b.size.height) * h))',
    '  let bw = max(1, Int(round(b.size.width * w)))',
    '  let bh = max(1, Int(round(b.size.height * h)))',
    '  lines.append(["t": top.string, "x": x, "y": y, "w": bw, "h": bh])',
    '}',
    'let out: [String: Any] = ["ok": true, "width": Int(w), "height": Int(h), "lines": lines]',
    'let data = try JSONSerialization.data(withJSONObject: out)',
    'print(String(data: data, encoding: .utf8)!)'
  ].join('\n');
  const env = Object.assign({}, process.env, { SAKURA_OCR_PATH: imgPath });
  const { stdout } = await execAsync('/usr/bin/swift', ['-e', swiftCode], { env });
  const parsed = parseOcrJson(stdout, 'macOS 离线 OCR');
  if (!parsed || parsed.ok === false) throw new Error((parsed && parsed.error) || '识别失败');
  return parsed;
}

async function runLinuxOcr(imgPath) {
  let lang = 'chi_sim+eng';
  try {
    const { stdout: langs } = await execAsync('tesseract', ['--list-langs'], { timeout: 5000 });
    if (!/chi_sim/i.test(langs)) lang = /chi_tra/i.test(langs) ? 'chi_tra+eng' : 'eng';
  } catch (e) { /* 默认 */ }
  const { stdout } = await execAsync('tesseract', [imgPath, 'stdout', '-l', lang, '--psm', '6', 'tsv']);
  const rows = stdout.split(/\r?\n/).slice(1);
  let width = 0, height = 0;
  const groups = new Map();
  for (const row of rows) {
    const cols = row.split('\t');
    if (cols.length < 12) continue;
    const level = Number(cols[0]);
    const x = Number(cols[6]) || 0, y = Number(cols[7]) || 0;
    const w = Number(cols[8]) || 0, h = Number(cols[9]) || 0;
    const conf = Number(cols[10]);
    const text = (cols[11] || '').trim();
    if (level === 1 && w > 0 && h > 0) { width = w; height = h; continue; }
    if (level !== 5 || !text || conf < 15) continue;
    const key = cols[1] + '_' + cols[2] + '_' + cols[4];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ t: text, x, y, w: Math.max(1, w), h: Math.max(1, h) });
  }
  const lines = [];
  groups.forEach(els => {
    els.sort((a, b) => a.x - b.x);
    const minX = Math.min(...els.map(e => e.x));
    const minY = Math.min(...els.map(e => e.y));
    const maxX = Math.max(...els.map(e => e.x + e.w));
    const maxY = Math.max(...els.map(e => e.y + e.h));
    const t = joinOcrElements(els);
    if (t) lines.push({ t, x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY), els });
  });
  return { ok: true, width, height, lines };
}

async function ocrImage(dataUrl) {
  const decoded = decodeDataUrl(dataUrl);
  if (!decoded) throw new Error('图片数据无效');
  const tmpFile = path.join(os.tmpdir(), 'sakura-ocr-' + process.pid + '-' + Date.now() + '-' + crypto.randomBytes(4).toString('hex') + decoded.ext);
  fs.writeFileSync(tmpFile, decoded.buf);
  try {
    if (process.platform === 'win32') return await runWindowsOcr(tmpFile);
    if (process.platform === 'darwin') return await runDarwinOcr(tmpFile);
    if (process.platform === 'linux') return await runLinuxOcr(tmpFile);
    throw new Error('当前系统暂不支持本机离线图片识别');
  } finally {
    try { if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile); } catch (e) { /* 忽略清理异常 */ }
  }
}

module.exports = { ocrAvailable, ocrImage, joinOcrElements, decodeDataUrl };
