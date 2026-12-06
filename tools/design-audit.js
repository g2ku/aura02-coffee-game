// Замер дизайн-аудита (DESIGN_REVIEW.md): шрифт < 12px, контраст ниже WCAG AA, цели для пальца < 44px, горизонтальная прокрутка.
// Как: в консоли браузера на открытом экране игры вставить этот файл целиком, затем вызвать __audit() — вернёт объект с находками.
window.__audit = function(root){
  root = root || document.body;
  const lum = c => { const a = c.map(v => { v/=255; return v<=0.03928? v/12.92 : Math.pow((v+0.055)/1.055,2.4); }); return 0.2126*a[0]+0.7152*a[1]+0.0722*a[2]; };
  const parse = s => { const m = s.match(/rgba?\(([^)]+)\)/); if(!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return [p[0],p[1],p[2], p.length>3?p[3]:1]; };
  const bgOf = el => { let layers=[]; while(el){ const cs=getComputedStyle(el); const c=parse(cs.backgroundColor); if(cs.backgroundImage!=='none' && /gradient/.test(cs.backgroundImage)){ const g=cs.backgroundImage.match(/rgba?\([^)]+\)/g); if(g){ const gc=parse(g[0]); layers.push(gc); if(gc[3]>=0.95) break;} } if(c && c[3]>0){ layers.push(c); if(c[3]>=0.95) break; } el=el.parentElement; } let base=[255,255,255]; for(let i=layers.length-1;i>=0;i--){ const l=layers[i]; base=[0,1,2].map(k=>l[k]*l[3]+base[k]*(1-l[3])); } return base; };
  const out={small:[],contrast:[],targets:[],overflow:[], fonts:{}};
  const W=innerWidth;
  for(const el of root.querySelectorAll('*')){
    const r=el.getBoundingClientRect(); if(!r.width||!r.height) continue;
    const cs=getComputedStyle(el); if(cs.visibility==='hidden'||cs.display==='none'||+cs.opacity===0) continue;
    if(r.right>W+1 && cs.position!=='fixed') out.overflow.push((el.className||el.tagName)+' r='+Math.round(r.right));
    const own=[...el.childNodes].filter(n=>n.nodeType===3&&n.textContent.trim()).map(n=>n.textContent.trim()).join(' ');
    if(own){
      const fs=parseFloat(cs.fontSize); const key=fs+'px/'+cs.fontWeight+'/'+cs.fontFamily.split(',')[0]; out.fonts[key]=(out.fonts[key]||0)+1;
      if(fs<12) out.small.push(fs+'px «'+own.slice(0,40)+'»');
      const fg=parse(cs.color); if(fg){ const bg=bgOf(el); const f=[0,1,2].map(k=>fg[k]*fg[3]*(+cs.opacity)+bg[k]*(1-fg[3]*(+cs.opacity))); const L1=lum(f),L2=lum(bg); const cr=(Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05); const big = fs>=24 || (fs>=18.66 && +cs.fontWeight>=700); if(cr<(big?3:4.5)) out.contrast.push(cr.toFixed(2)+':1 '+fs+'px «'+own.slice(0,40)+'»'); }
    }
    const clk=x=>x&&(x.tagName==='BUTTON'||x.tagName==='A'||x.tagName==='SUMMARY'||x.tagName==='INPUT'||x.tagName==='SELECT'||x.dataset&&x.dataset.action!==undefined); if(clk(el) && !el.parentElement.closest('button,[data-action],summary') && (r.height<44||r.width<44)) out.targets.push(Math.round(r.width)+'×'+Math.round(r.height)+' «'+(el.innerText||el.title||el.className).trim().slice(0,30).replace(/\n/g,' ')+'»');
  }
  out.scrollW=document.documentElement.scrollWidth; out.W=W; out.scrollH=document.documentElement.scrollHeight; out.H=innerHeight;
  out.small=[...new Set(out.small)].slice(0,40); out.contrast=[...new Set(out.contrast)].slice(0,40); out.targets=[...new Set(out.targets)].slice(0,40); out.overflow=out.overflow.slice(0,15);
  return out;
};
