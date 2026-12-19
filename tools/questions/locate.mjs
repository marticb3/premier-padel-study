import fs from 'fs';
const pages = JSON.parse(fs.readFileSync(new URL('./apunts-words.json', import.meta.url),'utf8'));
const norm = s => s.toLowerCase().normalize('NFC').replace(/[’']/g,' ').replace(/[^\p{L}\p{N}₂]+/gu,' ').trim();
const P = pages.map(pg => { const toks=[]; pg.words.forEach((w,wi)=>{ for (const t of norm(w[0]).split(' ').filter(Boolean)) toks.push({t, wi}); }); return {...pg, toks}; });
export function locate(anchor, pageHint){
  const a = norm(anchor).split(' ').filter(Boolean); if(!a.length) return null;
  let best=null;
  P.forEach((pg,pi)=>{
    const T=pg.toks;
    for(let i=0;i<T.length;i++){
      if(T[i].t!==a[0] && !(a.length>2 && T[i].t===a[1])) continue;
      let j=i, k=0, hits=[], start=i;
      const lim=i+a.length+5;
      while(j<T.length && j<lim && k<a.length){ if(T[j].t===a[k]){hits.push(j);k++;j++;} else { // permet saltar 1 token de l'àncora o del text
          if(k+1<a.length && T[j].t===a[k+1]){k++; continue;} j++; } }
      const sc=hits.length/a.length + (pageHint && pi+1===pageHint?0.05:0);
      if(!best||sc>best.sc) best={sc,pi,hits:hits.map(h=>T[h].wi)};
    }
  });
  if(!best||best.sc<0.6) return null;
  const pg=P[best.pi]; const ws=best.hits.map(i=>pg.words[i]);
  const x0=Math.min(...ws.map(w=>w[1])), top=Math.min(...ws.map(w=>w[2])), x1=Math.max(...ws.map(w=>w[3])), bot=Math.max(...ws.map(w=>w[4]));
  // finestra de retall
  let c0=Math.max(58, top-80), c1=Math.min(pg.h-30, bot+190);
  for(const im of pg.imgs){ if(im.top<60) continue; if(im.bottom>top-230 && im.top<bot+230){ c0=Math.min(c0, im.top-12); c1=Math.max(c1, im.bottom+12); } }
  if(c1-c0>470){ if(c0<top-200) c0=top-200; if(c1-c0>470) c1=c0+470; }
  c0=Math.max(40,c0); c1=Math.min(pg.h-20,c1);
  return {p:best.pi+1, c:[Math.round(c0),Math.round(c1)], h:[Math.round(x0-3),Math.round(top-2),Math.round(x1+3),Math.round(bot+2)], sc:+best.sc.toFixed(2)};
}
if (process.argv[2]) console.log(locate(process.argv.slice(2).join(' ')));
