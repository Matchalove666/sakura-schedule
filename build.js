/* 生成单文件版：把 CSS / JS / 图标内联进一个 html，方便直接发给同学
   用法：node build.js  →  dist/樱花课程表.html */
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

let html = read('index.html');

// 单文件里不需要 manifest 与外部图标文件
html = html.replace(/\s*<link rel="manifest"[^>]*>/g, '');
html = html.replace(/\s*<link rel="apple-touch-icon"[^>]*>/g, '');

const iconSvg = read('icons/icon.svg');
html = html.replace(
  /<link rel="icon"[^>]*>/,
  '<link rel="icon" href="data:image/svg+xml;base64,' + Buffer.from(iconSvg).toString('base64') + '">'
);

html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (m, href) =>
  '<style>\n' + read(href).trim() + '\n</style>');

html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) =>
  '<script>\n' + read(src).trim() + '\n</script>');

html = html.replace('<head>',
  '<head>\n  <!-- 樱花课程表 · 单文件版（由 build.js 生成，源码见项目根目录） -->');

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist', '樱花课程表.html');
fs.writeFileSync(out, html, 'utf8');
console.log('已生成', out, (Buffer.byteLength(html) / 1024).toFixed(0) + ' KB');
