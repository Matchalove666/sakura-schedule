const fs=require('fs');
const P=(r,deg)=>{const t=(deg-90)*Math.PI/180;return [r*Math.cos(t), r*Math.sin(t)];};
const f=v=>Math.round(v*10)/10;
const s=p=>`${f(p[0])} ${f(p[1])}`;
const half=21, notch=142, ro=172;
const d=`M${s(P(4,-half))}
Q${s(P(70,-half-2))} ${s(P(126,-half))}
Q${s(P(158,-half+2))} ${s(P(ro,-half/2-2))}
Q${s(P(notch+18,-7))} ${s(P(notch,0))}
Q${s(P(notch+18,7))} ${s(P(ro,half/2+2))}
Q${s(P(158,half-2))} ${s(P(126,half))}
Q${s(P(70,half+2))} ${s(P(4,half))}
Z`;
const flower=(fg,sc)=>[0,1,2,3,4].map(k=>`<g transform="translate(256 258) scale(${sc})" fill="${fg}"><path d="${d}" transform="rotate(${k*72})"/></g>`).join('');
const BG='#E07A93', FG='#FFFFFF', RX=192;
const svg=inner=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img">
  <title>潮汐课表 · 樱花</title>
  ${inner}
</svg>`;
fs.writeFileSync('F-square.svg', svg(`<rect width="512" height="512" rx="${RX}" fill="${BG}"/>\n  ${flower(FG,1.13)}`));
fs.writeFileSync('F-round.svg', svg(`<defs><clipPath id="c"><circle cx="256" cy="256" r="256"/></clipPath></defs><g clip-path="url(#c)"><rect width="512" height="512" fill="${BG}"/>\n  ${flower(FG,1.13)}</g>`));
fs.writeFileSync('F-mask.svg', svg(`<rect width="512" height="512" fill="${BG}"/><g transform="translate(256 256) scale(0.78) translate(-256 -256)">${flower(FG,1.13)}</g>`));
