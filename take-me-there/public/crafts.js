// The front page's pictures. Each is a real photograph, redrawn in a craft from the place where it was taken, and it clears to the
// true photograph around the pointer. It is only a filter: nothing in the photograph is changed, and without WebGL the photograph is shown.
const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const BASE = `precision highp float;uniform sampler2D tA,tB,tG;uniform vec2 R,SA,SB,FA,FB,M;uniform vec3 PA[8],PB[8];uniform float go,rad,old,dp,tall,bare;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float b2(vec2 p){p=mod(floor(p),2.);return mod(2.*p.x+3.*p.y,4.);}float bay(vec2 p){return (4.*b2(p)+b2(p*.5)+.5)/16.;}
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}vec3 pop(vec3 c,float s){return clamp(mix(vec3(lum(c)),c,s),0.,1.);}
vec3 at(sampler2D t,vec2 S,vec2 F,vec2 f){float y=tall*(1.-bare)>.5?R.y*.38:0.;vec2 Q=vec2(R.x,R.y-y);float k=max(Q.x/S.x,Q.y/S.y);vec2 u=(f-(Q-S*k)*F-vec2(0,y))/(S*k);u=1.-abs(1.-abs(u));return texture2D(t,clamp(u,.002,.998)).rgb;}
vec3 soft(sampler2D t,vec2 S,vec2 F,vec2 f,float e){return (at(t,S,F,f)*2.+at(t,S,F,f+vec2(e,0))+at(t,S,F,f-vec2(e,0))+at(t,S,F,f+vec2(0,e))+at(t,S,F,f-vec2(0,e))+at(t,S,F,f+e*.7)+at(t,S,F,f-e*.7))/8.;}
vec3 near(vec3 c,vec3 P[8]){float d=9.;vec3 b=P[0];for(int i=0;i<8;i++){vec3 e=c-P[i];float q=dot(e*e,vec3(.32,.5,.18))+.5*pow(lum(c)-lum(P[i]),2.);if(q<d){d=q;b=P[i];}}return b;}
`;
const ART = {
  powder: `vec3 powder(sampler2D t,vec2 S,vec2 F,vec3 P[8],vec2 f,float sh){float c=max(2.,floor(2.4*dp+.5));vec2 g=floor(f/c);vec3 px=at(t,S,F,(g+.5)*c);float n=h(g),v=pow(smoothstep(.06,.9,lum(px)),1.1)*sh;vec3 b=mix(P[0],P[1],smoothstep(.02,.62,v));
 b=mix(b,P[2],smoothstep(.5,.34,length(fract(f/c)-.5))*step(mix(bay(g),n,.42)*.94+.07,v*1.1));return b*(.94+.1*h(g+17.3));}`,
  weave: `vec3 weave(sampler2D t,vec2 S,vec2 F,vec3 P[8],vec2 f){vec2 c=vec2(4.2,11.)*dp;float x=floor(f.x/c.x),o=mod(x,2.)*.5,y=f.y/c.y+o,r=floor(y);vec2 p=vec2(fract(f.x/c.x),fract(y));vec3 k=near(pop(at(t,S,F,vec2((x+.5)*c.x,(r+.5-o)*c.y)),1.9)*1.1+(bay(vec2(x,r))-.5)*.24,P);
 float w=abs(p.x-.5)*2.,e=smoothstep(.0,.16,p.y)*smoothstep(1.,.84,p.y);return k*mix(.42,1.12,(1.-w*w)*(.35+.65*e))*(.9+.1*sin((p.y*4.+p.x*1.6)*6.283));}`,
  knit: `vec3 knit(sampler2D t,vec2 S,vec2 F,vec3 P[8],vec2 f){vec2 c=vec2(9.6,7.6)*dp;float x=floor(f.x/c.x),u=fract(f.x/c.x)*2.-1.,a=abs(u),y=f.y/c.y+a*.72,r=floor(y),v=fract(y);vec3 k=near(pop(at(t,S,F,vec2((x+.5)*c.x,(r+.2)*c.y)),1.5)+(bay(vec2(x,r))-.5)*.17,P);
 float w=1.-pow(abs(a-.5)*2.,2.6);return k*mix(.3,1.12,w)*(.74+.34*sin(v*3.1416))*(.94+.06*sin((v*2.6-a*3.2)*6.283));}`,
  beads: `vec3 beads(sampler2D t,vec2 S,vec2 F,vec3 P[8],vec2 f){float c=8.2*dp,r=floor(f.y/(c*.9)),o=mod(r,2.)*.5,x=f.x/c+o,i=floor(x);vec2 p=vec2(fract(x),fract(f.y/(c*.9)));vec3 k=near(pop(at(t,S,F,vec2((i+.5-o)*c,(r+.5)*c*.9)),1.75)*1.1+(bay(vec2(i,r))-.5)*.22,P);
 float d=length((p-.5)*2.),s=length(p-vec2(.36,.32));vec3 b=k*(.52+.72*smoothstep(.75,.0,s))+vec3(.85)*smoothstep(.17,.03,s);return mix(vec3(.05,.035,.06),b,smoothstep(1.,.84,d));}`,
  engrave: `vec3 engrave(sampler2D t,vec2 S,vec2 F,vec3 P[8],vec2 f){vec3 c=soft(t,S,F,f,2.*dp);float l=smoothstep(.03,.86,lum(c)),y=(f.y+9.*dp*sin(f.x/(120.*dp))+(1.-l)*9.*dp)/(4.2*dp),a=abs(fract(y)-.5)*2.,q=smoothstep(-.2,.2,(1.-l)*1.06-a);
 float z=(f.x*.8+f.y*1.1+l*8.*dp)/(4.6*dp),e=abs(fract(z)-.5)*2.;q=max(q,smoothstep(-.2,.2,(.5-l)*1.9-e));vec3 ink=mix(P[1],P[0],smoothstep(-.02,.09,c.b-c.r));ink=mix(ink,P[2],smoothstep(.02,.1,c.r-c.b)*.8);return mix(P[3]*(.97+.05*ns(f/(1.6*dp))),ink,q);}`,
  stitch: `vec3 stitch(sampler2D t,vec2 S,vec2 F,vec3 P[8],vec2 f){float H=5.8*dp,L=15.*dp,y=f.y+(ns(f/(190.*dp))*70.+ns(f/(60.*dp))*12.)*dp,r=floor(y/H),x=f.x+h(vec2(r,3.))*L,i=floor(x/L);vec2 p=vec2(fract(x/L),fract(y/H)),m=vec2(f.x-(p.x-.5)*L,f.y-(p.y-.5)*H);vec3 s=at(t,S,F,m),k=near(pop(s,2.1)*1.05+(h(vec2(i,r))-.5)*.16,P);
 vec2 q=vec2(max(abs(p.x-.5)*L-L*(.33+.1*(1.-lum(s))),0.),(p.y-.5)*H);float d=length(q)/(H*.36);vec3 cl=mix(P[7],s,.34)*(.9+.1*cos(p.x*6.283))*(.965+.05*h(floor(f/(1.3*dp))));return mix(cl*mix(1.,.72,smoothstep(1.7,.9,d)),k*(.62+.5*(1.-d*d))*(.93+.07*sin((p.x*5.+p.y)*6.283)),smoothstep(1.08,.86,d));}`,
  tile: `vec3 tile(sampler2D t,vec2 S,vec2 F,vec3 P[8],vec2 f){float U=30.*dp;vec2 q=f/U,g=floor(q),p=fract(q)-.5,a=abs(p);float n=max(min(max(a.x,a.y)/.354,(a.x+a.y)/.5),0.),s=step(n,1.);vec2 c=s>.5?g+.5:floor(q+.5),e=q-c;vec3 w=at(t,S,F,f),m=soft(t,S,F,c*U,U*.24),k=near(pop(mix(m,w,.3),1.75),P);
 k=mix(k,w*1.05,.3)*(.84+.3*h(c*3.1));float d=abs(n-1.);k=mix(k,k*.62+vec3(.0,.02,.07),smoothstep(.035,.0,abs(d-.17))*.8);k*=1.+.16*(-e.x-e.y);k+=.16*smoothstep(.05,.0,abs(e.x+e.y+.3+.04*ns(f/(5.*dp))))*smoothstep(.34,.1,abs(e.x-e.y));return mix(vec3(.93,.9,.82)*.9,k,smoothstep(.035,.075,d));}`,
  wood: `vec3 wood(sampler2D t,vec2 S,vec2 F,vec3 P[8],vec2 f){float e=2.*dp,w=(ns(f/(11.*dp))-.5)*.07;vec3 c=soft(t,S,F,f+w*60.*dp,3.2*dp);vec3 k=near(pop(c,1.45)*1.04+w,P);float x=lum(soft(t,S,F,f+vec2(e,0),e))-lum(soft(t,S,F,f-vec2(e,0),e)),y=lum(soft(t,S,F,f+vec2(0,e),e))-lum(soft(t,S,F,f-vec2(0,e),e));
 k=mix(k,P[0],smoothstep(.13,.24,length(vec2(x,y))));k=mix(k,P[1],.35*smoothstep(.24,.0,f.y/R.y));return k*(.95+.07*ns(vec2(f.x/(46.*dp),f.y/(1.4*dp))));}`,
  words: `vec3 words(sampler2D t,vec2 S,vec2 F,vec3 P[8],vec2 f){float H=15.*dp,r=floor(f.y/H);vec2 g=vec2((f.x+h(vec2(r,1.))*1024.*dp)/(512.*dp),(mod(r,32.)+fract(f.y/H))/32.);vec3 c=at(t,S,F,vec2(f.x,(r+.5)*H)),w=at(t,S,F,f);float l=lum(mix(c,w,.5)),m=texture2D(tG,g).r;
 vec3 k=pop(mix(c,w,.6),1.5);k=k/max(max(k.r,max(k.g,k.b)),.12)*clamp(.16+l*1.5,.0,1.15);return mix(P[0]*(.6+.9*l)+w*.16,k,smoothstep(.3,.62,m));}`,
  contour: `vec3 contour(sampler2D t,vec2 S,vec2 F,vec3 P[8],vec2 f){float e=5.*dp;vec3 c=(soft(t,S,F,f,e)+soft(t,S,F,f+vec2(e,e)*1.3,e)+soft(t,S,F,f-vec2(e,-e)*1.3,e)+soft(t,S,F,f+vec2(-e,e)*1.3,e))*.25;float l=lum(c)*17.,x=lum(soft(t,S,F,f+vec2(dp*3.,0),e))-lum(soft(t,S,F,f-vec2(dp*3.,0),e)),y=lum(soft(t,S,F,f+vec2(0,dp*3.),e))-lum(soft(t,S,F,f-vec2(0,dp*3.),e));
 float g=max(length(vec2(x,y))*17./(6.*dp),.004)*dp,i=floor(l+.5),d=abs(l-i)/g,W=mod(i,5.)<.5?1.25:.62;vec3 b=mix(P[3],P[4],smoothstep(.1,.42,lum(c)));b=mix(b,P[5],smoothstep(.42,.8,lum(c)));b=mix(b,P[6],smoothstep(.0,.12,c.b-c.r)*.85);b*=1.+(x+y)*1.6;return mix(b,P[0],smoothstep(W+.75,W-.1,d)*.85);}`
};
const MAIN = `void main(){vec2 f=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y),u=f/R,c=floor(f/(2.4*dp)),b=floor(f/(7.*dp));
 float sh=tall>.5?mix(.2,1.,smoothstep(.44,.8,u.y)):mix(.17,1.,smoothstep(.22,.62,u.x+(.5-u.y)*.1));sh*=mix(.16,1.,smoothstep(.03,.18,u.y))*mix(.12,1.,smoothstep(.01,.15,1.-u.y));
 sh=mix(sh,1.,bare);
 bool two=h(b+7.)*.3+u.x*.7<go*1.02&&go>0.;vec3 k,tr;if(two){k=kB(tB,SB,FB,PB,f,sh);tr=at(tB,SB,FB,f);}else{k=kA(tA,SA,FA,PA,f,sh);tr=at(tA,SA,FA,f);}
 float d=distance((c+.5)*2.4*dp,M)/max(two?rad:old,1.);gl_FragColor=vec4(mix(k,tr*mix(.5,1.,sh),step(h(c),smoothstep(1.,.5,d))),1.);}`;
const kind = (s, k) => `vec3 k${s}(sampler2D t,vec2 S,vec2 F,vec3 P[8],vec2 f,float sh){return ${k == 'powder' ? 'powder(t,S,F,P,f,sh)' : `mix(vec3(.082,.036,.125),${k}(t,S,F,P,f),sh)`};}`;
// The colours each craft is worked in.
export const PAL = {
  powder: ['#170B22', '#8E2C6C', '#FFB37A'],
  contour: ['#5B2A16', '#8A4B2A', '#C98A5A', '#7FA36B', '#E3DDB4', '#FBF7EA', '#9CC7DE', '#2B1A12'],
  beads: ['#15101A', '#FBF7EE', '#D7202B', '#F47B20', '#FFC629', '#1F55B5', '#178A4B', '#7CC7E8'],
  wood: ['#1A1B35', '#27497F', '#7E9FB4', '#F2E5CC', '#EFAFA8', '#D8636C', '#5E7A4F', '#C99A4B'],
  stitch: ['#C02637', '#1F3A6E', '#2F7A4D', '#E3A81C', '#1C1A20', '#DE6A86', '#2E8C93', '#F4EBDD'],
  words: ['#170B22'],
  knit: ['#14213D', '#284B7A', '#6F9CC0', '#C9DCE6', '#F5F0E6', '#B3262E', '#D9773B', '#2A2A33'],
  weave: ['#1A1210', '#B4163A', '#F0598B', '#F58A1F', '#F7C948', '#3C7A3E', '#24336E', '#F1E4CC'],
  tile: ['#17348C', '#1FA3A8', '#C8352A', '#F7F5EE', '#7FA58A', '#0F1D4A', '#E0A63A', '#8FBFE0'],
  engrave: ['#1E3F78', '#234A35', '#8E2430', '#F4ECDB']
};
export const HELLO = 'hello|namaste|bonjour|こんにちは|hola|السلام عليكم|ciao|สวัสดี|olá|안녕하세요|merhaba|sawubona|你好|kia ora|jambo|xin chào|γεια σας|வணக்கம்|привет|aloha|halo|ሰላም|shalom|নমস্কার|hei|kumusta|mingalaba|ayubowan|talofa|sannu|tashi delek|salam|hallo|cześć|dia dhuit'.split('|');
// A page of greetings, 32 rows, drawn once and used as the ink for the picture that is written in words.
const page = () => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 1024; x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 1024); x.fillStyle = '#fff'; x.font = '700 29px Instrument, "Noto Sans", sans-serif'; x.textBaseline = 'middle'; let n = 0; for (let r = 0; r < 32; r++) { let p = 0; while (p < 1024) { const w = HELLO[n++ % HELLO.length], m = x.measureText(w).width; if (p + m > 1030) { n--; break; } x.fillText(w, p, r * 32 + 17); p += m + 9; } } return c; };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), flat = p => new Float32Array(Array.from({ length: 8 }, (_, i) => rgb(p[i % p.length])).flat());

// open: used by the trip show, where each picture starts as craft and then clears to the whole photograph.
// L: the pictures in order, { src, kind, pal, focus, at }. Shows one, then the next every `every` ms until paused. on(i) runs when picture i takes over.
export function crafts(box, L, { still = false, every = 11000, r = .34, at = [.63, .5], open = false, on = () => { } }) {
  const img = box.querySelector('img'), cv = document.createElement('canvas'), gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }), zone = box.parentElement; let i = 0, alive = true, timer = 0, paused = still || L.length < 2, busy = false, seen = true;
  const pic = n => new Promise((y, x) => { const m = new Image(); m.onload = () => y(m); m.onerror = x; if (/^https:/.test(L[n].src)) m.crossOrigin = 'anonymous'; m.src = L[n].src; }), plan = () => { clearTimeout(timer); if (!paused && alive) timer = setTimeout(() => document.hidden || !seen ? plan() : show(i + 1), every); };
  const swap = async n => { const m = await pic(n); if (alive) { img.src = m.src; i = n; on(i); } }; let show = async n => { if (busy || !alive) return false; busy = true; let ok = true; try { await swap((n + L.length) % L.length); } catch { ok = false; } busy = false; plan(); return ok; };
  const api = { next: () => show(i + 1), go: (n, cut) => show(n, cut), pause: v => { paused = v ?? !paused; plan(); return paused; }, stop: () => { alive = false; clearTimeout(timer); } };
  if (!gl) { plan(); return api; }
  const T = [0, 1, 2].map(() => gl.createTexture()), dpr = Math.min(devicePixelRatio || 1, 2), m = { x: 0, y: 0, tx: 0, ty: 0, r: 0, tr: 0, old: 0 }, made = {}; let W = 0, H = 0, ready = false, frame = 0, home = true, go = 1, t1 = 0, born = 0, last = 0, next = null, P = null, inked = false;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  // One small program for each pair of crafts, so a phone never has to compile all ten.
  const program = (a, b) => made[a + b] ??= (() => { const p = gl.createProgram(), add = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); gl.attachShader(p, x); return x; }; add(gl.VERTEX_SHADER, VS); const f = add(gl.FRAGMENT_SHADER, BASE + [...new Set([a, b])].map(k => ART[k]).join('\n') + kind('A', a) + kind('B', b) + MAIN); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); return { p, f, u: {} }; })();
  const ok = p => { if (p.ok ??= gl.getProgramParameter(p.p, gl.LINK_STATUS)) return true; console.warn('crafts', gl.getShaderInfoLog(p.f)); return false; }, u = n => P.u[n] ??= gl.getUniformLocation(P.p, n);
  const wrap = (m, repeat) => { for (const [k, v] of [[gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
  let slot = 0; const where = [0, 0];
  const use = (a, b) => { P = program(L[a].kind, L[b].kind); if (!ok(P)) return false; gl.useProgram(P.p); if (!inked && [a, b].some(n => L[n].kind == 'words')) { inked = true; gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, T[2]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, page()); wrap(0, true); } gl.uniform1i(u('tG'), 2);
    [[a, 'A'], [b, 'B']].forEach(([n, s], side) => { gl.activeTexture(gl.TEXTURE0 + side); gl.bindTexture(gl.TEXTURE_2D, T[where[side]]); gl.uniform1i(u('t' + s), side); gl.uniform2fv(u('S' + s), L[n].size); gl.uniform2fv(u('F' + s), L[n].focus || [.5, .5]); gl.uniform3fv(u('P' + s + '[0]'), flat(L[n].pal)); }); return true; };
  const full = () => Math.hypot(W, H) * 1.3; let later = 0; const clear = () => { clearTimeout(later); later = setTimeout(() => { m.tr = full(); wake(); }, still ? 0 : 650); };
  const rest = () => { if (open) { m.tx = W * .5; m.ty = H * .42; if (!t1) clear(); return; } const a = L[i].at?.[H > W ? 1 : 0] || at; m.tx = W * a[0]; m.ty = H * a[1]; m.tr = Math.min(W, H) * r; home = true; }, wake = () => { if (!frame && alive) frame = requestAnimationFrame(draw); };
  const size = () => { const b = box.getBoundingClientRect(), w = Math.round(b.width * dpr), h = Math.round(b.height * dpr); if (!w || w == W && h == H) return; W = cv.width = w; H = cv.height = h; gl.viewport(0, 0, W, H); if (home) { rest(); m.x = m.tx; m.y = m.ty; if (still) m.r = m.tr; } wake(); };
  const draw = now => { frame = 0; if (!alive || !ready || !W) return; born ||= now; const e = still ? 1 : .15; m.x += (m.tx - m.x) * e; m.y += (m.ty - m.y) * e; m.r = open && !still ? Math.min(m.tr, m.r + Math.min(50, now - last) * full() / 1500) : m.r + (m.tr - m.r) * (still ? 1 : now - born < 1700 ? .05 : .12); last = now; if (t1) go = Math.min(1, (now - t1) / (still ? 1 : open ? 900 : 1500));
    gl.uniform2f(u('R'), W, H); gl.uniform2f(u('M'), m.x, m.y); gl.uniform1f(u('rad'), m.r); gl.uniform1f(u('old'), open ? m.old : m.r); gl.uniform1f(u('bare'), open ? 1 : 0); gl.uniform1f(u('dp'), dpr * (W / dpr < 700 ? .74 : W / dpr > 1700 ? 1.25 : 1)); gl.uniform1f(u('tall'), H > W ? 1 : 0); gl.uniform1f(u('go'), go); gl.drawArrays(gl.TRIANGLES, 0, 3); cv.classList.add('on');
    if (t1 && go >= 1) { t1 = 0; busy = false; if (open) { if (next != null) { const n = next; next = null; show(n); } else clear(); } } if (t1 || Math.abs(m.tx - m.x) + Math.abs(m.ty - m.y) + Math.abs(m.tr - m.r) > .8) wake(); };
  const put = (side, m, n) => { slot = 1 - slot; where[side] = slot; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T[slot]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, m); wrap(); L[n].size = [m.naturalWidth, m.naturalHeight]; };
  show = async (n, cut) => { n = (n + L.length) % L.length; if (busy && open) { next = n; return true; } if (busy || !alive || !ready) return false; busy = true; clearTimeout(timer); try { program(L[i].kind, L[n].kind); const p = await pic(n); if (!alive) return; where[0] = where[1]; put(1, p, n); if (!use(i, n)) throw 0; go = 0; if (open) { clearTimeout(later); m.old = m.r; m.r = m.tr = 0; } i = n; if (cut) { go = 1; t1 = 0; busy = false; clear(); } else t1 = performance.now(); if (home) rest(); on(i); wake(); plan(); return true; } catch { busy = false; plan(); return false; } };
  const first = () => { try { put(1, img, 0); where[0] = where[1]; if (!use(0, 0)) { api.stop(); return; } ready = true; box.append(cv); size(); wake(); plan(); } catch (e) { console.warn(e); } }; img.complete && img.naturalWidth ? first() : img.addEventListener('load', first, { once: true });
  const move = e => { if (e.pointerType == 'touch' && e.type == 'pointermove') return; if (e.target.closest?.('form,button,.lart')) { if (!home) out(); return; } const b = box.getBoundingClientRect(); m.tx = (e.clientX - b.left) * dpr; m.ty = (e.clientY - b.top) * dpr; m.tr = Math.min(W, H) * r * .9; home = false; wake(); }, out = () => { rest(); wake(); };
  if (!open) { zone.addEventListener('pointermove', move); zone.addEventListener('pointerdown', move); zone.addEventListener('pointerleave', out); } const ro = new ResizeObserver(size), io = new IntersectionObserver(l => seen = l.at(-1).isIntersecting); ro.observe(box); io.observe(box);
  api.stop = () => { alive = false; clearTimeout(timer); clearTimeout(later); ro.disconnect(); io.disconnect(); zone.removeEventListener('pointermove', move); zone.removeEventListener('pointerdown', move); zone.removeEventListener('pointerleave', out); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
  return api;
}
