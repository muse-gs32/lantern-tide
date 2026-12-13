// Lantern Tide — a dusk fishing game.
// Cast from the old dock as the light fails: charge the throw, watch the
// bobber, strike when the fish takes, then play the line against the fight.
// Every catch is weighed, priced and written into the day's log; at dark the
// dock shop sells better tackle for tomorrow. Keyboard and mouse, offline.

import { SPECIES, RARITY_LABEL, RARITY_COLOR, pickSpecies, drawFish } from './fish.js';
import { ensureAudio, toggleMute, isMuted, sfx } from './audio.js';

const W = 1280, H = 720;
const SURFACE = 302;            // waterline y
const BOTTOM = 700;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
let seed = (parseInt(params.get('seed') || '7', 10) >>> 0) || 7;
function rng() { // mulberry32
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rand = (a, b) => a + rng() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- upgrades
const UPGRADES = [
  { id: 'rod',     name: 'Split-Cane Rod',  icon: '🎣', blurb: 'Reel faster, cast farther',      costs: [60, 140, 300] },
  { id: 'line',    name: 'Braided Line',    icon: '🧵', blurb: 'Tension climbs slower, snaps less', costs: [50, 120, 260] },
  { id: 'bait',    name: 'Glow Bait',       icon: '✨', blurb: 'Rarer fish, quicker bites',       costs: [70, 160, 340] },
  { id: 'lantern', name: 'Bright Lantern',  icon: '🏮', blurb: 'Fish gather from farther away',   costs: [45, 110, 240] },
];

// ------------------------------------------------------------------- state
const G = {
  state: 'title',           // title|aim|charge|flight|wait|bite|reel|caught|shop
  paused: false,
  time: 0,
  day: 1,
  dayLength: 150,
  timeLeft: 150,
  coins: 0,
  dayEarned: 0,
  quota: 120,
  log: [],                  // {name, kg, value, rarity, day}
  best: null,
  levels: { rod: 0, line: 0, bait: 0, lantern: 0 },
  anglerX: 228,
  mouse: { x: 820, y: 300, down: false },
  keys: {},
  power: 0, powerDir: 1,
  bobber: null,             // {x,y,vx,vy,landed,depth01}
  fish: [],
  particles: [],
  ripples: [],
  bubbles: [],
  fireflies: [],
  interested: null,         // fish eyeing the bait
  nibbleT: 0, biteT: 0, waitT: 0,
  hooked: null,             // {fish, progress, tension, surgeT, surging, shake}
  lastCatch: null,
  message: '', messageT: 0,
  shopHover: -1,
  frame: 0,
};

function say(text, seconds = 2.6) { G.message = text; G.messageT = seconds; }

function spawnFish(n) {
  for (let i = 0; i < n; i++) {
    const sp = pickSpecies(rng, G.levels.bait, rng());
    const depth01 = rand(sp.depth[0], sp.depth[1]);
    G.fish.push({
      sp, depth01,
      x: rand(360, 1220),
      y: SURFACE + 26 + depth01 * (BOTTOM - SURFACE - 60),
      dir: rng() < 0.5 ? -1 : 1,
      speed: rand(14, 34) * (1.15 - sp.rarity * 0.1),
      len: rand(sp.len[0], sp.len[1]),
      phase: rand(0, Math.PI * 2),
      homeY: 0, state: 'swim', fleeT: 0,
    });
    const f = G.fish[G.fish.length - 1];
    f.homeY = f.y;
  }
}

function resetDay() {
  G.timeLeft = G.dayLength;
  G.dayEarned = 0;
  G.quota = 90 + G.day * 55;
  G.bobber = null; G.hooked = null; G.interested = null;
  G.fish = [];
  spawnFish(15);
  G.state = 'aim';
}

function rodTip() {
  const bend = G.state === 'reel' && G.hooked ? G.hooked.tension / 100 : 0;
  const charge = G.state === 'charge' ? G.power / 100 : 0;
  return {
    x: G.anglerX + 118 - bend * 26 - charge * 18,
    y: SURFACE - 128 + bend * 34 + charge * 22,
  };
}

// ------------------------------------------------------------------- input
function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
}
canvas.addEventListener('mousemove', (e) => { const p = canvasPos(e); G.mouse.x = p.x; G.mouse.y = p.y; });
canvas.addEventListener('mousedown', (e) => {
  ensureAudio();
  const p = canvasPos(e); G.mouse.x = p.x; G.mouse.y = p.y; G.mouse.down = true;
  press();
});
window.addEventListener('mouseup', () => { if (G.mouse.down) { G.mouse.down = false; release(); } });
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  ensureAudio();
  const k = e.key.toLowerCase();
  G.keys[k] = true;
  if (k === ' ') { e.preventDefault(); press(); }
  if (k === 'm') say(toggleMute() ? 'Sound off' : 'Sound on', 1.2);
  if (k === 'p' && G.state !== 'title') G.paused = !G.paused;
  if (k === 'enter') confirm();
  if (G.state === 'shop' && ['1', '2', '3', '4'].includes(k)) buyUpgrade(Number(k) - 1);
  if (k === 'escape' && (G.state === 'wait' || G.state === 'bite')) reelInEmpty();
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  G.keys[k] = false;
  if (k === ' ') release();
});
const holding = () => G.mouse.down || G.keys[' '];

function press() {
  if (G.paused) { G.paused = false; return; }
  switch (G.state) {
    case 'title': resetDay(); say('Hold to charge your cast — release to throw!', 3.4); break;
    case 'aim': G.state = 'charge'; G.power = 0; G.powerDir = 1; break;
    case 'bite': strike(); break;
    case 'caught': afterCatch(); break;
    case 'shop': shopClick(); break;
    default: break;
  }
}
function release() {
  if (G.state === 'charge') castLine();
}
function confirm() {
  if (G.state === 'title') press();
  else if (G.state === 'caught') afterCatch();
  else if (G.state === 'shop') nextDay();
}

// ------------------------------------------------------------------ actions
function castLine() {
  const tip = rodTip();
  const reach = 300 + (G.power / 100) * (640 + G.levels.rod * 60);
  const targetX = clamp(G.anglerX + reach, 400, 1210);
  const flight = 0.85;
  G.bobber = {
    x: tip.x, y: tip.y,
    vx: (targetX - tip.x) / flight,
    vy: (SURFACE - tip.y) / flight - 0.5 * 620 * flight,
    landed: false, depth01: clamp((targetX - 400) / 810, 0, 1),
  };
  G.state = 'flight';
  sfx.cast();
}

function splash(x, y, n, color = 'rgba(220,240,255,') {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x, y, vx: rand(-70, 70), vy: rand(-190, -40),
      life: rand(0.35, 0.8), t: 0, r: rand(1.4, 3.4), color,
    });
  }
  G.ripples.push({ x, y: SURFACE + 3, r: 6, t: 0 });
}

function landBobber() {
  const b = G.bobber;
  b.landed = true; b.y = SURFACE + 2;
  G.state = 'wait';
  G.waitT = 0; G.nibbleT = rand(1.6, 3.2) / (1 + G.levels.bait * 0.35);
  G.interested = null;
  splash(b.x, SURFACE, 16);
  sfx.splash(false);
  // The cast startles whatever was lurking right under it.
  for (const f of G.fish) {
    if (Math.abs(f.x - b.x) < 90 && f.depth01 < 0.35) { f.state = 'flee'; f.fleeT = 0.8; f.dir = f.x < b.x ? -1 : 1; }
  }
}

function strike() {
  const f = G.interested;
  if (!f) return;
  f.state = 'hooked';
  G.hooked = {
    fish: f, progress: 0.12, tension: 34,
    surgeT: rand(1.4, 2.6), surging: 0, clickT: 0, strainT: 0,
  };
  G.state = 'reel';
  splash(f.x, SURFACE, 22);
  sfx.hook(); sfx.splash(true);
  say(`Hooked a ${f.sp.name}! Hold to reel — ease off when it surges!`, 3);
}

function loseFish(reason) {
  const f = G.hooked.fish;
  f.state = 'flee'; f.fleeT = 1.6; f.dir = 1;
  G.hooked = null; G.bobber = null; G.interested = null;
  if (reason === 'snap') { sfx.snap(); say('The line snapped! That one was too strong.', 2.8); }
  else { sfx.escape(); say('It shook the hook and vanished into the dark.', 2.8); }
  G.state = G.timeLeft > 0 ? 'aim' : 'shop';
  if (G.state === 'shop') endDay();
}

function landCatch() {
  const f = G.hooked.fish;
  const sizeFrac = (f.len - f.sp.len[0]) / Math.max(1, f.sp.len[1] - f.sp.len[0]);
  const kg = lerp(f.sp.kg[0], f.sp.kg[1], clamp(sizeFrac, 0, 1)) * rand(0.92, 1.12);
  const value = Math.round(f.sp.value * (0.55 + sizeFrac * 0.9));
  const entry = { name: f.sp.name, sp: f.sp, kg, value, rarity: f.sp.rarity, day: G.day, len: f.len };
  G.log.unshift(entry);
  G.coins += value; G.dayEarned += value;
  if (!G.best || value > G.best.value) G.best = entry;
  G.lastCatch = entry;
  G.fish = G.fish.filter((x) => x !== f);
  spawnFish(1);
  G.hooked = null; G.bobber = null; G.interested = null;
  G.state = 'caught';
  splash(G.anglerX + 90, SURFACE, 30);
  sfx.splash(true); sfx.catchJingle(f.sp.rarity); sfx.coin();
}

function afterCatch() {
  if (G.timeLeft <= 0) { endDay(); return; }
  G.state = 'aim';
}

function reelInEmpty() {
  G.bobber = null; G.interested = null;
  if (G.state === 'bite' && G.interested) { /* handled below */ }
  G.state = 'aim';
  say('Reeled in. Cast again where the big shadows drift.', 2.2);
}

function endDay() {
  G.state = 'shop';
  G.bobber = null; G.hooked = null;
  sfx.dayEnd();
}

function nextDay() {
  G.day += 1;
  resetDay();
  say(`Day ${G.day} — the lake is glassy and the fish are hungry.`, 3);
}

function buyUpgrade(i) {
  const up = UPGRADES[i];
  const lvl = G.levels[up.id];
  if (lvl >= 3) { sfx.denied(); say(`${up.name} is already the finest on the lake.`, 2); return; }
  const cost = up.costs[lvl];
  if (G.coins < cost) { sfx.denied(); say(`Not enough coins — ${up.name} costs ${cost}.`, 2.2); return; }
  G.coins -= cost;
  G.levels[up.id] += 1;
  sfx.buy();
  say(`${up.name} upgraded to level ${G.levels[up.id]}!`, 2.4);
}

function shopCards() {
  return UPGRADES.map((up, i) => ({ up, x: 70 + i * 295, y: 310, w: 270, h: 196 }));
}
function shopClick() {
  for (const [i, c] of shopCards().entries()) {
    if (G.mouse.x >= c.x && G.mouse.x <= c.x + c.w && G.mouse.y >= c.y && G.mouse.y <= c.y + c.h) {
      buyUpgrade(i); return;
    }
  }
  if (G.mouse.x >= 490 && G.mouse.x <= 790 && G.mouse.y >= 548 && G.mouse.y <= 612) nextDay();
}

// ------------------------------------------------------------------- update
function update(dt) {
  G.time += dt;
  G.frame += 1;
  if (G.messageT > 0) G.messageT -= dt;

  // Ambient life.
  if (rng() < dt * 6) G.bubbles.push({ x: rand(360, 1240), y: BOTTOM - rand(0, 60), r: rand(1, 3), v: rand(14, 34) });
  G.bubbles = G.bubbles.filter((b) => (b.y -= b.v * dt) > SURFACE + 8);
  while (G.fireflies.length < 26) G.fireflies.push({ x: rand(30, 1250), y: rand(120, 290), p: rand(0, 9), s: rand(4, 12) });
  for (const f of G.fireflies) { f.x += Math.sin(G.time * 0.4 + f.p) * f.s * dt; f.y += Math.cos(G.time * 0.3 + f.p * 2) * f.s * 0.5 * dt; }
  for (const p of G.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; }
  G.particles = G.particles.filter((p) => p.t < p.life);
  for (const r of G.ripples) { r.t += dt; r.r += 46 * dt; }
  G.ripples = G.ripples.filter((r) => r.t < 1.6);
  if (rng() < dt * 0.7) G.ripples.push({ x: rand(380, 1230), y: SURFACE + rand(2, 14), r: 4, t: 0 });

  if (G.paused || SHOT) { updateFish(dt, true); return; }

  const fishing = ['aim', 'charge', 'flight', 'wait', 'bite', 'reel'].includes(G.state);
  if (fishing && G.timeLeft > 0) {
    G.timeLeft -= dt;
    if (G.timeLeft <= 0) {
      G.timeLeft = 0;
      if (G.state === 'aim' || G.state === 'charge') { endDay(); }
      else say('Last cast of the day — make it count!', 3);
    }
  }

  // Walk the dock.
  if (G.state === 'aim' || G.state === 'charge') {
    if (G.keys['a'] || G.keys['arrowleft']) G.anglerX = clamp(G.anglerX - 130 * dt, 150, 300);
    if (G.keys['d'] || G.keys['arrowright']) G.anglerX = clamp(G.anglerX + 130 * dt, 150, 300);
  }

  if (G.state === 'charge') {
    G.power += G.powerDir * dt * 105;
    if (G.power >= 100) { G.power = 100; G.powerDir = -1; }
    if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
    if (!holding()) castLine();
  }

  if (G.state === 'flight' && G.bobber) {
    const b = G.bobber;
    b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 620 * dt;
    if (b.y >= SURFACE && b.vy > 0) landBobber();
  }

  if (G.state === 'wait' && G.bobber) updateWaiting(dt);
  if (G.state === 'bite') {
    G.biteT -= dt;
    if (G.interested) {
      G.interested.x = G.bobber.x + Math.sin(G.time * 26) * 5;
      G.interested.y = SURFACE + 34 + Math.cos(G.time * 22) * 4;
    }
    if (G.biteT <= 0) {
      if (G.interested) { G.interested.state = 'flee'; G.interested.fleeT = 1.2; }
      G.interested = null; G.bobber = null;
      sfx.escape();
      say('Too slow — it spat the bait and was gone.', 2.6);
      G.state = G.timeLeft > 0 ? 'aim' : 'shop';
      if (G.state === 'shop') endDay();
    }
  }
  if (G.state === 'reel' && G.hooked) updateReel(dt);

  updateFish(dt, false);
}

function updateWaiting(dt) {
  const b = G.bobber;
  G.waitT += dt;
  b.y = SURFACE + 2 + Math.sin(G.time * 2.2) * 2.4;
  const lureR = 300 + G.levels.lantern * 90;
  if (!G.interested) {
    let best = null, bestScore = 1e9;
    for (const f of G.fish) {
      if (f.state !== 'swim') continue;
      const d = Math.hypot(f.x - b.x, (f.y - (SURFACE + 40)) * 0.7);
      const score = d + f.sp.shy * 260 - f.sp.rarity * 18;
      if (d < lureR && score < bestScore) { bestScore = score; best = f; }
    }
    if (best) { G.interested = best; best.state = 'approach'; }
  }
  const f = G.interested;
  if (f) {
    const tx = b.x - f.dir * 10, ty = SURFACE + 42;
    const dx = tx - f.x, dy = ty - f.y;
    const d = Math.hypot(dx, dy);
    const sp = 66 + G.levels.bait * 14;
    if (d > 14) {
      f.x += (dx / d) * sp * dt;
      f.y += (dy / d) * sp * dt;
      f.dir = dx >= 0 ? 1 : -1;
    } else {
      G.nibbleT -= dt;
      if (G.nibbleT < 0.55 && rng() < dt * 5) { // teasing nibbles
        G.ripples.push({ x: b.x, y: SURFACE + 3, r: 5, t: 0 });
        sfx.nibble();
      }
      if (G.nibbleT <= 0) {
        G.state = 'bite';
        G.biteT = 0.95;
        splash(b.x, SURFACE, 12);
        sfx.bite();
      }
    }
  }
  if (G.waitT > 26) { // nothing is coming; suggest a recast
    say('No bites here. Press Esc to reel in and try deeper water.', 2.6);
    G.waitT = 12;
  }
}

function updateReel(dt) {
  const hk = G.hooked;
  const f = hk.fish;
  const fight = f.sp.fight * (0.75 + f.len / 160);
  hk.surgeT -= dt;
  if (hk.surgeT <= 0 && hk.surging <= 0) {
    hk.surging = rand(0.7, 1.3);
    hk.surgeT = rand(1.5, 2.8) / fight;
    splash(f.x, SURFACE, 10);
  }
  if (hk.surging > 0) hk.surging -= dt;
  const surge = hk.surging > 0 ? 1 : 0;

  if (holding()) {
    hk.tension += dt * (26 + fight * 22 + surge * 46) / (1 + G.levels.line * 0.3);
    hk.progress += dt * (0.16 + G.levels.rod * 0.035) * (surge ? 0.35 : 1) / (0.7 + fight * 0.45);
    hk.clickT -= dt;
    if (hk.clickT <= 0) { sfx.reelClick(); hk.clickT = 0.09; }
  } else {
    hk.tension -= dt * 44;
    hk.progress -= dt * 0.028 * fight;
  }
  hk.tension = clamp(hk.tension, 0, 118);
  hk.progress = clamp(hk.progress, 0.02, 1);

  if (hk.tension > 82) {
    hk.strainT -= dt;
    if (hk.strainT <= 0) { sfx.strain(); hk.strainT = 0.4; }
  }
  // The fish is dragged toward the dock as progress grows, thrashing.
  const targetX = lerp(980, G.anglerX + 150, hk.progress);
  f.x = lerp(f.x, targetX + Math.sin(G.time * (surge ? 15 : 6)) * (surge ? 34 : 14), dt * 3.2);
  f.y = lerp(f.y, SURFACE + 46 + Math.cos(G.time * 7) * 12, dt * 3);
  f.dir = -1;
  if (rng() < dt * (surge ? 22 : 7)) splash(f.x + rand(-24, 24), SURFACE, 3);

  if (hk.tension >= 118) loseFish('snap');
  else if (hk.progress >= 1) landCatch();
  else if (hk.progress <= 0.021 && !holding()) loseFish('escape');
}

function updateFish(dt, ambientOnly) {
  for (const f of G.fish) {
    f.phase += dt * (4 + f.speed * 0.08);
    if (f.state === 'hooked' || f.state === 'approach') continue;
    if (f.state === 'flee') {
      f.x += f.dir * 190 * dt;
      f.y = lerp(f.y, f.homeY, dt * 1.6);
      f.fleeT -= dt;
      if (f.fleeT <= 0) f.state = 'swim';
    } else {
      f.x += f.dir * f.speed * dt;
      f.y = f.homeY + Math.sin(G.time * 0.7 + f.phase) * 9;
      if (f.x > 1235) f.dir = -1;
      if (f.x < 355) f.dir = 1;
      if (rng() < dt * 0.05) f.dir *= -1;
    }
    f.x = clamp(f.x, 330, 1255);
  }
  if (ambientOnly) return;
}

// -------------------------------------------------------------------- draw
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(x, y, w, h, fill = 'rgba(10,18,38,0.82)') {
  roundRect(x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,190,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
function text(str, x, y, size, color = '#eaf2ff', align = 'left', weight = '600', font = '"Segoe UI", system-ui, sans-serif') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, SURFACE);
  g.addColorStop(0, '#101c42');
  g.addColorStop(0.45, '#2c3a6e');
  g.addColorStop(0.78, '#8a5a7a');
  g.addColorStop(1, '#e8906a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, SURFACE + 2);

  // Stars fading toward the horizon.
  for (let i = 0; i < 90; i++) {
    const sx = (i * 137.5) % W, sy = (i * 61.3) % 190;
    ctx.globalAlpha = clamp(0.85 - sy / 220, 0.08, 0.85) * (0.6 + 0.4 * Math.sin(G.time * 1.7 + i));
    ctx.fillStyle = '#dfeaff';
    ctx.fillRect(sx, sy, i % 7 === 0 ? 2.4 : 1.4, i % 7 === 0 ? 2.4 : 1.4);
  }
  ctx.globalAlpha = 1;

  // Moon with a soft halo.
  const mx = 1095, my = 82;
  const halo = ctx.createRadialGradient(mx, my, 8, mx, my, 110);
  halo.addColorStop(0, 'rgba(240,244,255,0.5)');
  halo.addColorStop(1, 'rgba(240,244,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(mx, my, 110, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4f1e2';
  ctx.beginPath(); ctx.arc(mx, my, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(190,195,205,0.55)';
  for (const [cx, cy, cr] of [[-9, -6, 6], [8, 9, 4.5], [12, -11, 3.4]]) {
    ctx.beginPath(); ctx.arc(mx + cx, my + cy, cr, 0, Math.PI * 2); ctx.fill();
  }

  // Far hills and a pine treeline.
  ctx.fillStyle = '#2a3560';
  ctx.beginPath();
  ctx.moveTo(0, SURFACE);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 238 - Math.sin(x * 0.004 + 1.2) * 34 - Math.sin(x * 0.013) * 9);
  ctx.lineTo(W, SURFACE);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1b2748';
  ctx.beginPath();
  ctx.moveTo(0, SURFACE);
  for (let x = 0; x <= W; x += 26) {
    const base = 272 - Math.sin(x * 0.005 + 4) * 16;
    ctx.lineTo(x, base);
    ctx.lineTo(x + 7, base - 26 - ((x * 7) % 17));
    ctx.lineTo(x + 14, base);
  }
  ctx.lineTo(W, SURFACE);
  ctx.closePath(); ctx.fill();

  // Mist drifting over the water.
  for (let i = 0; i < 4; i++) {
    const my2 = SURFACE - 16 - i * 13;
    const off = Math.sin(G.time * 0.07 + i * 1.7) * 60;
    const mg = ctx.createLinearGradient(0, my2 - 12, 0, my2 + 12);
    mg.addColorStop(0, 'rgba(230,235,250,0)');
    mg.addColorStop(0.5, `rgba(230,235,250,${0.13 - i * 0.02})`);
    mg.addColorStop(1, 'rgba(230,235,250,0)');
    ctx.fillStyle = mg;
    ctx.fillRect(-80 + off, my2 - 12, W + 160, 24);
  }
}

function drawWater() {
  const g = ctx.createLinearGradient(0, SURFACE, 0, H);
  g.addColorStop(0, '#2e6b7a');
  g.addColorStop(0.18, '#1d5266');
  g.addColorStop(0.55, '#123a52');
  g.addColorStop(1, '#0a2438');
  ctx.fillStyle = g;
  ctx.fillRect(0, SURFACE, W, H - SURFACE);

  // Sunset glitter path and moon glitter.
  for (let i = 0; i < 70; i++) {
    const yy = SURFACE + 6 + (i * 37.7) % 150;
    const spread = 26 + (yy - SURFACE) * 0.55;
    const xx = 640 + Math.sin(i * 12.9 + G.time * 1.3) * spread;
    ctx.globalAlpha = 0.16 + 0.14 * Math.sin(G.time * 2.4 + i * 2.1);
    ctx.fillStyle = '#ffb37a';
    ctx.fillRect(xx, yy, 14 + (i % 5) * 6, 2);
  }
  for (let i = 0; i < 40; i++) {
    const yy = SURFACE + 5 + (i * 53.3) % 120;
    const xx = 1095 + Math.sin(i * 9.1 + G.time * 1.1) * (18 + (yy - SURFACE) * 0.4);
    ctx.globalAlpha = 0.12 + 0.1 * Math.sin(G.time * 2 + i);
    ctx.fillStyle = '#dfeaff';
    ctx.fillRect(xx, yy, 10 + (i % 4) * 5, 1.8);
  }
  ctx.globalAlpha = 1;

  // Light shafts slanting into the depths.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const x0 = 480 + i * 165 + Math.sin(G.time * 0.16 + i) * 18;
    const lg = ctx.createLinearGradient(x0, SURFACE, x0 + 90, BOTTOM);
    lg.addColorStop(0, 'rgba(255,190,130,0.13)');
    lg.addColorStop(1, 'rgba(255,190,130,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(x0, SURFACE);
    ctx.lineTo(x0 + 52, SURFACE);
    ctx.lineTo(x0 + 150, BOTTOM);
    ctx.lineTo(x0 + 60, BOTTOM);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // Sandy bottom, rocks and swaying weed beds.
  ctx.fillStyle = '#14384a';
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, BOTTOM - Math.sin(x * 0.006 + 2) * 12);
  ctx.lineTo(W, H);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1d4257';
  for (const [rx, rw] of [[420, 90], [700, 130], [1010, 105], [1180, 70]]) {
    ctx.beginPath();
    ctx.ellipse(rx, BOTTOM - 4, rw / 2, 17, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 34; i++) {
    const wx = 350 + ((i * 83.7) % 900);
    const wh = 52 + ((i * 29) % 66);
    const sway = Math.sin(G.time * 0.9 + i * 1.3) * 11;
    ctx.strokeStyle = i % 3 ? 'rgba(64,160,120,0.75)' : 'rgba(46,130,105,0.8)';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(wx, BOTTOM + 6);
    ctx.quadraticCurveTo(wx + sway * 0.4, BOTTOM - wh * 0.55, wx + sway, BOTTOM - wh);
    ctx.stroke();
  }
  // Bubbles.
  ctx.strokeStyle = 'rgba(210,240,255,0.55)';
  ctx.lineWidth = 1.2;
  for (const b of G.bubbles) {
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawDockAndAngler() {
  // Dock planks and posts.
  ctx.fillStyle = '#4a3524';
  ctx.fillRect(0, SURFACE - 14, 348, 13);
  ctx.fillStyle = '#5d4430';
  for (let x = 4; x < 348; x += 44) ctx.fillRect(x, SURFACE - 14, 38, 5);
  ctx.fillStyle = '#38271a';
  for (const px of [36, 168, 316]) ctx.fillRect(px, SURFACE - 6, 15, 120);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, SURFACE + 8, 348, 26);

  // Lantern post with a warm glow that grows with the lantern upgrade.
  const lx = 322, ly = SURFACE - 96;
  ctx.fillStyle = '#38271a';
  ctx.fillRect(lx - 3, ly, 7, 84);
  ctx.fillRect(lx - 3, ly, 26, 6);
  const glowR = 90 + G.levels.lantern * 46;
  const glow = ctx.createRadialGradient(lx + 20, ly + 20, 4, lx + 20, ly + 20, glowR);
  glow.addColorStop(0, 'rgba(255,196,110,0.55)');
  glow.addColorStop(1, 'rgba(255,196,110,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lx + 20, ly + 20, glowR, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2c1e12';
  roundRect(lx + 11, ly + 8, 19, 25, 4); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  roundRect(lx + 14.5, ly + 12, 12, 17, 3); ctx.fill();
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.arc(lx + 20.5, ly + 20 + Math.sin(G.time * 9) * 0.8, 3.4, 0, Math.PI * 2); ctx.fill();

  // The angler: a quiet silhouette with a wide hat and a scarf.
  const ax = G.anglerX, ay = SURFACE - 14;
  const bob = Math.sin(G.time * 1.6) * 1.4;
  ctx.fillStyle = '#141c30';
  ctx.beginPath(); // legs
  ctx.moveTo(ax - 13, ay); ctx.lineTo(ax - 8, ay - 46); ctx.lineTo(ax + 2, ay - 46); ctx.lineTo(ax + 6, ay);
  ctx.moveTo(ax + 8, ay); ctx.lineTo(ax + 10, ay - 46); ctx.lineTo(ax + 20, ay - 46); ctx.lineTo(ax + 24, ay);
  ctx.fill();
  ctx.beginPath(); // coat
  ctx.moveTo(ax - 17, ay - 40);
  ctx.quadraticCurveTo(ax - 20, ay - 92 + bob, ax - 2, ay - 100 + bob);
  ctx.quadraticCurveTo(ax + 20, ay - 102 + bob, ax + 24, ay - 88 + bob);
  ctx.quadraticCurveTo(ax + 27, ay - 58, ax + 22, ay - 40);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c65b4a'; // scarf
  ctx.beginPath();
  ctx.ellipse(ax + 5, ay - 98 + bob, 13, 6, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(ax - 12, ay - 96 + bob, 7, 26 + Math.sin(G.time * 2.2) * 2);
  ctx.fillStyle = '#e8b48f'; // head
  ctx.beginPath(); ctx.arc(ax + 7, ay - 112 + bob, 12.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#24304f'; // hat
  ctx.beginPath(); ctx.ellipse(ax + 7, ay - 121 + bob, 24, 5.5, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(ax + 6, ay - 127 + bob, 13, 9, 0, Math.PI, Math.PI * 2); ctx.fill();

  // Arms reaching to the rod grip, and the rod itself bending under load.
  const tip = rodTip();
  const grip = { x: ax + 30, y: ay - 78 + bob };
  ctx.strokeStyle = '#141c30';
  ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax + 14, ay - 88 + bob); ctx.lineTo(grip.x, grip.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax + 10, ay - 80 + bob); ctx.lineTo(grip.x - 8, grip.y + 9); ctx.stroke();
  const bend = G.state === 'reel' && G.hooked ? G.hooked.tension / 100 : (G.state === 'charge' ? G.power / 130 : 0.06);
  ctx.strokeStyle = '#6e4a2a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(grip.x - 14, grip.y + 6);
  ctx.quadraticCurveTo(
    lerp(grip.x, tip.x, 0.55), lerp(grip.y, tip.y, 0.55) - 26 + bend * 30,
    tip.x, tip.y,
  );
  ctx.stroke();
  // Reel drum.
  ctx.fillStyle = '#c9a24d';
  ctx.beginPath(); ctx.arc(grip.x + 2, grip.y + 12, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a6d2a';
  ctx.beginPath(); ctx.arc(grip.x + 2, grip.y + 12, 3, 0, Math.PI * 2); ctx.fill();
  return tip;
}

function drawLineAndBobber(tip) {
  const b = G.bobber;
  let end = null;
  if (G.state === 'reel' && G.hooked) end = { x: G.hooked.fish.x - 30, y: G.hooked.fish.y - 6 };
  else if (b) end = { x: b.x, y: b.y };
  if (!end) {
    // Idle line dangling from the tip with a tiny lure.
    ctx.strokeStyle = 'rgba(235,245,255,0.65)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo(tip.x + 6, tip.y + 44, tip.x + 2 + Math.sin(G.time * 1.8) * 3, tip.y + 74);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(tip.x + 2 + Math.sin(G.time * 1.8) * 3, tip.y + 78, 3.6, 0, Math.PI * 2); ctx.fill();
    return;
  }
  const taut = G.state === 'reel';
  const sag = taut ? 6 : Math.max(14, Math.hypot(end.x - tip.x, end.y - tip.y) * 0.14);
  ctx.strokeStyle = taut && G.hooked.tension > 82 ? 'rgba(255,120,110,0.95)' : 'rgba(235,245,255,0.8)';
  ctx.lineWidth = taut ? 1.8 : 1.3;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + end.x) / 2, (tip.y + end.y) / 2 + sag, end.x, end.y);
  ctx.stroke();

  if (b && G.state !== 'reel') {
    // Bobber: red cap, white belly, glow bait beneath.
    ctx.fillStyle = '#f4f6f8';
    ctx.beginPath(); ctx.arc(b.x, b.y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e2574c';
    ctx.beginPath(); ctx.arc(b.x, b.y, 8, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(b.x - 1.4, b.y - 17, 2.8, 10);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(b.x, b.y - 18, 3, 0, Math.PI * 2); ctx.fill();
    if (b.landed) {
      const glow = ctx.createRadialGradient(b.x, b.y + 26, 2, b.x, b.y + 26, 34 + G.levels.bait * 12);
      glow.addColorStop(0, 'rgba(255,225,140,0.5)');
      glow.addColorStop(1, 'rgba(255,225,140,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(b.x, b.y + 26, 34 + G.levels.bait * 12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(235,245,255,0.5)';
      ctx.beginPath(); ctx.moveTo(b.x, b.y + 6); ctx.lineTo(b.x, b.y + 26); ctx.stroke();
      ctx.fillStyle = '#ffe28c';
      ctx.beginPath(); ctx.arc(b.x, b.y + 29, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (G.state === 'bite' && b) {
    const pop = 1 + Math.sin(G.time * 18) * 0.12;
    ctx.save();
    ctx.translate(b.x + 26, b.y - 52);
    ctx.scale(pop, pop);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a5a1d'; ctx.lineWidth = 2.5; ctx.stroke();
    text('!', 0, 1, 30, '#5c3a10', 'center', '900');
    ctx.restore();
  }
}

function drawFishSchool() {
  const sorted = [...G.fish].sort((a, b) => a.depth01 - b.depth01);
  for (const f of sorted) {
    const alpha = clamp(1.05 - f.depth01 * 0.55, 0.42, 1);
    const wag = f.phase + (f.state === 'hooked' ? G.time * 9 : 0);
    drawFish(ctx, f.sp, f.x, f.y, f.len, f.dir, wag, alpha);
    if (f === G.interested && G.state === 'wait') {
      ctx.strokeStyle = 'rgba(255,225,140,0.35)';
      ctx.setLineDash([4, 6]);
      ctx.beginPath(); ctx.arc(f.x, f.y, f.len * 0.62, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

function drawParticles() {
  for (const r of G.ripples) {
    ctx.strokeStyle = `rgba(220,242,255,${0.5 * (1 - r.t / 1.6)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r, r.r * 0.22, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const p of G.particles) {
    ctx.fillStyle = `${p.color}${0.85 * (1 - p.t / p.life)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  for (const f of G.fireflies) {
    const a = 0.25 + 0.65 * Math.max(0, Math.sin(G.time * 1.4 + f.p * 3));
    ctx.fillStyle = `rgba(255,232,150,${a})`;
    ctx.beginPath(); ctx.arc(f.x, f.y, 2.1, 0, Math.PI * 2); ctx.fill();
  }
}

function drawHUD() {
  if (G.state === 'title') return;
  panel(18, 16, 560, 58);
  text(`☀ Day ${G.day}`, 38, 45, 23, '#ffe9bd', 'left', '800');
  // Daylight bar.
  const frac = clamp(G.timeLeft / G.dayLength, 0, 1);
  roundRect(150, 34, 210, 15, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
  roundRect(150, 34, Math.max(8, 210 * frac), 15, 7);
  ctx.fillStyle = frac > 0.3 ? '#ffb37a' : '#e2574c'; ctx.fill();
  text(`${Math.ceil(G.timeLeft)}s`, 372, 42, 17, '#dfeaff', 'left', '700');
  text(`🪙 ${G.coins}`, 440, 45, 22, '#ffd166', 'left', '800');

  panel(884, 16, 378, 58);
  text(`Today ${G.dayEarned} / ${G.quota} coins`, 904, 36, 18, '#eaf2ff', 'left', '700');
  roundRect(904, 50, 338, 11, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
  roundRect(904, 50, Math.max(6, 338 * clamp(G.dayEarned / G.quota, 0, 1)), 11, 5);
  ctx.fillStyle = G.dayEarned >= G.quota ? '#8fd18b' : '#7ab5ff'; ctx.fill();
  text(`🐟 ${G.log.length}`, 1236, 36, 18, '#dfeaff', 'right', '700');

  // Context hint bar.
  const hints = {
    aim: 'Hold mouse / Space to charge the cast · A/D walk the dock · cast far for deep-water giants',
    charge: 'Release to throw!',
    flight: '…',
    wait: 'Watch the bobber… Esc reels in early',
    bite: 'STRIKE! Click or press Space NOW!',
    reel: 'Hold to reel · release when the fish surges · keep tension out of the red',
    caught: 'Click or press Enter to keep fishing',
    shop: 'Click an upgrade (or keys 1–4) · Enter starts the next day',
  };
  if (hints[G.state]) {
    ctx.globalAlpha = 0.92;
    panel(290, H - 52, 700, 38, 'rgba(8,14,30,0.72)');
    ctx.globalAlpha = 1;
    text(hints[G.state], W / 2, H - 33, 17.5, G.state === 'bite' ? '#ffd166' : '#cfe0f5', 'center', '600');
  }
  if (G.messageT > 0 && G.message && G.state !== 'shop' && G.state !== 'caught') {
    const my = G.state === 'reel' ? 176 : 104;
    ctx.globalAlpha = clamp(G.messageT, 0, 1) * 0.85;
    panel(W / 2 - 430, my - 24, 860, 48, 'rgba(8,14,30,0.66)');
    ctx.globalAlpha = clamp(G.messageT, 0, 1);
    text(G.message, W / 2, my, 23, '#fff3cf', 'center', '800');
    ctx.globalAlpha = 1;
  }
  if (isMuted()) text('🔇 M', 1246, 96, 16, '#9fb4cc', 'right', '600');
}

function drawPowerMeter() {
  if (G.state !== 'charge') return;
  const x = G.anglerX + 60, y = SURFACE - 210, w = 230, h = 20;
  panel(x - 12, y - 34, w + 24, 66);
  text('CAST POWER', x + w / 2, y - 16, 15, '#ffe9bd', 'center', '800');
  roundRect(x, y, w, h, 9);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#8fd18b'); grad.addColorStop(0.65, '#ffd166'); grad.addColorStop(1, '#e2574c');
  roundRect(x, y, Math.max(9, w * G.power / 100), h, 9);
  ctx.fillStyle = grad; ctx.fill();
  // Landing marker preview on the water.
  const reach = 300 + (G.power / 100) * (640 + G.levels.rod * 60);
  const tx = clamp(G.anglerX + reach, 400, 1210);
  ctx.strokeStyle = 'rgba(255,225,140,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(tx, SURFACE + 5, 26, 6, 0, 0, Math.PI * 2); ctx.stroke();
  text('🎯', tx, SURFACE - 20, 20, '#fff', 'center');
}

function drawTensionMeter() {
  if (G.state !== 'reel' || !G.hooked) return;
  const hk = G.hooked;
  const x = 430, y = 92, w = 420, h = 22;
  panel(x - 16, y - 40, w + 32, 96);
  text(hk.surging > 0 ? '⚠ IT SURGES — EASE OFF!' : `Reeling in the ${hk.fish.sp.name}…`,
    x + w / 2, y - 20, 18, hk.surging > 0 ? '#ff9d8a' : '#ffe9bd', 'center', '800');
  roundRect(x, y, w, h, 10);
  ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.fill();
  // Safe and danger zones.
  ctx.fillStyle = 'rgba(143,209,139,0.5)';
  ctx.fillRect(x + w * 0.18, y, w * 0.5, h);
  ctx.fillStyle = 'rgba(226,87,76,0.55)';
  ctx.fillRect(x + w * 0.82, y, w * 0.18, h);
  const tx = x + w * clamp(hk.tension / 118, 0, 1);
  ctx.fillStyle = hk.tension > 97 ? '#ff6b5e' : '#ffd166';
  roundRect(tx - 6, y - 5, 12, h + 10, 5); ctx.fill();
  text('LINE TENSION', x, y + h + 18, 13.5, '#9fb4cc', 'left', '700');
  // Progress to the dock.
  roundRect(x + 150, y + h + 10, w - 150, 13, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.fill();
  roundRect(x + 150, y + h + 10, Math.max(7, (w - 150) * hk.progress), 13, 6);
  ctx.fillStyle = '#7ab5ff'; ctx.fill();
  text('🐟→🏮', x + w, y + h + 17, 14, '#dfeaff', 'right');
}

function drawLogPanel(x, y, w, rows, title) {
  panel(x, y, w, 46 + rows * 33);
  text(title, x + 20, y + 24, 19, '#ffe9bd', 'left', '800');
  const entries = G.log.slice(0, rows);
  if (!entries.length) text('No catches yet — the lake is waiting.', x + 20, y + 62, 16, '#9fb4cc');
  entries.forEach((e, i) => {
    const ey = y + 62 + i * 33;
    drawFish(ctx, e.sp, x + 50, ey, 46, 1, G.time * 5 + i, 1);
    text(e.name, x + 88, ey, 15.5, RARITY_COLOR[e.rarity], 'left', '700');
    text(`${e.kg.toFixed(1)} kg`, x + w - 104, ey, 15, '#cfe0f5', 'right', '600');
    text(`🪙 ${e.value}`, x + w - 18, ey, 16, '#ffd166', 'right', '800');
  });
}

function drawTitle() {
  ctx.fillStyle = 'rgba(6,10,24,0.34)';
  ctx.fillRect(0, 0, W, H);
  text('🏮', W / 2, 118, 44, '#fff', 'center');
  text('LANTERN TIDE', W / 2, 182, 84, '#fff3cf', 'center', '800', 'Georgia, "Times New Roman", serif');
  text('a dusk fishing game', W / 2, 232, 26, '#cfe0f5', 'center', '500', 'Georgia, serif');
  panel(340, 272, 600, 196);
  const lines = [
    '🎣  Hold to charge, release to cast into deep water',
    '❗  Strike the instant the bobber dives',
    '🐟  Play the line: reel hard, ease off on the surge',
    '📖  Every catch is weighed, priced and logged',
    '🛒  At dark, spend the day\'s coins on better tackle',
  ];
  lines.forEach((l, i) => text(l, 382, 306 + i * 34, 19, '#eaf2ff', 'left', '600'));
  const pulse = 0.72 + 0.28 * Math.sin(G.time * 3.2);
  ctx.globalAlpha = pulse;
  text('Click or press Enter to cast the first line', W / 2, 528, 26, '#ffd166', 'center', '800');
  ctx.globalAlpha = 1;
  text('Mouse + keyboard · M sound · P pause · works offline', W / 2, 572, 16, '#9fb4cc', 'center', '500');
}

function drawCaught() {
  const e = G.lastCatch;
  if (!e) return;
  ctx.fillStyle = 'rgba(6,10,24,0.42)';
  ctx.fillRect(0, 0, W, H);
  const cx = 545;
  panel(245, 128, 600, 330);
  text('🎉 CATCH!', cx, 168, 20, '#9fb4cc', 'center', '800');
  const bobY = 248 + Math.sin(G.time * 2.4) * 5;
  if (e.rarity >= 3) {
    const glow = ctx.createRadialGradient(cx, bobY, 10, cx, bobY, 210);
    glow.addColorStop(0, 'rgba(255,209,102,0.4)');
    glow.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, bobY, 210, 0, Math.PI * 2); ctx.fill();
  }
  drawFish(ctx, e.sp, cx, bobY, clamp(e.len * 1.7, 150, 270), 1, G.time * 7, 1);
  text(e.name, cx, 348, 40, RARITY_COLOR[e.rarity], 'center', '800', 'Georgia, serif');
  text('★'.repeat(e.rarity) + '☆'.repeat(4 - e.rarity) + `  ${RARITY_LABEL[e.rarity]}`, cx, 384, 20, '#ffd166', 'center', '700');
  text(`${e.kg.toFixed(2)} kg   ·   worth 🪙 ${e.value}`, cx, 420, 23, '#eaf2ff', 'center', '700');
  drawLogPanel(880, 128, 356, 6, '📖 Catch log');
  const pulse = 0.72 + 0.28 * Math.sin(G.time * 3.2);
  ctx.globalAlpha = pulse;
  text(G.timeLeft > 0 ? 'Click to cast again' : 'Click to close the day', cx, 512, 22, '#ffd166', 'center', '800');
  ctx.globalAlpha = 1;
}

function drawShop() {
  ctx.fillStyle = 'rgba(6,10,24,0.55)';
  ctx.fillRect(0, 0, W, H);
  const met = G.dayEarned >= G.quota;
  text('🌙 The Dock Shop', W / 2, 92, 46, '#fff3cf', 'center', '800', 'Georgia, serif');
  text(`Day ${G.day} is done — you earned 🪙 ${G.dayEarned} of the ${G.quota}-coin quota ${met ? '⭐ quota met!' : ''}`,
    W / 2, 140, 22, met ? '#8fd18b' : '#cfe0f5', 'center', '700');
  text(`Purse: 🪙 ${G.coins}   ·   Catches so far: ${G.log.length}${G.best ? `   ·   Best: ${G.best.name} (🪙 ${G.best.value})` : ''}`,
    W / 2, 174, 19, '#ffd166', 'center', '700');

  drawLogPanel(70, 190, 560, 2, '📖 Today\'s log — what the day was worth');
  panel(660, 190, 550, 86);
  text('Tomorrow\'s quota grows. Deep water and glow bait', 686, 220, 18, '#eaf2ff', 'left', '600');
  text('bring the legendary fish — if your line can hold them.', 686, 248, 18, '#eaf2ff', 'left', '600');

  G.shopHover = -1;
  shopCards().forEach((c, i) => {
    const lvl = G.levels[c.up.id];
    const maxed = lvl >= 3;
    const cost = maxed ? null : c.up.costs[lvl];
    const afford = !maxed && G.coins >= cost;
    const hover = G.mouse.x >= c.x && G.mouse.x <= c.x + c.w && G.mouse.y >= c.y && G.mouse.y <= c.y + c.h;
    if (hover) G.shopHover = i;
    panel(c.x, c.y, c.w, c.h, hover && afford ? 'rgba(28,44,80,0.94)' : 'rgba(10,18,38,0.88)');
    text(c.up.icon, c.x + c.w / 2, c.y + 44, 40, '#fff', 'center');
    text(c.up.name, c.x + c.w / 2, c.y + 86, 21, '#ffe9bd', 'center', '800');
    text(c.up.blurb, c.x + c.w / 2, c.y + 114, 14.5, '#cfe0f5', 'center', '500');
    text('●'.repeat(lvl) + '○'.repeat(3 - lvl), c.x + c.w / 2, c.y + 142, 18, '#7ab5ff', 'center', '700');
    text(maxed ? 'MAX LEVEL' : `🪙 ${cost}   [${i + 1}]`, c.x + c.w / 2, c.y + 172, 20,
      maxed ? '#8fd18b' : afford ? '#ffd166' : '#e2574c', 'center', '800');
  });

  const bx = 490, by = 548, bw = 300, bh = 64;
  const hoverBtn = G.mouse.x >= bx && G.mouse.x <= bx + bw && G.mouse.y >= by && G.mouse.y <= by + bh;
  roundRect(bx, by, bw, bh, 16);
  ctx.fillStyle = hoverBtn ? '#e8a34d' : '#c97e35';
  ctx.fill();
  ctx.strokeStyle = '#ffe9bd'; ctx.lineWidth = 2; ctx.stroke();
  text(`▶ Start day ${G.day + 1}`, W / 2, by + bh / 2 + 1, 25, '#2c1a08', 'center', '900');
}

function draw() {
  drawSky();
  drawWater();
  drawFishSchool();
  const tip = drawDockAndAngler();
  drawLineAndBobber(tip);
  drawParticles();
  drawHUD();
  drawPowerMeter();
  drawTensionMeter();
  if (G.state === 'title') drawTitle();
  if (G.state === 'caught') drawCaught();
  if (G.state === 'shop') drawShop();
  if (G.paused) {
    ctx.fillStyle = 'rgba(6,10,24,0.55)';
    ctx.fillRect(0, 0, W, H);
    text('⏸ Paused', W / 2, H / 2 - 16, 48, '#fff3cf', 'center', '800', 'Georgia, serif');
    text('Press P or click to resume', W / 2, H / 2 + 34, 20, '#cfe0f5', 'center', '600');
  }
}

// ------------------------------------------------------------- shot staging
function stageShot(kind) {
  G.day = 2; G.coins = 186; G.dayEarned = 142; G.quota = 200; G.timeLeft = 96;
  G.levels = { rod: 1, line: 1, bait: 1, lantern: 1 };
  G.fish = [];
  spawnFish(15);
  const seedLog = [
    ['Ember Koi', 2.41, 96], ['Lantern Trout', 1.62, 44], ['Copper Bream', 1.85, 27],
    ['Reed Perch', 0.72, 13], ['Amber Dace', 0.51, 16], ['Silver Minnow', 0.28, 7],
  ];
  G.log = seedLog.map(([name, kg, value]) => {
    const sp = SPECIES.find((s) => s.name === name);
    return { name, sp, kg, value, rarity: sp.rarity, day: 2, len: (sp.len[0] + sp.len[1]) / 2 };
  });
  G.best = G.log[0];
  if (kind === 'start') {
    G.state = 'title';
  } else if (kind === 'play') {
    G.state = 'reel';
    const sp = SPECIES.find((s) => s.id === 'moonfin');
    const f = { sp, depth01: 0.3, x: 640, y: SURFACE + 52, dir: -1, speed: 20, len: 96, phase: 1.2, homeY: SURFACE + 52, state: 'hooked', fleeT: 0 };
    G.fish.push(f);
    G.hooked = { fish: f, progress: 0.52, tension: 63, surgeT: 2, surging: 0, clickT: 0, strainT: 0 };
    splash(640, SURFACE, 26);
    say('Hooked a Moonfin! Hold to reel — ease off when it surges!', 9);
  } else if (kind === 'catch') {
    G.state = 'caught';
    G.lastCatch = G.log[0];
  } else if (kind === 'shop') {
    G.state = 'shop';
    G.dayEarned = 203;
  } else {
    G.state = 'aim';
    G.bobber = { x: 830, y: SURFACE + 2, vx: 0, vy: 0, landed: true, depth01: 0.53 };
    G.state = 'wait';
    const f = G.fish[0];
    f.state = 'approach'; f.x = 760; f.y = SURFACE + 60; f.dir = 1;
    G.interested = f;
  }
}

if (SHOT) stageShot(SHOT);
else spawnFish(15);

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  if (SHOT && G.frame > 24) window.__shotReady = true;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
