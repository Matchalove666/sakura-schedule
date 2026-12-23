#!/usr/bin/env node
/**
 * sync-schools.mjs — 从开源高校教务适配仓库增量抓取、清洗并合并高校教务网址
 *
 * 数据来源（均遵循各自开源协议）：
 *   1. ShiGuangSchedule/shiguang_warehouse (MIT License)
 *   2. ThaiCao/WakeupSchedule_Kotlin (Apache-2.0 License)
 *
 * 用法：
 *   node tools/sync-schools.mjs [--shiguang <本地目录>] [--wakeup <本地SchoolListActivity.kt>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const SCHOOLS_JS = path.join(ROOT, 'assets', 'js', 'schools.js');
const RULES_JSON = path.join(ROOT, 'rules', 'schools.json');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

function argOf(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : '';
}

const normName = s => String(s || '')
  .replace(/\s+/g, '')
  .replace(/\(/g, '（')
  .replace(/\)/g, '）')
  .replace(/（[^）]*入口[^）]*）$/g, '')
  .trim();

const BAD_HOST = /(support\.qq\.com|github\.com|gitee\.com|bilibili\.com|zhihu\.com|baidu\.com|qq\.com|127\.0\.0\.1|localhost)/i;

function cleanUrl(raw) {
  let u = String(raw || '').trim().replace(/^["']|["']$/g, '').trim();
  if (!/^https?:\/\/[a-zA-Z0-9.-]+/.test(u)) return '';
  if (BAD_HOST.test(u)) return '';
  return u;
}

function guessProtocol(url, hintText, wakeupType) {
  const wt = String(wakeupType || '');
  if (/TYPE_ZF_NEW|TYPE_ZF\b/.test(wt)) return 'zf_new';
  if (/TYPE_QZ/.test(wt)) return 'qz';
  if (/TYPE_URP/.test(wt)) return 'urp';

  const txt = (String(url || '') + ' ' + String(hintText || '')).toLowerCase();
  if (/jwglxt|xtgl\/login|zhengfang|正方|新正方/.test(txt)) return 'zf_new';
  if (/jsxsd|qzdatasoft|强智|logon\.do/.test(txt)) return 'qz';
  if (/\/urp|urp|student\/courseselect|综合教务/.test(txt)) return 'urp';
  if (/kingo|青果|jwweb/.test(txt)) return 'kingo';
  if (/chaoxing|超星/.test(txt)) return 'chaoxing';
  if (/wisedu|金智/.test(txt)) return 'wisedu';
  if (/ehall|servicehall|jwapp|authserver|cas\/login|ids\.|统一身份|服务大厅/.test(txt)) return 'servicehall';
  return 'custom';
}

const PROVINCES = [
  '北京', '天津', '河北', '山西', '内蒙古', '辽宁', '吉林', '黑龙江',
  '上海', '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南',
  '湖北', '湖南', '广东', '广西', '海南', '重庆', '四川', '贵州',
  '云南', '西藏', '陕西', '甘肃', '青海', '宁夏', '新疆'
];

const CITY_TO_PROV = {
  '广州': '广东', '深圳': '广东', '珠海': '广东', '佛山': '广东', '汕头': '广东', '东莞': '广东', '湛江': '广东', '惠州': '广东', '中山': '广东',
  '南京': '江苏', '苏州': '江苏', '无锡': '江苏', '常州': '江苏', '徐州': '江苏', '南通': '江苏', '扬州': '江苏', '镇江': '江苏', '淮安': '江苏', '盐城': '江苏', '泰州': '江苏',
  '杭州': '浙江', '宁波': '浙江', '温州': '浙江', '绍兴': '浙江', '嘉兴': '浙江', '金华': '浙江', '湖州': '浙江', '台州': '浙江', '丽水': '浙江',
  '武汉': '湖北', '宜昌': '湖北', '襄阳': '湖北', '荆州': '湖北', '黄石': '湖北', '孝感': '湖北',
  '长沙': '湖南', '湘潭': '湖南', '衡阳': '湖南', '株洲': '湖南', '岳阳': '湖南', '常德': '湖南', '邵阳': '湖南',
  '成都': '四川', '绵阳': '四川', '南充': '四川', '泸州': '四川', '宜宾': '四川', '乐山': '四川', '内江': '四川', '德阳': '四川',
  '西安': '陕西', '延安': '陕西', '咸阳': '陕西', '宝鸡': '陕西', '汉中': '陕西', '渭南': '陕西',
  '济南': '山东', '青岛': '山东', '烟台': '山东', '威海': '山东', '淄博': '山东', '潍坊': '山东', '临沂': '山东', '济宁': '山东', '泰安': '山东', '聊城': '山东', '滨州': '山东', '德州': '山东', '曲阜': '山东',
  '郑州': '河南', '开封': '河南', '洛阳': '河南', '新乡': '河南', '安阳': '河南', '南阳': '河南', '信阳': '河南', '商丘': '河南', '周口': '河南', '许昌': '河南', '平顶山': '河南',
  '合肥': '安徽', '芜湖': '安徽', '蚌埠': '安徽', '淮南': '安徽', '安庆': '安徽', '阜阳': '安徽', '宿州': '安徽', '滁州': '安徽', '马鞍山': '安徽', '黄山': '安徽',
  '福州': '福建', '厦门': '福建', '泉州': '福建', '漳州': '福建', '莆田': '福建', '三明': '福建', '龙岩': '福建',
  '南昌': '江西', '赣州': '江西', '九江': '江西', '景德镇': '江西', '上饶': '江西', '宜春': '江西', '吉安': '江西',
  '沈阳': '辽宁', '大连': '辽宁', '鞍山': '辽宁', '锦州': '辽宁', '抚顺': '辽宁', '丹东': '辽宁', '辽阳': '辽宁',
  '长春': '吉林', '延边': '吉林', '通化': '吉林', '白城': '吉林',
  '哈尔滨': '黑龙江', '大庆': '黑龙江', '齐齐哈尔': '黑龙江', '佳木斯': '黑龙江', '牡丹江': '黑龙江', '绥化': '黑龙江',
  '石家庄': '河北', '保定': '河北', '唐山': '河北', '秦皇岛': '河北', '邯郸': '河北', '沧州': '河北', '廊坊': '河北', '张家口': '河北', '承德': '河北', '邢台': '河北', '衡水': '河北',
  '太原': '山西', '大同': '山西', '运城': '山西', '长治': '山西', '晋中': '山西', '忻州': '山西', '吕梁': '山西',
  '呼和浩特': '内蒙古', '包头': '内蒙古', '赤峰': '内蒙古', '鄂尔多斯': '内蒙古',
  '南宁': '广西', '桂林': '广西', '柳州': '广西', '玉林': '广西', '百色': '广西', '钦州': '广西', '梧州': '广西',
  '昆明': '云南', '大理': '云南', '曲靖': '云南', '红河': '云南', '玉溪': '云南',
  '贵阳': '贵州', '遵义': '贵州', '安顺': '贵州', '六盘水': '贵州', '铜仁': '贵州',
  '兰州': '甘肃', '天水': '甘肃', '河西': '甘肃',
  '乌鲁木齐': '新疆', '石河子': '新疆', '喀什': '新疆', '伊犁': '新疆',
  '海口': '海南', '三亚': '海南', '银川': '宁夏', '西宁': '青海', '拉萨': '西藏'
};

function inferProvince(name) {
  for (const p of PROVINCES) {
    if (name.includes(p)) return p;
  }
  for (const [city, prov] of Object.entries(CITY_TO_PROV)) {
    if (name.includes(city)) return prov;
  }
  return '其他';
}

/* 解析 shiguang_warehouse（MIT） */
function parseShiguang(dir) {
  const idxFile = path.join(dir, 'index', 'root_index.yaml');
  if (!fs.existsSync(idxFile)) throw new Error('找不到 ' + idxFile);
  const rawIdx = fs.readFileSync(idxFile, 'utf8');
  const blocks = rawIdx.split(/\r?\n\s*-\s+id:\s*/).slice(1);
  const out = [];
  for (const blk of blocks) {
    const idMatch = blk.match(/^"?([^"\r\n#]+)"?/);
    const nameMatch = blk.match(/name:\s*"?([^"\r\n#]+)"?/);
    const folderMatch = blk.match(/resource_folder:\s*"?([^"\r\n#]+)"?/);
    const initMatch = blk.match(/initial:\s*"?([^"\r\n#]+)"?/);
    if (!idMatch || !nameMatch || !folderMatch) continue;
    const id = idMatch[1].trim();
    const name = nameMatch[1].trim();
    const folder = folderMatch[1].trim();
    const initial = initMatch ? initMatch[1].trim().toLowerCase() : '';
    if (id === 'GLOBAL_TOOLS' || /通用教务|通用工具|示例|测试/.test(name)) continue;

    const adFile = path.join(dir, 'resources', folder, 'adapters.yaml');
    if (!fs.existsSync(adFile)) continue;
    const adRaw = fs.readFileSync(adFile, 'utf8');
    const adBlocks = adRaw.split(/\r?\n\s*-\s+adapter_id:\s*/).slice(1);
    const candidates = [];
    for (const ab of adBlocks) {
      const urlM = ab.match(/import_url:\s*"?([^"\r\n#]+)"?/);
      const catM = ab.match(/category:\s*"?([^"\r\n#]+)"?/);
      const anM = ab.match(/adapter_name:\s*"?([^"\r\n#]+)"?/);
      const descM = ab.match(/description:\s*"?([^"\r\n#]+)"?/);
      const jsM = ab.match(/asset_js_path:\s*"?([^"\r\n#]+)"?/);
      const url = cleanUrl(urlM ? urlM[1] : '');
      if (!url) continue;
      const cat = catM ? catM[1].trim() : '';
      const an = anM ? anM[1].trim() : '';
      const desc = descM ? descM[1].trim() : '';
      const jsName = jsM ? jsM[1].trim().replace(/^["']|["']$/g, '') : '';
      const adapterPath = (jsName && /^[A-Za-z0-9_.-]+\.js$/.test(jsName) && fs.existsSync(path.join(dir, 'resources', folder, jsName)))
        ? (folder + '/' + jsName)
        : '';
      const isUndergrad = cat === 'BACHELOR_AND_ASSOCIATE' || (!cat && !/研究生/.test(an));
      const isVpn = /vpn/i.test(url) || /webvpn|vpn/i.test(an);
      const score = (isUndergrad ? 10 : 0) + (isVpn ? -3 : 3) + (/^https:/.test(url) ? 1 : 0) + (adapterPath ? 2 : 0);
      candidates.push({ url, hint: an + ' ' + desc, adapter: adapterPath, score });
    }
    if (!candidates.length) continue;
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    out.push({
      source: 'shiguang',
      code: id.toLowerCase().replace(/[^a-z0-9_-]/g, ''),
      name,
      initial,
      url: best.url,
      adapter: best.adapter || '',
      protocol: guessProtocol(best.url, best.hint, '')
    });
  }
  return out;
}

/* 解析 WakeupSchedule_Kotlin SchoolListActivity.kt（Apache-2.0） */
function parseWakeup(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const re = /SchoolInfo\(\s*"([^"]*)"\s*,\s*"([^"]+)"\s*,\s*"([^"]*)"\s*,\s*([A-Z0-9_]+)\s*\)/g;
  const out = [];
  let m;
  while ((m = re.exec(raw))) {
    const initial = m[1].trim();
    const name = m[2].trim();
    const url = cleanUrl(m[3]);
    const wtype = m[4].trim();
    if (!url || initial === '★' || initial === '通' || /如何正确选择|帮助|测试/.test(name)) continue;
    out.push({
      source: 'wakeup',
      code: '',
      name,
      initial: initial.toLowerCase(),
      url,
      protocol: guessProtocol(url, name, wtype),
      wakeupType: wtype
    });
  }
  return out;
}

async function main() {
  let sgDir = argOf('--shiguang');
  let wkFile = argOf('--wakeup');
  const tmpDir = path.join(ROOT, '.tmp-sync-schools');

  if (!sgDir) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.mkdirSync(tmpDir, { recursive: true });
    sgDir = path.join(tmpDir, 'shiguang_warehouse');
    execSync('git clone --depth 1 https://github.com/ShiGuangSchedule/shiguang_warehouse.git "' + sgDir + '"', { stdio: 'inherit' });
  }
  if (!wkFile) {
    fs.mkdirSync(tmpDir, { recursive: true });
    wkFile = path.join(tmpDir, 'SchoolListActivity.kt');
    const r = await fetch('https://raw.githubusercontent.com/ThaiCao/WakeupSchedule_Kotlin/master/app/src/main/java/com/suda/yzune/wakeupschedule/schedule_import/SchoolListActivity.kt', {
      headers: { 'User-Agent': 'sakura-schedule' }
    });
    if (!r.ok) throw new Error('下载 WakeupSchedule SchoolListActivity.kt 失败: ' + r.status);
    fs.writeFileSync(wkFile, await r.text(), 'utf8');
  }

  const sgList = parseShiguang(sgDir);
  const wkList = parseWakeup(wkFile);
  console.log('抓取完成：shiguang_warehouse =', sgList.length, '所，WakeupSchedule_Kotlin =', wkList.length, '所');

  /* 合并两份开源列表：同一所学校优先 shiguang 的较新 URL，融合 WakeUp 的精确协议 */
  const merged = new Map();
  for (const item of wkList) {
    const k = normName(item.name);
    if (!k) continue;
    if (!merged.has(k)) merged.set(k, { ...item });
  }
  for (const item of sgList) {
    const k = normName(item.name);
    if (!k) continue;
    const prev = merged.get(k);
    if (prev) {
      const proto = item.protocol !== 'custom' ? item.protocol : prev.protocol;
      merged.set(k, { ...prev, ...item, protocol: proto });
    } else {
      merged.set(k, { ...item });
    }
  }
  console.log('去重合并后开源高校教务网址共：', merged.size, '所');

  /* 读取当前 schools.js */
  const Schools = require(SCHOOLS_JS);
  const list = Schools.SCHOOLS.map(s => ({ ...s, edu: s.edu ? { ...s.edu } : null }));
  const byNorm = new Map();
  const usedIds = new Set();
  list.forEach((s, idx) => {
    byNorm.set(normName(s.name), idx);
    usedIds.add(s.id);
  });

  let updatedExisting = 0;
  let keptVerified = 0;
  let addedNew = 0;

  for (const [k, item] of merged.entries()) {
    if (byNorm.has(k)) {
      const idx = byNorm.get(k);
      const cur = list[idx];
      if (cur.edu && cur.edu.url) {
        if (item.adapter && !cur.edu.adapter) cur.edu.adapter = item.adapter;
        keptVerified++;
        continue;
      }
      cur.edu = { protocol: item.protocol, url: item.url };
      if (item.adapter) cur.edu.adapter = item.adapter;
      updatedExisting++;
    } else {
      /* 只补录规范高校名称（排除极短或非校名条目） */
      if (item.name.length < 4 || !/(大学|学院|学校|职院|专科)/.test(item.name)) continue;
      let baseId = item.code || ('sch_' + Buffer.from(item.name).toString('hex').slice(0, 10));
      let id = baseId;
      let seq = 2;
      while (usedIds.has(id)) { id = baseId + '_' + (seq++); }
      usedIds.add(id);
      const prov = inferProvince(item.name);
      const py = item.code || item.initial || id;
      const eduObj = { protocol: item.protocol, url: item.url };
      if (item.adapter) eduObj.adapter = item.adapter;
      list.push({
        id,
        name: item.name,
        province: prov,
        city: prov === '其他' ? '' : prov,
        website: '',
        py,
        edu: eduObj
      });
      byNorm.set(k, list.length - 1);
      addedNew++;
    }
  }

  /* 按省份 + 名称稳定排序（保留原有结构清晰度） */
  const provOrder = new Map(PROVINCES.concat(['其他']).map((p, i) => [p, i]));
  list.sort((a, b) => {
    const pa = provOrder.has(a.province) ? provOrder.get(a.province) : 99;
    const pb = provOrder.has(b.province) ? provOrder.get(b.province) : 99;
    if (pa !== pb) return pa - pb;
    return a.name.localeCompare(b.name, 'zh-CN');
  });

  const totalWithUrl = list.filter(s => s.edu && s.edu.url).length;
  console.log({ total: list.length, totalWithUrl, keptVerified, updatedExisting, addedNew });

  /* 回写 assets/js/schools.js 的 SCHOOLS 数组 */
  const src = fs.readFileSync(SCHOOLS_JS, 'utf8');
  const startMark = '  const SCHOOLS = [';
  const endMark = '\n  ];';
  const sIdx = src.indexOf(startMark);
  const eIdx = src.indexOf(endMark, sIdx);
  if (sIdx < 0 || eIdx < 0) throw new Error('无法定位 schools.js 中的 SCHOOLS 数组');

  const escStr = v => "'" + String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  const lines = list.map(s => {
    const eduStr = s.edu
      ? '{ protocol: ' + escStr(s.edu.protocol) + ', url: ' + escStr(s.edu.url) + (s.edu.adapter ? ', adapter: ' + escStr(s.edu.adapter) : '') + ' }'
      : 'null';
    return '    { id: ' + escStr(s.id) +
      ', name: ' + escStr(s.name) +
      ', province: ' + escStr(s.province) +
      ', city: ' + escStr(s.city) +
      ', website: ' + escStr(s.website) +
      ', py: ' + escStr(s.py) +
      ', edu: ' + eduStr + ' }';
  });
  const nextJs = src.slice(0, sIdx) + startMark + '\n' + lines.join(',\n') + endMark + src.slice(eIdx + endMark.length);
  fs.writeFileSync(SCHOOLS_JS, nextJs, 'utf8');

  /* 同步生成云端热更新规则 rules/schools.json（收录全部带教务地址的学校） */
  const remoteSchools = list
    .filter(s => s.edu && s.edu.url)
    .map(s => {
      const edu = { protocol: s.edu.protocol, url: s.edu.url };
      if (s.edu.adapter) edu.adapter = s.edu.adapter;
      return { id: s.id, name: s.name, province: s.province, city: s.city, py: s.py, edu };
    });
  const rulesObj = {
    version: PKG.version,
    updatedAt: new Date().toISOString().slice(0, 10),
    sources: [
      'ShiGuangSchedule/shiguang_warehouse (MIT)',
      'ThaiCao/WakeupSchedule_Kotlin (Apache-2.0)'
    ],
    count: remoteSchools.length,
    schools: remoteSchools
  };
  fs.writeFileSync(RULES_JSON, JSON.stringify(rulesObj, null, 2) + '\n', 'utf8');

  if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log('已写入 schools.js 与 rules/schools.json（直连教务学校：' + totalWithUrl + ' 所）');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
