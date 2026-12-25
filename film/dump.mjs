import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import fs from 'fs';
const b = await chromium.launch({ headless:true, args:['--enable-unsafe-webgpu','--enable-features=Vulkan,SkiaGraphite','--use-vulkan=swiftshader','--use-webgpu-adapter=swiftshader','--ignore-gpu-blocklist','--use-angle=vulkan','--disable-gpu-watchdog'] });
const p = await b.newPage({ viewport:{ width:200, height:120 } }); const t0=Date.now();
await p.goto('http://localhost:8772/nanosheet-fab/index.html');
await p.waitForFunction(()=>!document.getElementById('start').disabled,null,{timeout:300000,polling:300}); console.log('built',(Date.now()-t0)/1000);
const plan = await p.evaluate(()=>{ const a=NF.app,f=a.flow,skip=new Set(['scanner','power','field','wafer']); const st=f.steps.map((s,i)=>({i,id:s.id,n:s.subs.length,w:skip.has(s.id)?0:Math.min(s.dur,5)})).filter(s=>s.w); const tot=st.reduce((x,s)=>x+s.w,0), N=70, out=[]; for(const s of st){ const k=Math.max(2,Math.round(N*s.w/tot)); for(let j=1;j<=k;j++) out.push([s.i,Math.round(s.n*j/k),s.id]); } a.T.busy=true; return out; });
fs.writeFileSync('vox/plan.json',JSON.stringify(plan)); console.log('states',plan.length);
for (let q=0;q<plan.length;q++){ const [i,n]=plan[q];
  const s = await p.evaluate(async ([i,n])=>{ const {eng,flow,pos}=NF.app, NX=192,NY=256,NZ=192;
    // forward through the recipe exactly as the page does
    const run=(I,Nn)=>{ while(pos.i<I||(pos.i===I&&pos.n<Nn)){ const st=flow.steps[pos.i],end=pos.i<I?st.subs.length:Nn; if(pos.n<end){ const k=Math.min(end-pos.n,NF.MAXSUB); eng.run(st.subs.slice(pos.n,pos.n+k)); pos.n+=k; } if(pos.i<I&&pos.n>=st.subs.length){pos.i++;pos.n=0;} else if(pos.i===I) break; } };
    if(!window.__init){ window.__init=1; eng.restore(0); pos.i=0; pos.n=0; }
    run(i,n); const v=await eng.read();
    const X0=-15,X1=111,Z0=-48,Z1=48, at=(x,y,z)=> (x<X0||x>=X1||z<Z0||z>=Z1||y>=NY)?0 : y<0?1 : v[((x+NX)%NX)+NX*(((z+NZ)%NZ)+NZ*y)];
    const op=(m)=>m!==0&&m!==3; const out=[]; 
    for(let y=20;y<NY;y++) for(let z=Z0;z<Z1;z++) for(let x=X0;x<X1;x++){ const m=at(x,y,z); if(!m) continue; const g=m===3; const f=g?(q)=>q===0:(q)=>!op(q);
      if(!(f(at(x+1,y,z))||f(at(x-1,y,z))||f(at(x,y+1,z))||f(at(x,y-1,z))||f(at(x,y,z+1))||f(at(x,y,z-1)))) continue; if(g&&((x*7+y*13+z*29)&3)) continue;
      let nx=0,ny=0,nz=0; for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++) if(f(at(x+a,y+b,z+c))){nx+=a;ny+=b;nz+=c;} const l=Math.hypot(nx,ny,nz)||1; nx/=l;ny/=l;nz/=l;
      let oc=0; for(let k=2;k<=26;k+=4){ for(const [a,b,c] of [[0,0,0],[.6,.3,0],[-.6,.3,0],[0,.3,.6],[0,.3,-.6]]) if(op(at(Math.round(x+(nx+a)*k),Math.round(y+(ny+b)*k),Math.round(z+(nz+c)*k)))) oc+=1/(1+k*.12); }
      out.push(x-X0,y,z-Z0,m,Math.round(nx*127)+128,Math.round(ny*127)+128,Math.round(nz*127)+128,Math.max(0,Math.min(255,Math.round(255*Math.exp(-oc*.16))))); }
    const u=new Uint8Array(out); let s=''; for(let k=0;k<u.length;k+=32768) s+=String.fromCharCode.apply(null,u.subarray(k,k+32768)); return btoa(s); },[i,n]);
  fs.writeFileSync(`vox/${String(q).padStart(3,'0')}.bin`,Buffer.from(s,'base64')); if(q%10===0) console.log(q,plan[q][2],((Date.now()-t0)/1000).toFixed(0)+'s',(s.length*.75/8/1000).toFixed(0)+'k pts'); }
console.log('done',((Date.now()-t0)/1000).toFixed(0)); await b.close();
