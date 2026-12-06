const fs=require('fs');
const TP=fs.readFileSync('taper-path.txt','utf8').trim();
const FONT='Microsoft YaHei,PingFang SC,Noto Sans SC,sans-serif';
const seascape=H=>{
  const seaH=Math.round(H*0.316), seaTop=H-seaH;
  const scale=2.4, base=seaTop+65, cy=Math.round(base-206);
  const titleY=Math.round(H*0.342), tagY=titleY+74;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 ${H}" width="1080" height="${H}">
  <rect width="1080" height="${H}" fill="#F4F1E9"/>
  <path fill="#2E8C93" d="M0 ${seaTop} C 150 ${seaTop-30} 310 ${seaTop-32} 430 ${seaTop-2} C 550 ${seaTop+28} 710 ${seaTop+28} 830 ${seaTop-2} C 940 ${seaTop-30} 1020 ${seaTop-28} 1080 ${seaTop-12} L1080 ${H} L0 ${H} Z"/>
  <g transform="translate(540 ${cy}) scale(${scale}) translate(-256 -252)">
    <path fill="#2E8C93" d="${TP}"/>
    <g fill="#2E8C93"><circle cx="366" cy="108" r="12"/><circle cx="398" cy="144" r="7"/></g>
  </g>
  <text x="540" y="${titleY}" text-anchor="middle" fill="#17272E" font-family="${FONT}" font-size="84" letter-spacing="13">潮汐课表</text>
  <text x="540" y="${tagY}" text-anchor="middle" fill="#536872" font-family="${FONT}" font-size="31" letter-spacing="6">把一周,过成潮汐</text>
</svg>`;
};
const card=H=>{
  const cy0=Math.round(H*0.256), cy=cy0+226;
  const titleY=Math.round(H*0.496), tagY=titleY+72;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 ${H}" width="1080" height="${H}">
  <defs><clipPath id="card"><rect x="330" y="${cy0}" width="420" height="420" rx="96"/></clipPath></defs>
  <rect width="1080" height="${H}" fill="#2E8C93"/>
  <rect x="330" y="${cy0}" width="420" height="420" rx="96" fill="#F4F1E9"/>
  <g clip-path="url(#card)">
    <g transform="translate(540 ${cy}) scale(1.19) translate(-253 -252)">
      <path fill="#2E8C93" d="${TP}"/>
      <g fill="#2E8C93"><circle cx="368" cy="112" r="16"/><circle cx="402" cy="148" r="10"/></g>
    </g>
  </g>
  <text x="540" y="${titleY}" text-anchor="middle" fill="#F4F1E9" font-family="${FONT}" font-size="76" letter-spacing="12">潮汐课表</text>
  <text x="540" y="${tagY}" text-anchor="middle" fill="#F4F1E9" fill-opacity="0.6" font-family="${FONT}" font-size="29" letter-spacing="6">把一周,过成潮汐</text>
</svg>`;
};
for(const H of [1920,2340,2400]){ fs.writeFileSync(`s2-${H}.svg`,seascape(H)); fs.writeFileSync(`c2-${H}.svg`,card(H)); }
