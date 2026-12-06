// 沿三次贝塞尔中心线偏移,生成宽度渐变的带子
const segs = [
  {p0:[156,338], c1:[156,248], c2:[204,180], p1:[276,166]},
  {p0:[276,166], c1:[324,156], c2:[354,178], p1:[350,210]},
  {p0:[350,210], c1:[347,232], c2:[336,242], p1:[326,246]},
];
const W0 = 52, W1 = 5;
const bez = (s,t) => {
  const u = 1-t;
  return [
    u*u*u*s.p0[0] + 3*u*u*t*s.c1[0] + 3*u*t*t*s.c2[0] + t*t*t*s.p1[0],
    u*u*u*s.p0[1] + 3*u*u*t*s.c1[1] + 3*u*t*t*s.c2[1] + t*t*t*s.p1[1],
  ];
};
const pts = [];
segs.forEach((s,i)=>{ const n = (i===0?26:20); for(let k=0;k<=n;k++){ if(i>0&&k===0) continue; pts.push(bez(s,k/n)); } });
// 按弧长算累计长度
const L=[0];
for(let i=1;i<pts.length;i++) L.push(L[i-1]+Math.hypot(pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]));
const total = L[L.length-1];
const left=[], right=[];
pts.forEach((p,i)=>{
  const a = pts[Math.max(0,i-1)], b = pts[Math.min(pts.length-1,i+1)];
  let tx=b[0]-a[0], ty=b[1]-a[1]; const m=Math.hypot(tx,ty)||1; tx/=m; ty/=m;
  const nx=-ty, ny=tx;
  const f = L[i]/total;
  const w = W0 + (W1-W0)*Math.pow(f,0.85);
  left.push([p[0]+nx*w/2, p[1]+ny*w/2]);
  right.push([p[0]-nx*w/2, p[1]-ny*w/2]);
});
const f2 = v => Math.round(v*10)/10;
let d = `M${f2(left[0][0])} ${f2(left[0][1])}`;
for(let i=1;i<left.length;i++) d += ` L${f2(left[i][0])} ${f2(left[i][1])}`;
// 尾端圆弧(小半径)
const tip = right[right.length-1], tipL = left[left.length-1];
const midTip = [(tip[0]+tipL[0])/2, (tip[1]+tipL[1])/2];
d += ` Q${f2(midTip[0])} ${f2(midTip[1])} ${f2(tip[0])} ${f2(tip[1])}`;
for(let i=right.length-2;i>=0;i--) d += ` L${f2(right[i][0])} ${f2(right[i][1])}`;
const st = right[0], stL = left[0];
d += ` L${f2(stL[0])} ${f2(stL[1])} Z`;
console.log(d);
