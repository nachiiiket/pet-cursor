{
const W = 184, H = 183, COLS = 22, FOOT_X = 92, FOOT_Y = 142.4, UNIT = 0.8;   // one small picture, and where the animal stands in it
let ACTS = {};   // where each act starts on a small sheet, how many pictures it has, and seconds for each
const STEPS = 24;   // pictures in one stride
// Act and button name in the copy of the app window.
const MOVES = [
  ['walk', 'Move'],
  ['swat', 'Click'],
  ['roll', 'Scroll'],
  ['hold', 'Drag'],
  ['dizzy', 'Shake'],
  ['sleep', 'Rest'],
  ['mew', 'Volume'],
  ['trick', 'Trick'],
];
// The day on the page: act, and where it stands (part of the width).
const DAY = [['walk', .5], ['swat', .7], ['roll', .5], ['hold', .62], ['trick', .66], ['dizzy', .64], ['mew', .62], ['sleep', .68]];
const PX = 1.6;   // pixels for one unit of the art in the day, before it is scaled to the window
// Colours of the land behind each kind of animal: sky, hills, floor, text.
const LANDS = {
  home: ['#1b4543', '#2b6460', '#12302e', '#fff'], yard: ['#8fd3cb', '#4f9f8c', '#2c6b63', '#12302e'], forest: ['#f0a35e', '#b8622c', '#6e3717', '#2a1406'], snow: ['#a9cfe8', '#dcecf7', '#86b0ce', '#12302e'],
  bamboo: ['#cfe3a1', '#7fae5a', '#4c7a3a', '#1d3012'], jungle: ['#3d8a5c', '#1f6a45', '#12432c', '#fff'], savanna: ['#ffd68c', '#e2973d', '#b86a22', '#3a1d05'],
};
const HOMES = { 'Shiba Inu': 'yard', Corgi: 'yard', Beagle: 'yard', Hamster: 'yard', Rabbit: 'yard', Fox: 'forest', 'Red panda': 'forest', Raccoon: 'forest', Husky: 'snow', Panda: 'bamboo', Tiger: 'jungle', Bengal: 'jungle', Lion: 'savanna', Elephant: 'savanna', Giraffe: 'savanna' };
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v)), ease = v => { v = clamp(v); return v * v * (3 - 2 * v); };
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Sheets are unpacked away from the main thread and stay unpacked, so playing them costs one small copy.
const unpack = file => fetch('animals/' + file + '.webp').then(r => { if (!r.ok) throw Error(file); return r.blob(); }).then(createImageBitmap);

// One small picture. With a second one it shows a mix of both, so slow breathing never steps.
function draw(canvas, sheet, index, flip, next = index, mix = 0) {
  mix = next === index ? 0 : Math.round(mix * 12) / 12;
  const key = index + mix + (flip ? 1000 : 0);
  if (canvas.sheet === sheet && canvas.key === key) return;   // the same picture is still up
  canvas.sheet = sheet; canvas.key = key;
  const g = canvas.pen ||= canvas.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, W, H);
  if (flip) g.setTransform(-1, 0, 0, 1, W, 0);
  const one = i => g.drawImage(sheet, i % COLS * W, (i / COLS | 0) * H, W, H, 0, 0, W, H);
  if (!mix) return one(index);
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 1 - mix; one(index); g.globalAlpha = mix; one(next);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
// The same for the large sheets, which hold only the part of the picture that is used.
function part(canvas, sheet, index, cols) {
  if (canvas.sheet === sheet && canvas.index === index) return;
  canvas.sheet = sheet; canvas.index = index;
  const g = canvas.pen ||= canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  g.clearRect(0, 0, w, h);
  g.drawImage(sheet, index % cols * w, (index / cols | 0) * h, w, h, 0, 0, w, h);
}

// One picture of an act at a time, for the previews. Looping acts repeat; the others end and return null.
function still(act, t, animal, loop) {
  let [from, n, step] = ACTS[act] || [];
  if (act === 'walk') { from = 0; n = STEPS; step = animal.stride / 300 / n; }
  if (act === 'trick') step = animal.trick / n;
  let i = Math.floor(t / step);
  if (act === 'sit' || act === 'hold') { i %= 2 * n - 2; if (i >= n) i = 2 * n - 2 - i; return from + i; }   // there and back, so breathing never jumps
  if (act === 'roll') { i %= loop ? 2 * n : 1e9; if (i >= 2 * n) return null; return from + (i < n ? i : 2 * n - 1 - i); }
  if (i >= n && !loop && act !== 'walk' && act !== 'sleep') return null;
  return from + i % n;
}
// Draws an act at any moment; the slow ones flow from picture to picture. Returns the picture, or null at the end.
function act(canvas, sheet, name, t, animal, loop) {
  const i = still(name, t, animal, loop);
  if (i === null) return null;
  const step = ACTS[name]?.[2], soft = name === 'sit' || name === 'sleep' || name === 'hold';
  draw(canvas, sheet, i, false, soft ? still(name, t + step, animal, true) : i, t / step % 1);
  return i;
}
const slide = (animal, index) => animal.roll[index - ACTS.roll[0]] * UNIT;

// In a preview it rolls a third of a turn to each side, over exactly the ground it turns over. More would take the elephant off the edge.
function sway(canvas, animal, t) {
  const n = ACTS.roll[1], far = n / 3, k = Math.floor(t / ACTS.roll[2]) % (4 * far), turn = k <= far ? k : k <= 3 * far ? 2 * far - k : k - 4 * far;
  const at = turn < 0 ? turn + n : turn, full = animal.roll[n - 1] * n / (n - 1);
  canvas.style.transform = `translateX(${(animal.roll[at] - (turn < 0 ? full : 0)) * UNIT / W * 100}%)`;
  return ACTS.roll[0] + at;
}

// ---- films: 60 pictures a second. The upper half of a film holds the colours, the lower half how solid they are ----
let ready = Promise.reject(Error('no WebGL')); ready.catch(() => {});
const gl = (() => {
  const c = document.createElement('canvas'), g = c.getContext('webgl', { premultipliedAlpha: true, antialias: false, depth: false });
  if (!g) return null;
  const add = (p, type, text) => { const s = g.createShader(type); g.shaderSource(s, text); g.compileShader(s); g.attachShader(p, s); }, p = g.createProgram();
  add(p, g.VERTEX_SHADER, 'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x,1.-a.y);gl_Position=vec4(a*2.-1.,0,1);}');
  add(p, g.FRAGMENT_SHADER, 'precision mediump float;uniform sampler2D t;varying vec2 v;void main(){float a=clamp(texture2D(t,vec2(v.x,v.y*.5+.5)).r*1.02-.01,0.,1.);gl_FragColor=vec4(min(texture2D(t,vec2(v.x,v.y*.5)).rgb,a),a);}');
  g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p);
  // The first link can take more than a second. The browser does it aside, and nothing may ask for the program before it is done.
  const aside = g.getExtension('KHR_parallel_shader_compile');
  ready = new Promise(yes => { const ask = () => { if (aside && !g.getProgramParameter(p, aside.COMPLETION_STATUS_KHR)) return setTimeout(ask, 30); g.useProgram(p); yes(); }; ask(); });
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW);
  g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  g.bindTexture(g.TEXTURE_2D, g.createTexture());
  for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
  return g;
})();
class Film {
  constructor(file, info) {
    Object.assign(this, info); this.file = file; this.time = 0; this.fresh = this.ready = false; this.wide = this.w * (this.cols || 1); this.high = this.h * (this.rows || 1);
    const v = this.video = document.createElement('video');
    v.muted = v.playsInline = true; v.preload = 'auto'; v.disableRemotePlayback = true;
    // From memory, so that a jump to another move takes no trip to the server.
    this.loaded = ready.then(() => fetch('animals/' + file + '.mp4')).then(r => { if (!r.ok) throw Error(file); return r.blob(); }).then(b => new Promise((yes, no) => {
      if (this.closed) return no(Error('closed'));
      v.onerror = () => no(Error('cannot play ' + file)); v.onloadeddata = () => { v.pause(); this.ready = this.fresh = true; yes(this); };
      v.src = this.url = URL.createObjectURL(b); this.play();   // an iPhone loads nothing before it is told to play
    }));
    this.loaded.catch(() => {});
    if (v.requestVideoFrameCallback) { const seen = (_, m) => { this.time = m.mediaTime; this.fresh = true; if (!this.closed) v.requestVideoFrameCallback(seen); }; v.requestVideoFrameCallback(seen); }
    else v.ontimeupdate = v.onseeked = () => { this.fresh = true; };
  }
  look() { if (!this.video.requestVideoFrameCallback && this.time !== this.video.currentTime) { this.time = this.video.currentTime; this.fresh = true; } return this.fresh && this.video.readyState > 1; }
  play() { if (this.video.paused) this.video.play().catch(() => {}); }   // a phone that saves power may refuse; the first picture stays up then
  // Hands the current picture to paint(canvas), which copies from it at once.
  show(paint) {
    this.fresh = false;
    const c = gl.canvas;
    // It only ever grows, because films of two sizes take turns and a new size each time is slow. The picture is at the top left.
    if (c.width < this.wide || c.height < this.high) { c.width = Math.max(c.width, this.wide); c.height = Math.max(c.height, this.high); }
    gl.viewport(0, c.height - this.high, this.wide, this.high);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, this.video);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    paint(c);
  }
  close() { this.closed = true; this.video.removeAttribute('src'); this.video.load(); if (this.url) URL.revokeObjectURL(this.url); }
}
// Puts a canvas where a film's box lies, measured from the ground point.
function fit(canvas, f, unit) {
  canvas.width = f.w; canvas.height = f.h;
  Object.assign(canvas.style, { left: f.box[0] * unit + 'px', top: f.box[1] * unit + 'px', width: f.box[2] * unit + 'px', height: f.box[3] * unit + 'px', transformOrigin: -f.box[0] * unit + 'px 50%' });
}

function start(animals, films) {
  ACTS = films.acts;
  let pet = animals[0], sheet = null, wanted = null;

  // ---- the animal that follows the pointer ----
  const body = $('pet'), S = 0.8;   // drawn size against the picture
  const p = { x: innerWidth * .7, y: innerHeight * .6, act: 'sit', t: 0, still: 0, base: 0, dist: 0, flip: false, dir: 0, v: 0 };
  const m = { x: p.x, y: p.y, seen: false, down: false, since: 0, hit: false, turns: [], last: 0 };
  let on = !calm.matches;
  const go = act => { if (p.act === act) return; p.act = act; p.t = 0; if (act === 'roll') p.base = p.x; };

  addEventListener('pointermove', e => {
    const dx = e.clientX - m.x;
    if (Math.abs(dx) > 6) {   // quick turns left and right are a shake
      const now = performance.now(), sign = Math.sign(dx);
      if (sign !== m.last) { m.last = sign; m.turns = m.turns.filter(t => now - t < 700); m.turns.push(now); if (m.turns.length > 6 && p.act !== 'dizzy') { m.turns = []; go('dizzy'); } }
    }
    m.x = e.clientX; m.y = e.clientY; m.seen = true; p.still = 0;
  }, { passive: true });
  addEventListener('pointerdown', e => { m.x = e.clientX; m.y = e.clientY; m.seen = m.down = m.hit = true; m.since = p.still = 0; }, { passive: true });
  for (const up of ['pointerup', 'pointercancel']) addEventListener(up, () => { m.down = false; }, { passive: true });
  addEventListener('scroll', () => { p.still = 0; if (p.act === 'sit' || p.act === 'sleep' || p.act === 'trick') go('roll'); }, { passive: true });

  function follow(dt) {
    const k = UNIT * S, tx = m.x + (pet.away - 4) * k, ty = m.y - 2 * k, dx = tx - p.x, dy = ty - p.y, far = Math.hypot(dx, dy);
    p.t += dt; p.still += dt; if (m.down) m.since += dt;
    const near = p.act === 'walk' ? 2 : 46;
    if (m.hit && far < 90 && p.act !== 'dizzy') { m.hit = false; p.x = tx; p.y = ty; p.act = ''; go('swat'); }
    if (p.act === 'roll' && far > 110) { p.act = 'sit'; }
    if (['sit', 'walk', 'sleep', 'trick', 'mew'].includes(p.act)) {
      if (far > near) {
        go('walk');
        p.v += (Math.min(950, 50 + far * 6) - p.v) * Math.min(1, dt * 10);   // picks up speed and slows down like a body with weight
        const step = Math.min(far, p.v * dt);
        p.x += dx / far * step; p.y += dy / far * step;
        p.dist += step / k;
        // Eight directions: five are drawn, the other three are mirrored.
        const way = Math.atan2(-dy / .45, dx) / (Math.PI / 4), off = Math.abs((way - p.way + 12) % 8 - 4);
        if (!(off < .62)) p.way = Math.round(way);   // it keeps its direction until the pointer is clearly elsewhere
        const turn = p.way & 7;
        [p.dir, p.flip] = [[0, true], [3, true], [4, false], [3, false], [0, false], [1, false], [2, false], [1, true]][turn];
      } else if (p.act === 'walk') go('sit');
      else if (p.act === 'sit' && p.still > 14) go('sleep');
      else if (p.act === 'sit' && p.t > 3 && p.t < 3.1) go('trick');
    }
    if (p.act !== 'walk') { p.flip = false; p.v = 0; p.way = NaN; }
    if (p.act === 'sit' && m.down && m.since > .4 || p.act === 'swat' && m.down && p.t > .4) go('hold');
    if (p.act === 'hold') { p.x += dx * Math.min(1, dt * 14); p.y += dy * Math.min(1, dt * 14); if (!m.down) go('sit'); }
    let i;
    if (p.act === 'walk') draw(body, sheet, i = p.dir * STEPS + Math.floor(p.dist / pet.stride * STEPS) % STEPS, p.flip);
    else if ((i = act(body, sheet, p.act, p.t, pet)) === null) { p.act = 'sit'; p.t = 4; i = act(body, sheet, 'sit', p.t, pet); }
    const x = p.x + (p.act === 'roll' ? slide(pet, i) * S : 0);
    body.style.transform = `translate(${x - (p.flip ? W - FOOT_X : FOOT_X) * S}px,${p.y - FOOT_Y * S}px)`;
  }

  // ---- the copy of the app window ----
  const stage = $('stage'), stand = stage.parentNode, scenery = $('scenery'), land = scenery.querySelector('.land'), pen = stage.getContext('2d'), old = document.createElement('canvas');
  const show = { part: 'sit', t: 0, mix: 1, wait: false, go: '', x: 0 };   // go: 'out' walks off, 'in' walks on
  $('tries').innerHTML = MOVES.map(([act, name]) => `<button type="button" data-act="${act}"><canvas width="${W}" height="${H}"></canvas>${name}</button>`).join('');
  const tries = [...$('tries').children].map((b, i) => ({ canvas: b.firstChild, act: MOVES[i][0], over: false, t: 0 }));
  $('tries').onclick = e => { const b = e.target.closest('button'); if (b && !show.go) play(b.dataset.act); };
  tries.forEach(a => { const b = a.canvas.parentNode; b.onpointerenter = () => { a.over = true; a.t = 0; }; b.onpointerleave = () => { a.over = false; }; });
  const POSE = { sit: 1, walk: .1, swat: .13, roll: .35, hold: 0, dizzy: 1.9, sleep: 0, mew: .45, trick: 1.7 };   // the moment each button shows
  let stageSeen = false, film = null, coming = null, onStage = null;   // the film on the stage, the one that waits for its turn, and the animal that is there
  // Jumps to a part of the film. The last picture melts into the new one, so no jump is seen.
  function play(name, from = 0) {
    show.part = name; show.t = 0;
    if (!film) return;
    if (show.go !== 'in') { old.width = stage.width; old.height = stage.height; old.getContext('2d').drawImage(stage, 0, 0); show.mix = 0; }
    show.wait = true;
    film.video.currentTime = film.parts[name][0] + (calm.matches ? POSE[name] + .1 : from) + .001;
    if (calm.matches) film.video.onseeked = () => film.show(paint); else film.play();
  }
  function paint(c) {
    pen.clearRect(0, 0, stage.width, stage.height);
    if (show.mix < 1 && !calm.matches) {
      pen.globalCompositeOperation = 'lighter';
      pen.globalAlpha = 1 - show.mix; pen.drawImage(old, 0, 0); pen.globalAlpha = show.mix; pen.drawImage(c, 0, 0);
      pen.globalAlpha = 1; pen.globalCompositeOperation = 'source-over';
    } else pen.drawImage(c, 0, 0);
  }
  function enter() {   // the waiting film takes the stage
    film?.close(); film = coming; coming = null; show.go = ''; show.mix = 1;
    const same = onStage === pet; onStage = pet;   // its film takes over from its small pictures
    const box = film?.box || [-115, -178, 230, 228];   // without films it plays the small pictures
    stage.width = film ? film.w : W; stage.height = film ? film.h : H; stage.sheet = null;
    Object.assign(stage.style, { left: (box[0] + 115) / 2.3 + '%', top: (box[1] + 178) / 2.28 + '%', width: box[2] / 2.3 + '%', height: box[3] / 2.28 + '%', transform: '' });
    dress();
    if (!film || calm.matches || !stageSeen || same) return play('sit');
    const speed = 300 * stand.clientWidth / 230;   // as fast as its legs go
    show.x = scenery.clientWidth * .9; show.speed = speed; show.go = 'in';
    play('walk', 3 - show.x / speed);
    stage.style.transform = `translateX(${show.x}px)`;
  }
  function preview(dt) {
    show.t += dt;
    if (show.go === 'out') {
      if (show.t > .2) show.x -= show.speed * dt;
      if (show.x < -scenery.clientWidth) { if (coming) enter(); } else stage.style.transform = `translateX(${show.x}px)`;
    } else if (show.go && !show.wait) {
      show.x = Math.max(0, show.x - show.speed * dt);
      stage.style.transform = show.x ? `translateX(${show.x}px)` : '';
      if (!show.x) show.go = '';
    }
    if (film) {
      film.play();
      const [from, to, next] = film.parts[show.part];   // next: the moment of sitting that looks most like the end of this part
      if (film.look() && !film.video.seeking) {
        if (show.wait && film.time > from - .02 && film.time < to) show.wait = false;
        if (!show.wait) film.show(paint);
      }
      if (!show.wait) { show.mix = Math.min(1, show.mix + dt / .12); if (film.time > to - .02 && !show.go) play('sit', next); }
    } else if (sheet && !coming) {
      let i = show.part === 'roll' && show.t < 4 / 3 * ACTS.roll[1] * ACTS.roll[2] ? sway(stage, pet, show.t) : null;
      if (i !== null) draw(stage, sheet, i, false);
      else { stage.style.transform = ''; if (show.part === 'roll' || show.t > 5 || act(stage, sheet, show.part, show.t, pet) === null) { show.part = 'sit'; show.t %= 5; act(stage, sheet, 'sit', show.t, pet); } }
    }
    for (const a of tries) {
      if (a.over) a.t += dt;
      if (a.over && a.act === 'roll') { draw(a.canvas, sheet, sway(a.canvas, pet, a.t), false); continue; }
      a.canvas.style.transform = '';
      act(a.canvas, sheet, a.act, !a.over ? POSE[a.act] : a.act === 'swat' ? a.t % 1.3 % .58 : a.t, pet, true);
    }
  }
  // Name, land and sun of the animal on the stage.
  function dress() {
    const [sky, hill, floor, ink] = LANDS[HOMES[pet.name] || 'home'];
    $('stage-name').textContent = pet.name;
    scenery.style.color = ink; land.style.backgroundColor = sky;
    land.querySelector('svg').style.fill = hill; land.querySelector('i').style.backgroundColor = floor;
    land.querySelector('.sun').style.transform = `translateY(${(animals.indexOf(pet) * 37) % 90 - 20}px)`;
  }

  // ---- the friends on the first screen ----
  const heads = [...$('line-up').querySelectorAll('canvas')], friends = films.line;
  let topSeen = true, troupe = null;
  if (!calm.matches) new Film('line', friends).loaded.then(f => { troupe = f; f.video.loop = true; for (const c of heads) { c.width = f.w; c.height = f.h; } }, () => {});   // without it the still picture stays
  function greet() {
    troupe.play();
    if (troupe.look()) troupe.show(c => heads.forEach((h, i) => {
      const g = h.pen ||= h.getContext('2d');
      g.clearRect(0, 0, h.width, h.height); g.drawImage(c, i % troupe.cols * troupe.w, (i / troupe.cols | 0) * troupe.h, troupe.w, troupe.h, 0, 0, troupe.w, troupe.h);
      h.parentNode.classList.add('awake');
    }));
  }

  // ---- one day, eight moves: the camera walks along as the reader scrolls ----
  const day = $('moves'), view = day.querySelector('.view'), paws = [...$('paws').children];
  const layer = q => day.querySelector(q), sun = layer('.sun'), clouds = [...day.querySelectorAll('.cloud')], hills = [...day.querySelectorAll('.hills')], hits = $('hits');
  const acts = [...day.querySelectorAll('.scene')].map((el, i) => {
    const [act, ax] = DAY[i], info = films.day[act], canvas = el.querySelector('canvas');
    fit(canvas, info, PX);
    if (info.file) canvas.style.background = `url(animals/${info.file}.webp) 0 0/100% 100%`;   // until the film runs
    return { el, act, info, ax, canvas, spot: el.querySelector('.spot'), prop: el.querySelector('.arrow'), t: 0, sheet: null, film: null, asked: false, seen: false };
  });
  let q = 0, vw = 0, vh = 0, k = 1, from = 0, long = 1, daySeen = false, struck = 0;
  if (!calm.matches) { day.classList.add('live'); day.style.height = `calc(${acts.length * 62 + 60}svh)`; }
  // The day has just grown and pushed the target of a link like #price down; the lettering moves it once more when it arrives.
  if (location.hash) {
    const land = () => { $(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' }); return scrollY; };
    requestAnimationFrame(() => requestAnimationFrame(async () => {   // the browser has made its own correction by then
      const at = land();
      if (document.readyState !== 'complete') await new Promise(r => addEventListener('load', r));
      await document.fonts.ready;
      if (scrollY === at) land();   // not when the reader has moved on
    }));
  }
  function measure() {
    vw = view.clientWidth; vh = view.clientHeight; from = day.offsetTop; long = Math.max(1, day.offsetHeight - vh);
    k = calm.matches ? .8 : clamp(Math.min(vh / 620, vw / 420), .62, 1.3);
    day.style.setProperty('--k', k);
  }
  const wants = (a, yes) => {
    if (yes === a.asked || yes && calm.matches && a.info.file) return;
    a.asked = yes;
    if (!yes) { a.sheet?.close(); a.film?.close(); a.sheet = a.film = a.canvas.sheet = null; return; }   // the day is out of sight: free the memory
    if (a.info.file) { const f = a.film = new Film(a.info.file, a.info); f.video.loop = true; f.loaded.catch(() => {}); }
    else unpack('day-' + a.act).then(b => { if (!a.asked) return b.close(); a.sheet = b; if (calm.matches) part(a.canvas, b, a.info.n >> 1, a.info.cols); }, () => { a.asked = false; });
  };
  function story(dt) {
    const inView = scrollY + innerHeight > from && scrollY < from + long + vh;   // it gets ready a little earlier, but its films only run on screen
    const p = clamp((scrollY + 68 - from) / long) * (acts.length - 1 + .5);
    q += (p - q) * Math.min(1, dt * 9);
    // It lingers at each stop and hurries between two.
    const whole = Math.min(acts.length - 1, Math.floor(q)), cam = whole === acts.length - 1 ? whole : whole + ease((q - whole - .42) / .58), now = Math.round(cam);
    layer('.noon').style.opacity = ease(cam / 1.2); layer('.dusk').style.opacity = ease((cam - 5.1) / .8); const dark = layer('.night').style.opacity = ease((cam - 6.05) / .8);
    layer('.ground b').style.opacity = ease((cam - 4.8) / 2.2) * .8;
    day.classList.toggle('late', dark > .5);
    const arc = cam / 6;   // it rises and sets beside the words, never behind them
    sun.style.transform = `translate(${(vw < 700 ? .5 : .56 + arc * .36) * vw}px,${vh * (.74 - (vw < 700 ? 1.1 : 2.2) * arc * (1 - arc) + Math.max(0, arc - .9) * 2)}px)`;
    clouds.forEach((c, i) => { const x = ((i * .37 + .55 - cam * (.1 + i * .035)) % 1.3 + 1.3) % 1.3 * (vw + 220) - 220; c.style.transform = `translateX(${x}px)${i ? ` scale(${1 - i * .2})` : ''}`; c.style.opacity = .85 * (1 - ease(cam - 4.8)) * (vw < 700 ? 0 : ease((x / vw - .4) * 7)); });
    hills[0].style.transform = `translateX(${-cam / 7 * vw * 1.2}px)`; hills[1].style.transform = `translateX(${-cam / 7 * vw * 1.9}px)`;
    paws.forEach((b, i) => { b.className = i <= cam + .3 ? 'on' : ''; if (i === now) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    acts.forEach((a, i) => {
      const off = i - cam, seen = inView && Math.abs(off) < .999;
      wants(a, true);
      a.el.style.visibility = seen ? 'visible' : 'hidden';
      if (!seen) { if (a.seen && a.film) a.film.video.pause(); a.seen = false; return; }
      if (!a.seen) { a.seen = true; a.t = 0; if (a.film?.ready) a.film.video.currentTime = 0; }
      a.el.style.transform = `translate3d(${off * vw}px,0,0)`;
      a.t += dt;
      const f0 = a.film, t = f0?.ready ? f0.time : 0, long = a.info.parts?.loop[1];
      let x = a.ax * vw, index = 0, f = 1;
      if (vw < 700) x = vw * (a.act === 'mew' ? .42 : .56);
      if (a.act === 'walk' || a.act === 'roll') {   // these two go exactly as far as the reader scrolls
        const span = clamp(vw * .62, 200, 860), along = clamp((q - i + (i ? .5 : 0)) / (i ? 1 : .5)) * span, gone = along - (a.old ?? along);
        a.old = along;
        x = (vw - span) / 2 + along;
        if (Math.abs(gone) > .4) a.face = gone > 0 ? -1 : 1;   // the pictures face left
        const d = along / k / 1.6;   // in art units
        if (i) { const path = a.info.path, turn = -path[47] * 48 / 47, r = d % turn; index = 47; while (index && -path[index] > r) index--; f = -1; }
        else {
          a.go = (a.go || 0) + Math.abs(gone) / k / 1.6 / 76 * 36; index = Math.floor(a.go) % 36; f = a.face;
          a.prop.style.transform = `translate(${-f * 118 - 15}px,${-46 + Math.sin(a.t * 3) * 7}px)`;
        }
      } else if (a.act === 'hold') {
        const swing = a.t * 1.1; f = Math.cos(swing) > 0 ? -1 : 1;   // it is dragged behind the pointer, so it turns where the drag turns
        x += Math.sin(swing) * Math.min(150, vw * .14);
        a.el.querySelector('.file').style.transform = `translateX(${f < 0 ? 196 : 0}px) rotate(${Math.cos(swing) * 5}deg)`;
        a.prop.style.transform = `translate(${f < 0 ? 92 : -96}px,-26px)`;
      } else if (a.act === 'swat') {
        const down = t > .1 && t < .34; a.el.querySelector('.press').classList.toggle('down', down);
        if (down && !a.was) hits.textContent = ++struck; a.was = down;
      } else {
        if (a.act === 'dizzy') { const go = t < 1.1 ? 1 - t / 1.1 : t > long - .5 ? (t - long + .5) * 2 : 0; a.prop.style.transform = `translate(${-15 + Math.sin(a.t * 26) * 92 * go}px,-292px)`; }
        if (a.act === 'mew') [...a.el.querySelectorAll('.loud b')].forEach((b, j) => { b.className = t < 1.3 && t * 9 > j ? 'on' : ''; b.style.transform = `scaleY(${t < 1.3 ? 1 + .12 * Math.sin(a.t * 30 + j * 2) : 1})`; });
        if (a.act === 'trick') a.el.querySelectorAll('.flower').forEach((b, j) => { b.style.transform = `scale(${clamp(.35 + ease(a.t / 5 - j * .25) * .75)}) rotate(${Math.sin(a.t * 1.8 + j) * 5}deg)`; });
      }
      a.spot.style.transform = `translate3d(${x}px,0,0) scale(${k})`;
      a.canvas.style.transform = f < 0 ? 'scaleX(-1)' : '';
      if (a.sheet) part(a.canvas, a.sheet, index, a.info.cols);
      if (!f0?.ready) return;
      // Only the scene in the middle plays: two films at once cost pictures while scrolling.
      if (i === now) f0.play(); else { f0.video.pause(); if (a.canvas.pen) return; }
      if (f0.look()) f0.show(c => { const g = a.canvas.pen ||= a.canvas.getContext('2d'); g.clearRect(0, 0, f0.w, f0.h); g.drawImage(c, 0, 0); a.canvas.style.background = ''; });
    });
  }
  paws.forEach((b, i) => { b.onclick = () => scrollTo({ top: from - 68 + (i + (i ? .2 : 0)) / (acts.length - .5) * long, behavior: 'smooth' }); });
  new IntersectionObserver(l => { daySeen = l[0].isIntersecting; if (!daySeen) for (const a of acts) { wants(a, false); a.seen = false; } else if (calm.matches) for (const a of acts) wants(a, true); }, { rootMargin: '400px' }).observe(day);
  new IntersectionObserver(l => { topSeen = l[0].isIntersecting; }).observe($('top'));

  // ---- things that answer to how far the page is scrolled: the locks open, and the pet walks from step to step ----
  const pack = $('pack'), locks = [...pack.children], way = $('walkway'), walker = way.firstElementChild, stops = [...document.querySelectorAll('.steps li')];
  let opened = -1, wayOn = 0, wayAt = 0, wayGo = 0, wayFlip = true;
  function reach(el, a, b) { const r = el.getBoundingClientRect(); return clamp((innerHeight * a - r.top) / (innerHeight * (a - b))); }
  function scenes(dt) {
    const n = calm.matches ? 28 : 1 + Math.round(reach(pack, .88, .4) * 27);
    if (n !== opened) { opened = n; locks.forEach((l, i) => l.classList.toggle('open', i < n)); }
    const r = way.getBoundingClientRect();
    if (r.top > innerHeight || r.bottom < 0 || !sheet) return;
    const goal = calm.matches ? 1 : reach(way, .8, .25), step = clamp((goal - wayOn) * 6, -.55, .55) * dt;
    wayOn += Math.abs(goal - wayOn) < .002 ? goal - wayOn : step || goal;
    const far = r.width - 138, gone = wayOn * far - wayAt; wayAt += gone;
    if (Math.abs(gone) > .3) { wayGo += Math.abs(gone) / (UNIT * .75); wayFlip = gone > 0; draw(walker, sheet, Math.floor(wayGo / pet.stride * STEPS) % STEPS, wayFlip); }
    else draw(walker, sheet, still('sit', performance.now() / 1000, pet), wayFlip);
    walker.style.transform = `translateX(${wayAt}px)`;
    stops.forEach(li => li.classList.toggle('done', calm.matches || wayAt + 90 > li.offsetLeft - way.offsetLeft));
  }
  if (!calm.matches) {   // headings and panels rise a little as they come in; they are readable all the time
    const rise = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) { e.target.classList.remove('low'); rise.unobserve(e.target); } });
    for (const el of document.querySelectorAll('section:not(.day)>h2,.get h2,.plans>div,.app')) if (el.getBoundingClientRect().top > innerHeight) { el.classList.add('low'); rise.observe(el); }
  }
  new IntersectionObserver(l => { stageSeen = l[0].isIntersecting; if (!stageSeen) film?.video.pause(); }).observe(scenery);

  // ---- the menu ----
  const close = new Promise(r => new IntersectionObserver((l, o) => { if (l[0].isIntersecting) { o.disconnect(); r(); } }, { rootMargin: '1200px' }).observe(scenery));   // no big film before the reader comes near
  function choose(i, tell) {
    const next = animals[i];
    for (const b of $('menu').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.i == i);
    $('offer-text').textContent = next.free ? 'The white rat is free. Try any of the others here first.' : `You are trying the ${next.name}. In the app it stays inside the window until you unlock it.`;
    if (tell) $('say').textContent = next.name + ' is now the pet on this page.';
    wanted = next; coming?.close(); coming = null;
    unpack(next.file).then(async b => {
      if (wanted !== next) { b.close(); return; }   // another animal was picked meanwhile
      sheet?.close(); sheet = b; pet = next;
      if (!film) enter();   // the small pictures until the film is there
      if (film && stageSeen && !calm.matches) { if (show.go !== 'out') { show.go = 'out'; show.x = parseFloat(show.x) || 0; show.speed = 300 * stand.clientWidth / 230; play('walk'); } }   // it walks off first
      await close;
      if (wanted !== next) return;
      const reel = new Film(next.file, films[next.file]);
      const ready = f => {
        if (wanted !== next) { reel.close(); return; }
        coming = f;
        if (show.go !== 'out') enter();
      };
      reel.loaded.then(ready, () => { show.go = ''; ready(null); });
    }, () => { if (tell) $('say').textContent = next.name + ' could not be loaded. Try again.'; });
  }
  for (const id of ['menu', 'line-up']) $(id).onclick = e => { const b = e.target.closest('button[data-i]'); if (b) { choose(+b.dataset.i, true); if (id === 'line-up') { b.classList.remove('hop'); b.offsetWidth; b.classList.add('hop'); } } };
  choose(0, false);

  const sw = $('pet-switch');
  const switched = () => { sw.setAttribute('aria-pressed', on); sw.textContent = 'Pet on this page: ' + (on ? 'on' : 'off'); if (!on) body.style.visibility = 'hidden'; };
  sw.onclick = () => { on = !on; switched(); };
  switched();

  // ---- paw prints that follow the reader down the page ----
  const trail = $('trail');
  let prints = [], shown = 0, walking = 0;
  function lay() {
    trail.textContent = ''; prints = [];
    const kept = shown; shown = 0;
    const top = $('kingdom').offsetTop, end = document.querySelector('footer').offsetTop, w = trail.clientWidth, sway = w / 2 - 34;
    const at = y => w / 2 + Math.sin((y - top) / 330 + 1.9) * sway;
    for (let y = top + 30, i = 0; y < end; i++) {
      const slope = (at(y + 1) - at(y - 1)) / 2, len = Math.hypot(slope, 1), side = (i % 2 ? 1 : -1) * 15;
      const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('viewBox', '-20 -20 40 40');
      s.innerHTML = '<use href="#paw"/>';
      s.style.left = at(y) + side / len + 'px'; s.style.top = y - side * slope / len + 'px';
      s.style.setProperty('--turn', Math.atan2(slope, -1) * 180 / Math.PI + 'deg');
      trail.append(s); prints.push([y, s]);
      y += 58 / len;
    }
    while (shown < Math.min(kept, prints.length)) prints[shown++][1].classList.add('on');
    step();
  }
  // One print at a time, left then right, however far the page jumped. A long way to go only makes the steps quicker.
  function step() {
    if (walking) return;
    const line = calm.matches ? 1e9 : scrollY + innerHeight * .78;
    let goal = 0;
    while (goal < prints.length && prints[goal][0] < line) goal++;
    if (goal === shown) return;
    if (calm.matches) { for (const [, s] of prints) s.classList.add('on'); shown = goal; return; }
    if (goal > shown) prints[shown++][1].classList.add('on'); else prints[--shown][1].classList.remove('on');
    walking = setTimeout(() => { walking = 0; step(); }, Math.max(28, 130 - Math.abs(goal - shown) * 6));
  }
  addEventListener('scroll', step, { passive: true });
  let wide = 0, tall = 0;
  new ResizeObserver(() => { const w = document.body.clientWidth, h = document.body.clientHeight; if (w !== wide || Math.abs(h - tall) > 4) { wide = w; tall = h; measure(); lay(); } }).observe(document.body);

  // ---- one clock for everything ----
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (on && m.seen && sheet) { follow(dt); body.style.visibility = 'visible'; }
    if (sheet && stageSeen) preview(dt);
    scenes(dt);   // first, because it measures: measuring after the others have moved things costs a layout
    if (troupe) { if (topSeen) greet(); else troupe.video.pause(); }
    if (daySeen) story(dt);
    requestAnimationFrame(frame);
  }
  if (calm.matches) {   // no movement: every preview is one picture
    const pose = () => { if (sheet) { if (!film) act(stage, sheet, show.part, POSE[show.part], pet, true); for (const a of tries) act(a.canvas, sheet, a.act, POSE[a.act], pet, true); scenes(0); } };
    setInterval(pose, 500);
  } else requestAnimationFrame(frame);
}

// The big buttons offer the version for this computer. A page cannot see which chip a Mac has, so there they lead to the list.
{
  const ua = navigator.userAgent, mac = /Macintosh/.test(ua) && navigator.maxTouchPoints < 2, linux = /Linux/.test(ua) && !/Android|CrOS/.test(ua);
  if (mac || linux) for (const a of document.querySelectorAll('[data-download]')) {
    a.textContent = mac ? 'Get it for Mac' : 'Get it for Linux';
    a.href = mac ? '#files' : a.href.replace('.exe', '-linux-x64.tar.gz');
  }
}

// Sign-in and the buy buttons. The app reads the same app.json to find the payment server; buying is closed while it names none.
shop.open.then(({ service, web }) => {
  $('buy-soon').hidden = !!service;
  if (!service || !web) return;
  const buttons = document.querySelectorAll('[data-buy]'), sign = $('sign'), note = $('shop-note');
  const show = () => {
    const who = shop.me();
    sign.hidden = false; sign.textContent = who ? 'Sign out' : 'Sign in';
    for (const b of buttons) { b.parentElement.hidden = false; b.removeAttribute('aria-disabled'); b.textContent = who?.premium ? 'Get the app' : 'Buy all animals'; b.href = who?.premium ? '#download' : '#price'; }
    note.textContent = !who ? '' : who.premium ? `Every animal is yours. Sign in as ${who.email} in the app.` : `Signed in as ${who.email}.`;
  };
  const run = job => job.catch(e => { show(); note.textContent = e.message; note.scrollIntoView({ block: 'center' }); });
  for (const b of buttons) b.onclick = e => {
    if (shop.me()?.premium) return;   // a plain link to the download by now
    e.preventDefault();
    if (b.ariaDisabled) return;
    for (const x of buttons) { x.ariaDisabled = 'true'; x.textContent = 'One moment'; }
    run(shop.buy().then(paid => { if (paid) { show(); note.scrollIntoView({ block: 'center' }); } }));
  };
  sign.onclick = () => { if (!shop.me()) return run(shop.enter(false)); delete localStorage.pass; show(); };
  show();
  if (shop.me()) shop.ask('pass').then(show, show);   // a purchase or a refund since the last visit
  addEventListener('pageshow', e => { if (e.persisted) show(); });   // Back from the payment page
});

Promise.all(['animals.json', 'films.json'].map(f => fetch(f).then(r => r.json()))).then(([animals, films]) => start(animals, films));
}
