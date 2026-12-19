import fs from 'fs';
import { locate } from './locate.mjs';
const HERE = new URL('.', import.meta.url);
const units = ['u1','u2','u3','u4','u5','u6','u7','u8','u9'].filter(u=>fs.existsSync(new URL(`./${u}.mjs`, HERE)));
const all=[]; const bad=[]; const noRef=[]; let longest=0, total=0, strict=0, shortest=0;
for (const u of units){ const arr=(await import(new URL(`./${u}.mjs`, HERE))).default;
  for (const q of arr){
    const [unit,d,text,opts,anchor,tag]=q;
    if(opts.length!==4||opts.some(o=>o.length!==2)) { bad.push(text); continue; }
    const L=opts.map(o=>o[0].length); const maxW=Math.max(L[1],L[2],L[3]);
    total++; if(L[0]>maxW) strict++; if(L[0]<Math.min(L[1],L[2],L[3])) shortest++; if(L[0]>maxW*1.12 && L[0]-maxW>6) { longest++; bad.push(`LONG(${L[0]} vs ${maxW}): ${text}`); }
    const ref=anchor?locate(anchor):null; if(!ref) noRef.push(`${unit}: ${anchor} | ${text}`);
    all.push({u:unit,d,q:text,o:opts.map(o=>o[0]),w:opts.map(o=>o[1]),r:ref?[ref.p,...ref.c,...ref.h]:null,a:tag==='A'?1:0});
  }
}
const out = '// Generat per build.mjs — no editar a mà (fonts a qsrc/)\nexport const QDATA = ' + JSON.stringify(all) + ';\n';
fs.writeFileSync(new URL('../../js/data/questions.js', HERE), out);
console.log('total',total,'strictLongest%',Math.round(strict/total*100),'shortest%',Math.round(shortest/total*100),'correct-longest',longest,'noRef',noRef.length);
console.log(bad.slice(0,60).join('\n')); console.log('--- noRef'); console.log(noRef.join('\n'));
const byU={}; all.forEach(q=>byU[q.u]=(byU[q.u]||0)+1); console.log(byU, 'aplicades', all.filter(q=>q.a).length);
