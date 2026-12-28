// Turns the video someone sent into the one that is shown: at most 30 seconds, 720 pixels on the short side, without sound and
// without the hidden details a phone writes into it, such as the exact spot. It also takes the pictures the checker looks at, and it
// takes them from the finished video, so what is checked is what people see. Nothing is generated: frames are only made smaller.
const { spawn } = require('child_process'), fs = require('fs/promises'), path = require('path'), os = require('os');
const BIN = () => process.env.FFMPEG_PATH || require('ffmpeg-static'), MOST = 30, LEAST = 2;
const no = say => Object.assign(Error(say), { say }); // the sender's file is at fault, and this is what to tell them
const run = (args, ms) => new Promise((ok, bad) => {
  const c = spawn(BIN(), ['-hide_banner', '-nostdin', '-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'], env: {} }); let e = '', late = false;
  const t = setTimeout(() => { late = true; c.kill('SIGKILL'); }, ms);
  c.stderr.on('data', b => { if (e.length < 2e5) e += b; }); c.on('error', x => { clearTimeout(t); bad(x); }); c.on('close', code => { clearTimeout(t); ok({ code, late, e }); });
});
// The first bytes say what a file is. The name and the type it came with are not believed.
const type = b => b.length > 64 && b.toString('latin1', 4, 8) == 'ftyp' ? 'mov' : b.length > 64 && b.readUInt32BE(0) == 0x1A45DFA3 ? 'matroska' : '';
module.exports = async (buf, start = 0, ms = 150000) => {
  const kind = type(buf); if (!kind) throw no('That file is not a video this site can read. Send the original from your phone.');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'film-')), at = n => path.join(dir, n), t0 = Date.now();
  // Only plain files may be opened, and only as the kind just recognised, so a video cannot point the server somewhere else.
  const from = ['-protocol_whitelist', 'file', '-f', kind, '-i', at('in')];
  try {
    await fs.writeFile(at('in'), buf);
    const { e } = await run(from, 15000), v = (e.match(/Stream #.*Video:.*/) || [''])[0], [, w, h] = (v.match(/, (\d{2,5})x(\d{2,5})/) || []).map(Number), D = e.match(/Duration: (\d+):(\d+):([\d.]+)/), long = D ? D[1] * 3600 + D[2] * 60 + +D[3] : 0;
    if (!w) throw no('No moving picture was found in that file.');
    if (Math.min(w, h) < 600) throw no('That video is too small. Send the original from your phone, not a copy from a chat.');
    if (Math.max(w, h) > 4100 || Math.max(w, h) / Math.min(w, h) > 3) throw no('That video is too large or too narrow. Record in 1080p or 4K.');
    const s = Math.max(0, Math.min(+start || 0, long ? Math.max(0, long - LEAST) : 0));
    const bright = /smpte2084|arib-std-b67/.test(v) ? 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,' : ''; // phones film in HDR, which looks grey on other screens
    const size = "scale=w='if(gt(iw,ih),-2,min(720,iw))':h='if(gt(iw,ih),min(720,ih),-2)'";
    const r = await run(['-ss', String(s), ...from, '-t', String(MOST), '-map', '0:v:0', '-an', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1', '-vf', `${size},${bright}fps=30,format=yuv420p,setsar=1`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '25', '-maxrate', '2500k', '-bufsize', '5000k', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-movflags', '+faststart', at('out.mp4')], ms);
    if (r.late) throw no('That video took too long to prepare. Film in 1080p, or send a shorter one.');
    const film = await fs.readFile(at('out.mp4')).catch(() => null); if (r.code || !film?.length) throw no('That video could not be read to the end. Send the original from your phone.');
    const done = await run(['-i', at('out.mp4'), '-f', 'null', '-'], 30000), T = [...done.e.matchAll(/time=(\d+):(\d+):([\d.]+)/g)].at(-1), secs = T ? T[1] * 3600 + T[2] * 60 + +T[3] : 0;
    if (secs < LEAST - .2) throw no('That video is shorter than two seconds. Send a longer one.');
    // The cover is the most typical of its moments. The sheets hold a frame for every second, nine to a sheet, twice that for a short one.
    const a = await run(['-i', at('out.mp4'), '-vf', 'fps=2,thumbnail=70', '-frames:v', '1', '-q:v', '3', at('still.jpg')], 30000);
    const b = await run(['-i', at('out.mp4'), '-vf', `fps=${secs < 9 ? 2 : 1}:round=up,scale=w='if(gt(iw,ih),480,-2)':h='if(gt(iw,ih),-2,480)',tile=3x3`, '-q:v', '4', at('s%d.jpg')], 30000);
    if (a.code || b.code) throw Error('frames ' + (a.e + b.e).slice(-300));
    const sheets = await Promise.all((await fs.readdir(dir)).filter(f => /^s\d+\.jpg$/.test(f)).sort().slice(0, 4).map(f => fs.readFile(at(f)))); if (!sheets.length) throw Error('no frames');
    return { film, still: await fs.readFile(at('still.jpg')), sheets, secs: Math.max(1, Math.min(MOST, Math.round(secs))), ms: Date.now() - t0 };
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
};
