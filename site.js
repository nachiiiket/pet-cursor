{
const W = 184, H = 183, COLS = 16, FOOT_X = 92, FOOT_Y = 142.4, UNIT = 0.8;   // one picture, and where the animal stands in it
// Where each act starts on the sheet, how many pictures it has, and seconds for each.
const ACTS = { walk: [0, 12], sit: [60, 12, .12], swat: [72, 14, 1 / 24], roll: [86, 24, 1.1 / 24], trick: [110, 36], dizzy: [146, 28, 3.4 / 28], sleep: [174, 10, .123], mew: [184, 14, 1.2 / 14], hold: [198, 8, .12] };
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
// The day on the page: act, box of its pictures inside a 368 x 365 frame, pictures in a row, pictures, seconds each, where it stands (part of the width).
const DAY = [
  ['walk', 77, 123, 269, 178, 4, 12, 0, .5],
  ['swat', 61, 139, 226, 182, 4, 14, 1 / 24, .7],
  ['roll', 105, 162, 150, 141, 5, 24, 0, .5],
  ['hold', 87, 165, 263, 136, 3, 8, .12, .62],
  ['trick', 6, 94, 261, 271, 6, 36, 3.4 / 36, .66],
  ['dizzy', 45, 106, 264, 197, 6, 28, 3.4 / 28, .64],
  ['mew', 6, 98, 299, 204, 4, 14, 1.2 / 14, .62],
  ['sleep', 109, 98, 171, 203, 4, 10, .123, .68],
];
const FOOT = [184, 285];   // the ground point in that frame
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

function draw(canvas, sheet, index, flip) {
  if (canvas.sheet === sheet && canvas.index === index && canvas.flip === flip) return;   // the same picture is still up
  canvas.sheet = sheet; canvas.index = index; canvas.flip = flip;
  const g = canvas.pen ||= canvas.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
  if (flip) g.setTransform(-1, 0, 0, 1, W, 0);
  g.drawImage(sheet, index % COLS * W, (index / COLS | 0) * H, W, H, 0, 0, W, H);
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
  let [from, n, step] = ACTS[act];
  if (act === 'walk') step = animal.stride / 300 / n;
  if (act === 'trick') step = animal.trick / n;
  let i = Math.floor(t / step);
  if (act === 'sit' || act === 'hold') { i %= 2 * n - 2; if (i >= n) i = 2 * n - 2 - i; return from + i; }   // there and back, so breathing never jumps
  if (act === 'roll') { i %= loop ? 2 * n : 1e9; if (i >= 2 * n) return null; return from + (i < n ? i : 2 * n - 1 - i); }
  if (i >= n && !loop && act !== 'walk' && act !== 'sleep') return null;
  return from + i % n;
}
const slide = (animal, index) => animal.roll[index - ACTS.roll[0]] * UNIT;

// In a preview it rolls a third of a turn to each side, over exactly the ground it turns over. More would take the elephant off the edge.
function sway(canvas, animal, t) {
  const n = ACTS.roll[1], far = n / 3, k = Math.floor(t / ACTS.roll[2]) % (4 * far), turn = k <= far ? k : k <= 3 * far ? 2 * far - k : k - 4 * far;
  const at = turn < 0 ? turn + n : turn, full = animal.roll[n - 1] * n / (n - 1);
  canvas.style.transform = `translateX(${(animal.roll[at] - (turn < 0 ? full : 0)) * UNIT / W * 100}%)`;
  return ACTS.roll[0] + at;
}

function start(animals) {
  let pet = animals[0], sheet = null, wanted = null;

  // ---- the animal that follows the pointer ----
  const body = $('pet'), S = 0.8;   // drawn size against the picture
  const p = { x: innerWidth * .7, y: innerHeight * .6, act: 'sit', t: 0, still: 0, base: 0, dist: 0, flip: false, dir: 0 };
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
    const near = p.act === 'walk' ? 3 : 46;
    if (m.hit && far < 90 && p.act !== 'dizzy') { m.hit = false; p.x = tx; p.y = ty; p.act = ''; go('swat'); }
    if (p.act === 'roll' && far > 110) { p.act = 'sit'; }
    if (['sit', 'walk', 'sleep', 'trick', 'mew'].includes(p.act)) {
      if (far > near) {
        go('walk');
        const v = Math.min(900, Math.max(90, far * 5)), step = Math.min(far, v * dt);
        p.x += dx / far * step; p.y += dy / far * step;
        p.dist += step / k;
        // Eight directions: five are drawn, the other three are mirrored.
        const turn = Math.round(Math.atan2(-dy / .45, dx) / (Math.PI / 4)) & 7;
        [p.dir, p.flip] = [[0, true], [3, true], [4, false], [3, false], [0, false], [1, false], [2, false], [1, true]][turn];
      } else if (p.act === 'walk') go('sit');
      else if (p.act === 'sit' && p.still > 14) go('sleep');
      else if (p.act === 'sit' && p.t > 3 && p.t < 3.1) go('trick');
    }
    if (p.act !== 'walk') p.flip = false;
    if (p.act === 'sit' && m.down && m.since > .4 || p.act === 'swat' && m.down && p.t > .4) go('hold');
    if (p.act === 'hold') { p.x += dx * Math.min(1, dt * 14); p.y += dy * Math.min(1, dt * 14); if (!m.down) go('sit'); }
    let i = p.act === 'walk' ? p.dir * 12 + Math.floor(p.dist / pet.stride * 12) % 12 : still(p.act, p.t, pet);
    if (i === null) { p.act = 'sit'; p.t = 4; i = still('sit', 0, pet); }
    const x = p.x + (p.act === 'roll' ? slide(pet, i) * S : 0);
    draw(body, sheet, i, p.flip);
    body.style.transform = `translate(${x - (p.flip ? W - FOOT_X : FOOT_X) * S}px,${p.y - FOOT_Y * S}px)`;
  }

  // ---- the copy of the app window ----
  const stage = $('stage'), scenery = $('scenery'), land = scenery.querySelector('.land'), show = { act: 'sit', t: 0, go: 0 };
  $('tries').innerHTML = MOVES.map(([act, name]) => `<button type="button" data-act="${act}"><canvas width="${W}" height="${H}"></canvas>${name}</button>`).join('');
  const tries = [...$('tries').children].map((b, i) => ({ canvas: b.firstChild, act: MOVES[i][0], over: false, t: 0 }));
  $('tries').onclick = e => { const b = e.target.closest('button'); if (b) { show.act = b.dataset.act; show.t = 0; } };
  tries.forEach(a => { const b = a.canvas.parentNode; b.onpointerenter = () => { a.over = true; a.t = 0; }; b.onpointerleave = () => { a.over = false; }; });
  const POSE = { walk: .1, swat: .13, roll: .35, hold: 0, dizzy: 1.9, sleep: 0, mew: .45, trick: 1.7 };   // the moment each button shows
  let kept = null;   // the animal that is walking off the stage
  function preview(dt) {
    show.t += dt;
    if (show.go) {   // one leaves to the left, the next one trots in from the right
      show.go = Math.max(0, show.go - dt / (kept ? .55 : .9));
      const who = kept || pet, at = kept ? -(1 - show.go) * 130 : ease(show.go) * 130;
      draw(stage, kept ? kept.sheet : sheet, still('walk', show.t, who), false);
      stage.style.transform = `translateX(${at}%)`;
      if (!show.go && kept) { kept.sheet.close(); kept = null; show.go = 1; dress(); }
      else if (!show.go) { show.act = 'sit'; show.t = 0; stage.style.transform = ''; }
      return;
    }
    if (show.act === 'walk' && show.t > 3 || show.act === 'sleep' && show.t > 5 || show.act === 'hold' && show.t > 2.5) show.act = 'sit';
    const rolling = show.act === 'roll' && show.t < 4 / 3 * ACTS.roll[1] * ACTS.roll[2];
    let i = rolling ? sway(stage, pet, show.t) : show.act === 'roll' ? null : still(show.act, show.t, pet);
    if (!rolling) stage.style.transform = '';
    if (i === null) { show.act = 'sit'; show.t = 0; i = still('sit', 0, pet); }
    draw(stage, sheet, i, false);
    for (const a of tries) {
      if (a.over) a.t += dt;
      const j = a.over ? a.act === 'roll' ? sway(a.canvas, pet, a.t) : still(a.act, a.act === 'swat' ? Math.min(a.t % 1.3, .57) : a.t, pet, true) : still(a.act, POSE[a.act], pet, true);
      if (!a.over || a.act !== 'roll') a.canvas.style.transform = '';
      draw(a.canvas, sheet, j, false);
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

  // ---- the heads on the first screen turn to the pointer ----
  const heads = [...$('line-up').querySelectorAll('button')].map(b => ({ canvas: b.lastChild, turn: 4, up: 0, x: 0, y: 0 }));
  let looks = null, topSeen = true;
  if (!calm.matches) unpack('look').then(b => {
    looks = b; place();
    setTimeout(() => heads.forEach(h => h.canvas.parentNode.classList.add('awake')), 1500);   // after they have popped up
  }, () => {});
  function place() { for (const h of heads) { const r = h.canvas.getBoundingClientRect(); h.x = r.left + r.width * .43; h.y = r.top + scrollY + r.height * .85; } }
  function look(dt) {
    heads.forEach((h, row) => {
      const dx = m.x - h.x, dy = (m.y + scrollY - h.y) / .45;
      let to = m.seen ? (Math.atan2(-dy, dx) + Math.PI) / (Math.PI / 8) : 3;   // 0 is far left, 4 is the viewer, 8 is far right
      if (to > 8) to = dx < 0 ? 0 : 8;   // the pointer is above: look to its side
      h.turn += (to - h.turn) * Math.min(1, dt * 7);
      part(h.canvas, looks, row * 18 + Math.round(h.turn) + (m.seen && m.y + scrollY < h.y - h.canvas.clientHeight ? 9 : 0), 18);
    });
  }

  // ---- one day, eight moves: the camera walks along as the reader scrolls ----
  const day = $('moves'), view = day.querySelector('.view'), paws = [...$('paws').children], panda = animals.find(a => a.name === 'Panda');
  const layer = q => day.querySelector(q), sun = layer('.sun'), clouds = [...day.querySelectorAll('.cloud')], hills = [...day.querySelectorAll('.hills')], hits = $('hits');
  const acts = [...day.querySelectorAll('.scene')].map((el, i) => {
    const [act, x, y, w, h, cols, n, step, ax] = DAY[i], canvas = el.querySelector('canvas');
    canvas.width = w; canvas.height = h;
    canvas.style.cssText = `left:${x - FOOT[0]}px;top:${y - FOOT[1]}px;transform-origin:${FOOT[0] - x}px 50%`;
    return { el, act, cols, n, step, ax, canvas, spot: el.querySelector('.spot'), prop: el.querySelector('.arrow'), t: 0, sheet: null, asked: false, x: 0, face: 1, rest: 9 };
  });
  let q = 0, vw = 0, vh = 0, k = 1, from = 0, long = 1, daySeen = false, struck = 0;
  if (!calm.matches) { day.classList.add('live'); day.style.height = `calc(${acts.length * 62 + 60}svh)`; }
  function measure() {
    vw = view.clientWidth; vh = view.clientHeight; from = day.offsetTop; long = Math.max(1, day.offsetHeight - vh);
    k = calm.matches ? .8 : clamp(Math.min(vh / 620, vw / 420), .62, 1.3);
    day.style.setProperty('--k', k);
    place();
  }
  const wants = (a, yes) => {
    if (yes && !a.asked) { a.asked = true; unpack('move-' + a.act).then(b => { a.sheet = b; if (calm.matches) part(a.canvas, b, a.n >> 1, a.cols); }, () => { a.asked = false; }); }
    if (!yes && a.sheet) { a.sheet.close(); a.sheet = a.canvas.sheet = null; a.asked = false; }   // only the neighbours stay in memory
  };
  function story(dt) {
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
      const off = i - cam, seen = Math.abs(off) < .999;
      wants(a, Math.abs(i - q) < 2.2);
      a.el.style.visibility = seen ? 'visible' : 'hidden';
      if (!seen) { a.t = 0; return; }
      a.el.style.transform = `translate3d(${off * vw}px,0,0)`;
      a.t += dt;
      let x = a.ax * vw, index = 0, f = 1;
      if (vw < 700) x = vw * (a.act === 'mew' ? .42 : .56);
      if (a.act === 'walk' || a.act === 'roll') {   // these two go exactly as far as the reader scrolls
        const span = clamp(vw * .62, 200, 860), along = clamp((q - i + (i ? .5 : 0)) / (i ? 1 : .5)) * span, gone = along - (a.old ?? along);
        a.old = along;
        x = (vw - span) / 2 + along;
        if (Math.abs(gone) > .4) a.face = gone > 0 ? -1 : 1;   // the pictures face left
        const d = along / k / 1.6;   // in art units
        if (i) { const turn = -panda.roll[23] * 24 / 23, r = d % turn; index = 23; while (index && -panda.roll[index] > r) index--; f = -1; }
        else {
          a.go = (a.go || 0) + Math.abs(gone) / k / 1.6 / 76 * 12; index = Math.floor(a.go) % 12; f = a.face;
          a.prop.style.transform = `translate(${-f * 118 - 15}px,${-46 + Math.sin(a.t * 3) * 7}px)`;
        }
      } else if (a.act === 'hold') {
        const swing = a.t * 1.1; f = Math.cos(swing) > 0 ? -1 : 1;   // it is dragged behind the pointer, so it turns where the drag turns
        x += Math.sin(swing) * Math.min(150, vw * .14); index = still2(a);
        a.el.querySelector('.file').style.transform = `translateX(${f < 0 ? 196 : 0}px) rotate(${Math.cos(swing) * 5}deg)`;
        a.prop.style.transform = `translate(${f < 0 ? 92 : -96}px,-26px)`;
      } else if (a.act === 'swat') {
        const t = a.t % 1.7; index = Math.min(a.n - 1, Math.floor(t / a.step));
        const down = t > .1 && t < .34; a.el.querySelector('.press').classList.toggle('down', down);
        if (down && !a.was) hits.textContent = ++struck; a.was = down;
      } else {
        const loop = a.n * a.step + (a.act === 'mew' ? 1.1 : a.act === 'sleep' ? 0 : .8), t = a.t % loop;
        index = Math.min(a.n - 1, Math.floor(t / a.step));
        if (a.act === 'dizzy') { const go = t < 1.1 ? 1 - t / 1.1 : t > loop - .5 ? (t - loop + .5) * 2 : 0; a.prop.style.transform = `translate(${-15 + Math.sin(a.t * 26) * 92 * go}px,-292px)`; }
        if (a.act === 'mew') [...a.el.querySelectorAll('.loud b')].forEach((b, j) => { b.className = t < 1.3 && t * 9 > j ? 'on' : ''; b.style.transform = `scaleY(${t < 1.3 ? 1 + .12 * Math.sin(a.t * 30 + j * 2) : 1})`; });
        if (a.act === 'trick') a.el.querySelectorAll('.flower').forEach((b, j) => { b.style.transform = `scale(${clamp(.35 + ease(a.t / 5 - j * .25) * .75)}) rotate(${Math.sin(a.t * 1.8 + j) * 5}deg)`; });
      }
      a.spot.style.transform = `translate3d(${x}px,0,0) scale(${k})`;
      if (a.sheet) { part(a.canvas, a.sheet, index, a.cols); a.canvas.style.transform = f < 0 ? 'scaleX(-1)' : ''; }
    });
  }
  const still2 = a => { const j = Math.floor(a.t / a.step) % (2 * a.n - 2); return j < a.n ? j : 2 * a.n - 2 - j; };
  paws.forEach((b, i) => { b.onclick = () => scrollTo({ top: from - 68 + (i + (i ? .2 : 0)) / (acts.length - .5) * long, behavior: 'smooth' }); });
  new IntersectionObserver(l => { daySeen = l[0].isIntersecting; if (!daySeen) for (const a of acts) wants(a, false); else if (calm.matches) for (const a of acts) wants(a, true); }, { rootMargin: '400px' }).observe(day);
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
    if (Math.abs(gone) > .3) { wayGo += Math.abs(gone) / (UNIT * .75); wayFlip = gone > 0; draw(walker, sheet, Math.floor(wayGo / pet.stride * 12) % 12, wayFlip); }
    else draw(walker, sheet, still('sit', performance.now() / 1000, pet), wayFlip);
    walker.style.transform = `translateX(${wayAt}px)`;
    stops.forEach(li => li.classList.toggle('done', calm.matches || wayAt + 90 > li.offsetLeft - way.offsetLeft));
  }
  if (!calm.matches) {   // headings and panels rise a little as they come in; they are readable all the time
    const rise = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) { e.target.classList.remove('low'); rise.unobserve(e.target); } });
    for (const el of document.querySelectorAll('section:not(.day)>h2,.get h2,.plans>div,.app')) if (el.getBoundingClientRect().top > innerHeight) { el.classList.add('low'); rise.observe(el); }
  }
  let stageSeen = false;
  new IntersectionObserver(l => { stageSeen = l[0].isIntersecting; }).observe(scenery);

  // ---- the menu ----
  function choose(i, tell) {
    const next = animals[i];
    for (const b of $('menu').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.i == i);
    $('offer-text').textContent = next.free ? 'The white rat is free. Try any of the others here first.' : `You are trying the ${next.name}. In the app it stays inside the window until you unlock it.`;
    if (tell) $('say').textContent = next.name + ' is now the pet on this page.';
    wanted = next;
    unpack(next.file).then(b => {
      if (wanted !== next) { b.close(); return; }   // another animal was picked meanwhile
      if (kept) kept.sheet.close();
      kept = null;
      if (sheet && stageSeen && !calm.matches) { kept = { ...pet, sheet }; show.go = 1; show.t = 0; }   // it walks off first; then only one animal stays unpacked: a sheet takes 28 MB
      else if (sheet) sheet.close();
      sheet = b; pet = next;
      if (!kept) dress();
      if (calm.matches) preview(0);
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
    if (looks && topSeen) look(dt);
    if (daySeen) story(dt);
    requestAnimationFrame(frame);
  }
  if (calm.matches) {   // no movement: every preview is one picture
    const pose = () => { if (sheet) { preview(0); scenes(0); } };
    setInterval(pose, 500);
  } else requestAnimationFrame(frame);
}

// The app reads the same file to find the payment server. Buying is closed while it names none.
// The big buttons offer the version for this computer. A page cannot see which chip a Mac has, so there they lead to the list.
{
  const ua = navigator.userAgent, mac = /Macintosh/.test(ua) && navigator.maxTouchPoints < 2, linux = /Linux/.test(ua) && !/Android|CrOS/.test(ua);
  if (mac || linux) for (const a of document.querySelectorAll('[data-download]')) {
    a.textContent = mac ? 'Get it for Mac' : 'Get it for Linux';
    a.href = mac ? '#files' : a.href.replace('.exe', '-linux-x64.tar.gz');
  }
}
fetch('app.json').then(r => r.json()).then(shop => { $('buy-soon').hidden = !!shop.service; });

fetch('animals.json').then(r => r.json()).then(start);
}
