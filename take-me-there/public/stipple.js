// A real photograph drawn as grain in a few colours, clearing to the true photograph around the pointer.
// It changes nothing in the photograph itself: it is a filter over the <img> below it, and without WebGL the <img> is simply shown.
const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FS = `precision highp float;uniform sampler2D t;uniform vec2 R,S,M,F;uniform vec3 a,b,c;uniform float rad,cell,tall,flat_;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float b2(vec2 p){p=mod(floor(p),2.);return mod(2.*p.x+3.*p.y,4.);}float bay(vec2 p){return (4.*b2(p)+b2(p*.5)+.5)/16.;}
void main(){vec2 f=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y);float k=max(R.x/S.x,R.y/S.y);vec2 o=(R-S*k)*F;
 vec2 g=floor(f/cell),q=(g+.5)*cell;vec3 px=texture2D(t,(q-o)/(S*k)).rgb,tr=texture2D(t,(f-o)/(S*k)).rgb;
 float n=h(g),n2=h(g+17.3),l=dot(px,vec3(.3,.59,.11));vec2 u=f/R;
 float shade=mix(1.,tall>.5?mix(.3,1.,smoothstep(.42,.86,u.y)):mix(.26,1.,smoothstep(.2,.68,u.x+(.5-u.y)*.16)),1.-flat_);
 shade*=mix(.1,1.,smoothstep(.02,.17,u.y))*mix(.3,1.,smoothstep(0.,.11,1.-u.y));l=smoothstep(.06,.9,l);float v=pow(l,1.1)*shade;vec3 base=mix(a,b,smoothstep(.02,.62,v));float dot_=smoothstep(.5,.34,length(fract(f/cell)-.5));
 vec3 ink=mix(base,c,dot_*step(mix(bay(g),n,.42)*.94+.07,v*1.1));ink*=.94+.1*n2;
 float d=distance(q,M)/max(rad,1.),e=smoothstep(1.,.5,d);vec3 col=mix(ink,tr*mix(.55,1.,shade),step(n,e));gl_FragColor=vec4(col,1.);}`;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
export function stipple(box, { pal, at = [.72, .5], focus = [.5, .5], r = .2, flat = 0, still = false }) {
  const img = box.querySelector('img'), cv = document.createElement('canvas'), gl = cv.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false }); if (!gl) return () => { };
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(x)); return x; }, P = gl.createProgram();
  gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) return () => { }; gl.useProgram(P);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(P, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(P, 'p'), 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(P, n), dpr = Math.min(devicePixelRatio || 1, 2); let W = 0, H = 0, alive = true, frame = 0, ready = false, t0 = 0, home = true; const m = { x: 0, y: 0, tx: 0, ty: 0, r: 0, tr: 0 };
  const rest = () => { m.tx = W * at[0]; m.ty = H * at[1]; m.tr = Math.min(W, H) * r; home = true; };
  const size = () => { const b = box.getBoundingClientRect(); W = cv.width = Math.round(b.width * dpr); H = cv.height = Math.round(b.height * dpr); gl.viewport(0, 0, W, H); if (home) { rest(); m.x = m.tx; m.y = m.ty; if (still || !t0) m.r = still ? m.tr : Math.hypot(W, H); } go(); };
  const draw = now => { frame = 0; if (!alive || !ready || !W) return; if (!t0) t0 = now;
    const k = still ? 1 : now - t0 < 1700 ? .05 : .14; m.x += (m.tx - m.x) * (still ? 1 : .16); m.y += (m.ty - m.y) * (still ? 1 : .16); m.r += (m.tr - m.r) * k;
    gl.uniform2f(U('R'), W, H); gl.uniform2f(U('S'), img.naturalWidth, img.naturalHeight); gl.uniform2f(U('M'), m.x, m.y); gl.uniform2f(U('F'), focus[0], focus[1]); gl.uniform1f(U('rad'), m.r); gl.uniform1f(U('cell'), Math.max(2, Math.round((W / dpr < 700 ? 2 : 2.4) * dpr))); gl.uniform1f(U('tall'), H > W ? 1 : 0); gl.uniform1f(U('flat_'), flat); pal.forEach((c, i) => gl.uniform3fv(U('abc'[i]), rgb(c))); gl.drawArrays(gl.TRIANGLES, 0, 3); cv.classList.add('on');
    if (Math.abs(m.tx - m.x) + Math.abs(m.ty - m.y) + Math.abs(m.tr - m.r) > .8) go(); };
  const go = () => { if (!frame && alive) frame = requestAnimationFrame(draw); };
  const load = () => { try { gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); ready = true; box.append(cv); size(); } catch (e) { console.warn(e); } };
  img.complete && img.naturalWidth ? load() : img.addEventListener('load', load, { once: true });
  const zone = box.parentElement, move = e => { if (e.pointerType == 'touch' && e.type == 'pointermove') return; const b = box.getBoundingClientRect(); m.tx = (e.clientX - b.left) * dpr; m.ty = (e.clientY - b.top) * dpr; m.tr = Math.min(W, H) * r * 1.15; home = false; go(); }, out = () => { rest(); go(); };
  zone.addEventListener('pointermove', move); zone.addEventListener('pointerdown', move); zone.addEventListener('pointerleave', out); const ro = new ResizeObserver(size); ro.observe(box);
  return () => { alive = false; ro.disconnect(); zone.removeEventListener('pointermove', move); zone.removeEventListener('pointerdown', move); zone.removeEventListener('pointerleave', out); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
}
