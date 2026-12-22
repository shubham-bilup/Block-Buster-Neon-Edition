const $ = id => document.getElementById(id);
const SHAPES = ['0','00,10','00,01','00,10,20','00,01,02','00,10,01','00,10,11','00,01,11','10,01,11',
 '00,10,20,30','00,01,02,03','00,10,01,11','00,10,20,11','10,01,11,21','00,01,02,12','10,11,12,02',
 '10,20,01,11','00,10,11,21','10,01,11,21,12','00,10,20,01,02','00,10,20,30,40'];
let s, mode, past, tool, drag, muted = false, audio;
const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const today = () => new Date().toISOString().slice(0, 10);
const key = () => mode === 'daily' ? 'eg2-daily-' + today() : 'eg2-' + mode;

function random() { // seeded, so the daily pieces match for everyone
  let t = s.seed = (s.seed + 0x6D2B79F5) | 0;
  t = Math.imul(t ^ t >>> 15, t | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
const newPiece = () => ({
  c: SHAPES[random() * SHAPES.length | 0].split(',').map(p => [+p[0], +p[1] || 0]),
  k: 1 + (random() * 5 | 0)
});
const fits = (p, x, y) => p.c.every(([a, b]) =>
  x + a >= 0 && x + a < 8 && y + b >= 0 && y + b < 8 && !s.g[(y + b) * 8 + x + a]);
const turn = p => {
  const h = Math.max(...p.c.map(c => c[1]));
  return { k: p.k, c: p.c.map(([a, b]) => [h - b, a]) };
};
const canPlace = p => s.g.some((_, i) => fits(p, i % 8, i / 8 | 0));

function start(m, fresh) {
  mode = m; past = null; tool = null;
  s = !fresh && load(key());
  if (!s) {
    s = { g: Array(64).fill(0), score: 0, combo: 0, rot: 3, bomb: 1,
      seed: mode === 'daily' ? +today().replaceAll('-', '') : Date.now() | 0 };
    s.p = [newPiece(), newPiece(), newPiece(), null]; // slot 3 is hold
  }
  draw(); checkOver();
}

function pieceEl(p) {
  const d = document.createElement('div');
  d.className = 'piece';
  d.style.gridTemplateColumns = `repeat(${Math.max(...p.c.map(c => c[0])) + 1},auto)`;
  for (const [a, b] of p.c) {
    const i = document.createElement('i');
    i.className = 'f c' + p.k;
    i.style.gridArea = `${b + 1}/${a + 1}`;
    d.append(i);
  }
  return d;
}

const lines = g => {
  const all = [];
  for (let i = 0; i < 8; i++) all.push([...Array(8)].map((_, j) => i * 8 + j), [...Array(8)].map((_, j) => j * 8 + i));
  return all.filter(l => l.every(i => g[i]));
};
const level = () => 1 + (s.score / 500 | 0);

function burst(i, color) {
  const r = $('board').children[i].getBoundingClientRect();
  for (let n = 0; n < 6; n++) {
    const d = document.createElement('i');
    d.className = 'spark c' + color;
    d.style.left = r.left + r.width / 2 + 'px'; d.style.top = r.top + r.height / 2 + 'px';
    d.style.setProperty('--x', (Math.random() - .5) * 160 + 'px');
    d.style.setProperty('--y', (Math.random() - .5) * 160 + 'px');
    document.body.append(d); setTimeout(() => d.remove(), 700);
  }
}
function shout(text) {
  const d = document.createElement('div');
  d.className = 'shout'; d.textContent = text;
  document.body.append(d); setTimeout(() => d.remove(), 900);
}

function paint(cleared = []) {
  [...$('board').children].forEach((el, i) => {
    el.className = 'c' + (s.g[i] ? ' f c' + s.g[i] : '') + (cleared.includes(i) ? ' pop' : '');
  });
}

function draw(cleared = []) {
  paint(cleared);
  $('level').textContent = level();
  [...$('slots').children].forEach((el, i) => {
    el.replaceChildren(s.p[i] ? pieceEl(s.p[i]) : (i === 3 ? 'Hold' : ''));
  });
  const best = Math.max(load(key() + '-best') || 0, s.score);
  save(key() + '-best', best); save(key(), s);
  $('score').textContent = s.score; $('best').textContent = best; $('combo').textContent = s.combo;
  $('rot').textContent = `Rotate (${s.rot})`; $('bomb').textContent = `Bomb (${s.bomb})`;
  $('undo').textContent = 'Undo';
  $('undo').disabled = !past;
  for (const id of ['rot', 'bomb']) $(id).classList.toggle('on', tool === id);
  for (const id of ['classic', 'daily']) $(id).classList.toggle('on', mode === id);
}

function beep(f) {
  if (muted) return;
  audio ||= new AudioContext();
  const o = audio.createOscillator(), g = audio.createGain();
  o.frequency.value = f; g.gain.value = .08;
  g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .2);
  o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + .2);
}

const refill = () => { if (!s.p[0] && !s.p[1] && !s.p[2]) s.p.splice(0, 3, newPiece(), newPiece(), newPiece()); };

function place(n, x, y) {
  past = JSON.stringify(s);
  const p = s.p[n], before = level();
  for (const [a, b] of p.c) s.g[(y + b) * 8 + x + a] = p.k;
  s.p[n] = null;
  const full = lines(s.g), cleared = [...new Set(full.flat())];
  cleared.forEach(i => { burst(i, s.g[i]); s.g[i] = 0; });
  s.combo = full.length ? s.combo + 1 : 0;
  const gain = p.c.length + full.length * full.length * 20 + s.combo * 10;
  s.score += gain;
  if (full.length > 1) s.bomb++;
  if (full.length && s.combo % 3 === 0) s.rot++;
  if (level() > before) { s.bomb++; shout('Level ' + level()); }
  else if (full.length) shout((s.combo > 1 ? `Combo x${s.combo} ` : ['Nice!', 'Great!', 'Amazing!'][Math.min(full.length, 3) - 1] + ' ') + '+' + gain);
  if (full.length) {
    navigator.vibrate?.(40);
    $('board').classList.remove('shake'); void $('board').offsetWidth; $('board').classList.add('shake');
    [0, 1, 2].forEach(k => setTimeout(() => beep(420 + s.combo * 60 + k * 140), k * 70));
  } else beep(220);
  refill();
  // classic: a fresh set always has at least one piece that fits
  if (mode === 'classic' && s.p.slice(0, 3).every(Boolean))
    for (let k = 0; k < 30 && !s.p.slice(0, 3).some(canPlace); k++) s.p[0] = newPiece();
  draw(cleared); checkOver();
}

function checkOver() {
  const movable = s.p.some(p => {
    if (!p) return false;
    for (let r = 0; r < (s.rot ? 4 : 1); r++, p = turn(p)) if (canPlace(p)) return true;
    return false;
  });
  const canStash = !s.p[3] && s.p.slice(0, 3).filter(Boolean).length === 1;
  if (movable || s.bomb || canStash || stats.coins >= (mode === 'daily' ? 15 : 15)) return;
  $('final').textContent = `You scored ${s.score}.`;
  if (!$('over').open) $('over').showModal();
}

// Where the dragged piece would land, or null
function target(e) {
  const a = $('board').children[0].getBoundingClientRect();
  const step = a.width + 2, r = drag.el.getBoundingClientRect();
  const x = Math.round((r.left - a.left) / step), y = Math.round((r.top - a.top) / step);
  return fits(s.p[drag.n], x, y) ? [x, y] : null;
}
function move(e) {
  if (!drag) return;
  const r = drag.el.getBoundingClientRect();
  drag.el.style.left = e.clientX - r.width / 2 + 'px';
  drag.el.style.top = e.clientY - r.height - 30 + 'px'; // stays above your finger
  paint();
  const t = target(e);
  if (!t) return;
  const g = [...s.g], p = s.p[drag.n], cells = $('board').children;
  for (const [a, b] of p.c) {
    const i = (t[1] + b) * 8 + t[0] + a;
    g[i] = p.k; cells[i].classList.add('f', 'ghost', 'c' + p.k);
  }
  lines(g).flat().forEach(i => cells[i].classList.add('will'));
}
function drop(e) {
  if (!drag) return;
  const t = target(e), n = drag.n;
  const h = $('slots').children[3].getBoundingClientRect();
  drag.el.remove(); drag = null;
  if (t) return place(n, ...t);
  if (n < 3 && e.clientX > h.left && e.clientX < h.right && e.clientY > h.top && e.clientY < h.bottom) {
    past = JSON.stringify(s);
    [s.p[n], s.p[3]] = [s.p[3], s.p[n]];
    refill();
  }
  draw(); checkOver();
}

for (let i = 0; i < 64; i++) {
  const c = document.createElement('div');
  c.onclick = () => {
    if (tool !== 'bomb') return;
    past = JSON.stringify(s);
    const hit = [];
    for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) {
      const a = i % 8 + x, b = (i / 8 | 0) + y;
      if (a >= 0 && a < 8 && b >= 0 && b < 8) { const q = b * 8 + a; if (s.g[q]) burst(q, s.g[q]); hit.push(q); s.g[q] = 0; }
    }
    s.bomb--; tool = null; beep(90); draw(hit); checkOver();
  };
  $('board').append(c);
}
for (let n = 0; n < 4; n++) {
  const el = document.createElement('div');
  el.className = 'slot' + (n === 3 ? ' hold' : '');
  el.onpointerdown = e => {
    if (!s.p[n] || drag) return;
    if (tool === 'rot') {
      past = JSON.stringify(s);
      s.p[n] = turn(s.p[n]); s.rot--; tool = null;
      draw(); return checkOver();
    }
    drag = { n, el: pieceEl(s.p[n]) };
    drag.el.classList.add('drag');
    document.body.append(drag.el);
    move(e);
  };
  $('slots').append(el);
}
addEventListener('pointermove', move);
addEventListener('pointerup', drop);
addEventListener('pointercancel', () => { drag?.el.remove(); drag = null; draw(); });
$('rot').onclick = () => { tool = tool !== 'rot' && s.rot ? 'rot' : null; draw(); };
$('bomb').onclick = () => { tool = tool !== 'bomb' && s.bomb ? 'bomb' : null; draw(); };
$('undo').onclick = () => { if (past) { s = JSON.parse(past); past = null; draw(); } };
$('classic').onclick = () => start('classic');
$('daily').onclick = () => start('daily');
$('new').onclick = () => start(mode, true);
$('again').onclick = () => { $('over').close(); start(mode, true); };
$('mute').onclick = () => { muted = !muted; $('mute').textContent = muted ? 'Sound off' : 'Sound on'; };
$('share').onclick = async () => {
  const text = `I scored ${s.score} in Ember Grid ${mode === 'daily' ? 'daily ' + today() : ''}. Beat me: ${location.href}`;
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); $('share').textContent = 'Copied'; }
  } catch {}
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

// ---------- Extras: coins, power-ups, Blitz, achievements, themes ----------
const stats = { coins: 30, lines: 0, games: 0, combo: 0, top: 0, ...load('eg2-stats') };
const GOALS = [['First clear', () => stats.lines >= 1], ['Line maker: 50 lines', () => stats.lines >= 50],
  ['Combo master: x5', () => stats.combo >= 5], ['High flyer: 1000 points', () => stats.top >= 1000],
  ['Legend: 3000 points', () => stats.top >= 3000], ['Regular: 10 new games', () => stats.games >= 10]];
const THEMES = [['Ocean', 0], ['Sunset', 25], ['Forest', 75]];
const keep = () => save('eg2-stats', stats);
const pay = cost => {
  if (stats.coins < cost) { shout('Need ' + cost + ' coins'); return false; }
  stats.coins -= cost; keep(); return true;
};
const baseDraw = draw, basePlace = place, baseStart = start;
draw = cleared => {
  baseDraw(cleared);
  $('coins').textContent = stats.coins;
  $('timer').textContent = mode === 'blitz' ? ` Time left: ${s.time}s` : '';
  $('hammer').classList.toggle('on', tool === 'hammer');
  $('blitz').classList.toggle('on', mode === 'blitz');
  $('shuffle').disabled = mode === 'daily';
};
start = (m, fresh) => {
  if (fresh) { stats.games++; keep(); }
  baseStart(m, fresh || m === 'blitz');
  if (m === 'blitz') s.time = 90;
  draw();
};
place = (n, x, y) => {
  if (mode === 'blitz' && s.time <= 0) return;
  const g = [...s.g];
  for (const [a, b] of s.p[n].c) g[(y + b) * 8 + x + a] = 1;
  const count = lines(g).length, done = GOALS.map(q => q[1]());
  stats.lines += count; stats.coins += count * 5;
  if (mode === 'blitz') s.time += count * 3;
  basePlace(n, x, y);
  stats.combo = Math.max(stats.combo, s.combo); stats.top = Math.max(stats.top, s.score); keep();
  GOALS.forEach((q, i) => { if (!done[i] && q[1]()) { stats.coins += 25; keep(); shout(q[0]); } });
  if (mode === 'blitz') past = null;
  draw();
};
$('hint').onclick = () => {
  let best;
  s.p.forEach(p => { if (p) for (let i = 0; i < 64; i++) if (fits(p, i % 8, i / 8 | 0)) {
    const g = [...s.g], at = p.c.map(([a, b]) => i + a + b * 8);
    at.forEach(q => g[q] = 1);
    const score = lines(g).length * 100 + at.reduce((t, q) => t +
      [q % 8 ? g[q - 1] : 1, q % 8 < 7 ? g[q + 1] : 1, q > 7 ? g[q - 8] : 1, q < 56 ? g[q + 8] : 1].filter(Boolean).length, 0);
    if (!best || score > best.score) best = { score, at };
  } });
  if (!best) return shout('No fit: try rotate or bomb');
  if (pay(10)) { draw(); best.at.forEach(q => $('board').children[q].classList.add('will')); }
};
$('shuffle').onclick = () => {
  if (mode !== 'daily' && pay(20)) { s.p.splice(0, 3, newPiece(), newPiece(), newPiece()); past = null; draw(); checkOver(); }
};
$('hammer').onclick = () => { tool = tool === 'hammer' ? null : 'hammer'; draw(); };
[...$('board').children].forEach((cell, i) => cell.addEventListener('click', () => {
  if (tool !== 'hammer' || !s.g[i] || !pay(15)) return;
  burst(i, s.g[i]); s.g[i] = 0; tool = null; past = null; draw([i]); checkOver();
}));
$('blitz').onclick = () => start('blitz', true);
function showStats() {
  $('record').textContent = `Lines ${stats.lines}, best score ${stats.top}, best combo ${stats.combo}`;
  $('goals').replaceChildren(...GOALS.map(([name, ok]) => {
    const li = document.createElement('li'); li.textContent = (ok() ? '✅ ' : '🔒 ') + name; return li;
  }));
  $('themes').replaceChildren(...THEMES.map(([name, need]) => {
    const b = document.createElement('button');
    b.textContent = stats.lines >= need ? name : `${name} (${need} lines)`;
    b.disabled = stats.lines < need;
    b.onclick = () => { document.body.dataset.theme = stats.theme = name; keep(); };
    return b;
  }));
  $('info').showModal();
}
$('stats').onclick = showStats;
$('close').onclick = () => $('info').close();
document.body.dataset.theme = stats.theme || 'Ocean';
setInterval(() => {
  if (mode !== 'blitz' || s.time <= 0 || $('info').open || $('over').open || document.hidden) return;
  s.time--; draw();
  if (!s.time) { drag?.el.remove(); drag = null; $('final').textContent = `Time up. You scored ${s.score}.`; $('over').showModal(); }
}, 1000);
start('classic');
