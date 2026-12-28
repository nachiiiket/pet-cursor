{
// Leave empty until the app can be downloaded; then the buttons link to it.
const DOWNLOAD = '';

const W = 184, H = 183, COLS = 16, FOOT_X = 92, FOOT_Y = 142.4, UNIT = 0.8;   // one picture, and where the animal stands in it
// Where each act starts on the sheet, how many pictures it has, and seconds for each.
const ACTS = { walk: [0, 12], sit: [60, 12, .12], swat: [72, 14, 1 / 24], roll: [86, 24, 1.1 / 24], trick: [110, 36], dizzy: [146, 28, 3.4 / 28], sleep: [174, 10, .123], mew: [184, 14, 1.2 / 14], hold: [198, 8, .12] };
const MOVES = [
  ['walk', 'Move', 'Move the mouse', 'It trots or runs after your pointer and sits down beside it.'],
  ['swat', 'Click', 'Click', 'It swats the exact spot, with sparks and a ring where the paw lands.'],
  ['roll', 'Scroll', 'Scroll', 'It tucks in and rolls over the floor, out and back.'],
  ['hold', 'Drag', 'Drag', 'It holds on with both front paws until you let go.'],
  ['dizzy', 'Shake', 'Shake the mouse', 'It spins, falls over and sees stars.'],
  ['sleep', 'Rest', 'Stop for a while', 'It curls up and goes to sleep.'],
  ['mew', 'Volume', 'Press a volume key', 'It speaks up in its own voice.'],
  ['trick', 'Trick', 'Let it settle', 'It shows the one trick its kind is known for.'],
];
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const LOCK = '<svg width="14" height="16" viewBox="0 0 14 16" aria-hidden="true"><path fill-rule="evenodd" d="M3 7V5a4 4 0 0 1 8 0v2h1.500v8h-11V7ZM5 7h4V5a2 2 0 0 0-4 0Z"/></svg>';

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
  const stage = $('stage'), show = { act: 'sit', t: 0 };
  $('tries').innerHTML = MOVES.map(([act, name]) => `<button type="button" data-act="${act}">${name}</button>`).join('');
  $('tries').onclick = e => { const b = e.target.closest('button'); if (b) { show.act = b.dataset.act; show.t = 0; } };
  function preview(dt) {
    show.t += dt;
    if (show.act === 'walk' && show.t > 3 || show.act === 'sleep' && show.t > 5 || show.act === 'hold' && show.t > 2.5) show.act = 'sit';
    const rolling = show.act === 'roll' && show.t < 4 / 3 * ACTS.roll[1] * ACTS.roll[2];
    let i = rolling ? sway(stage, pet, show.t) : show.act === 'roll' ? null : still(show.act, show.t, pet);
    if (!rolling) stage.style.transform = '';
    if (i === null) { show.act = 'sit'; show.t = 0; i = still('sit', 0, pet); }
    draw(stage, sheet, i, false);
  }

  // ---- the eight moves, each acted by another animal ----
  const cast = ['Fox', 'White rat', 'Panda', 'Red panda', 'Husky', 'Black cat', 'Lion', 'Elephant'].map(n => animals.find(a => a.name === n));
  $('moves-list').innerHTML = MOVES.map(([, , you, it], i) => `<li class="move"><canvas width="184" height="183" role="img" aria-label="${cast[i].name}"></canvas><b>${you}</b><span>${it}</span></li>`).join('');
  // Their pictures share one sheet, act after act in the order of MOVES.
  let first = 0, moves = null, asked = false;
  const acts = [...$('moves-list').querySelectorAll('canvas')].map((canvas, i) => {
    const a = { canvas, act: MOVES[i][0], animal: cast[i], shift: first - ACTS[MOVES[i][0]][0], seen: false, t: 0 };
    first += ACTS[a.act][1];
    return a;
  });
  const watch = new IntersectionObserver(list => {
    for (const e of list) acts.find(a => a.canvas === e.target).seen = e.isIntersecting;
    if (!asked && acts.some(a => a.seen)) { asked = true; unpack('moves').then(b => { moves = b; }, () => { asked = false; }); }
  }, { rootMargin: '300px' });
  acts.forEach(a => watch.observe(a.canvas));
  let stageSeen = false;
  new IntersectionObserver(l => { stageSeen = l[0].isIntersecting; }).observe(stage);

  // ---- the menu ----
  const tile = (a, i) => `<button type="button" data-i="${i}" aria-pressed="false"><i class="face" style="background-position:${i % 7 / 6 * 100}% ${(i / 7 | 0) / 3 * 100}%"></i>${a.name}${a.free ? '' : LOCK + '<span class="skip">, premium</span>'}</button>`;
  $('menu').innerHTML = '<h3>Free</h3><div class="grid">' + animals.map((a, i) => a.free ? tile(a, i) : '').join('') + '</div><h3>Premium</h3><div class="grid">' + animals.map((a, i) => a.free ? '' : tile(a, i)).join('') + '</div>';
  function choose(i, tell) {
    const next = animals[i];
    for (const b of $('menu').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.i == i);
    $('stage-name').textContent = next.name;
    $('offer-text').textContent = next.free ? 'The white rat is free. Try any of the others here first.' : `You are trying the ${next.name}. In the app it stays inside the window until you unlock it.`;
    if (tell) $('say').textContent = next.name + ' is now the pet on this page.';
    wanted = next;
    unpack(next.file).then(b => {
      if (wanted !== next) { b.close(); return; }   // another animal was picked meanwhile
      if (sheet) sheet.close();   // only one animal is kept unpacked: a sheet takes 28 MB
      sheet = b; pet = next;
      if (tell) { show.act = 'trick'; show.t = 0; }
      if (calm.matches) preview(0);
    }, () => { if (tell) $('say').textContent = next.name + ' could not be loaded. Try again.'; });
  }
  for (const id of ['menu', 'line-up']) $(id).onclick = e => { const b = e.target.closest('button[data-i]'); if (b) choose(+b.dataset.i, true); };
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
  new ResizeObserver(() => { const w = document.body.clientWidth, h = document.body.clientHeight; if (w !== wide || Math.abs(h - tall) > 4) { wide = w; tall = h; lay(); } }).observe(document.body);

  // ---- one clock for everything ----
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (on && m.seen && sheet) { follow(dt); body.style.visibility = 'visible'; }
    if (sheet && stageSeen) preview(dt);
    for (const a of acts) if (a.seen && moves) {
      a.t += dt;
      const i = a.act === 'roll' ? sway(a.canvas, a.animal, a.t) : still(a.act, a.act === 'swat' ? Math.min(a.t % 1.3, .57) : a.t, a.animal, true);
      draw(a.canvas, moves, i + a.shift, false);
    }
    requestAnimationFrame(frame);
  }
  if (calm.matches) {   // no movement: every preview is one picture
    const pose = () => { if (sheet) preview(0); if (moves) for (const a of acts) draw(a.canvas, moves, ACTS[a.act][0] + a.shift + (ACTS[a.act][1] >> 1), false); };
    setInterval(pose, 500);
  } else requestAnimationFrame(frame);
}

if (DOWNLOAD) for (const a of document.querySelectorAll('[data-download]')) a.href = DOWNLOAD;
else {
  $('download-text').textContent += ' The download opens soon. Until then, every animal is here to play with on this page.';
  $('download-link').remove();
}

fetch('animals.json').then(r => r.json()).then(start);
}
