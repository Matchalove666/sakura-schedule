/* 生成单文件版：把 CSS / JS / 图标内联进一个 html，方便直接发给同学
   用法：node build.js  →  dist/樱花课程表.html */
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

let html = read('index.html');

// 单文件里不需要 manifest 与外部图标/启动图文件
html = html.replace(/\s*<link rel="manifest"[^>]*>/g, '');
html = html.replace(/\s*<link rel="apple-touch-icon"[^>]*>/g, '');
html = html.replace(/\s*<link rel="apple-touch-startup-image"[^>]*>/g, '');

const iconSvg = read('icons/icon.svg');
html = html.replace(
  /<link rel="icon"[^>]*>/,
  '<link rel="icon" href="data:image/svg+xml;base64,' + Buffer.from(iconSvg).toString('base64') + '">'
);

html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (m, href) =>
  '<style>\n' + read(href).trim() + '\n</style>');

html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) =>
  '<script>\n' + read(src).trim() + '\n</script>');

/* PDF 中文字体映射表（CMap）：多文件版按路径加载 assets/js/vendor/cmaps/，
   单文件版没有外部文件可读，直接内联成 PDFJS_CMAP_DATA（base64），离线也能解析中文 PDF */
const cmapDir = path.join(root, 'assets/js/vendor/cmaps');
const cmapData = {};
if (fs.existsSync(cmapDir)) {
  for (const f of fs.readdirSync(cmapDir)) {
    if (f.endsWith('.bcmap')) {
      cmapData[f.slice(0, -6)] = fs.readFileSync(path.join(cmapDir, f)).toString('base64');
    }
  }
}
if (Object.keys(cmapData).length) {
  html = html.replace('</head>',
    '<script>window.PDFJS_CMAP_DATA=' + JSON.stringify(cmapData) + ';</script>\n</head>');
}

html = html.replace('<head>',
  '<head>\n  <!-- 樱花课程表 · 单文件版（由 build.js 生成，源码见项目根目录） -->');

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist', '樱花课程表.html');
fs.writeFileSync(out, html, 'utf8');
console.log('已生成', out, (Buffer.byteLength(html) / 1024).toFixed(0) + ' KB');
