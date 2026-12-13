// Lantern Tide — the lake's twelve residents. Each species has a depth band it
// prefers, a temperament (how hard it fights and how shy it is of the bait),
// a body pattern painted procedurally, and a market value at the dock shop.

export const SPECIES = [
  { id: 'minnow',   name: 'Silver Minnow',  rarity: 1, depth: [0.08, 0.4],  len: [34, 52],   kg: [0.1, 0.4],   value: 6,   fight: 0.35, shy: 0.1,
    body: '#b9c9d6', belly: '#eef4f8', fin: '#8fa8ba', pattern: 'plain',   accent: '#5f7c92' },
  { id: 'perch',    name: 'Reed Perch',     rarity: 1, depth: [0.15, 0.55], len: [52, 78],   kg: [0.3, 0.9],   value: 11,  fight: 0.5,  shy: 0.2,
    body: '#7fa653', belly: '#e6e3b8', fin: '#c96f3b', pattern: 'stripes', accent: '#3e5c2e' },
  { id: 'dace',     name: 'Amber Dace',     rarity: 1, depth: [0.1, 0.45],  len: [46, 68],   kg: [0.2, 0.7],   value: 14,  fight: 0.55, shy: 0.3,
    body: '#d9a24a', belly: '#f7e3b0', fin: '#b97a2e', pattern: 'stripe1', accent: '#8a5a1d' },
  { id: 'bream',    name: 'Copper Bream',   rarity: 2, depth: [0.4, 0.8],   len: [66, 96],   kg: [0.8, 2.2],   value: 24,  fight: 0.65, shy: 0.35,
    body: '#b0713f', belly: '#e8c39a', fin: '#7d4c26', pattern: 'scales',  accent: '#6e421f' },
  { id: 'pikelet',  name: 'Marsh Pikelet',  rarity: 2, depth: [0.2, 0.6],   len: [84, 124],  kg: [0.9, 2.8],   value: 32,  fight: 0.95, shy: 0.4,
    body: '#5d7a4a', belly: '#d8dfae', fin: '#425c33', pattern: 'spots',   accent: '#d8dfae' },
  { id: 'trout',    name: 'Lantern Trout',  rarity: 2, depth: [0.25, 0.65], len: [70, 104],  kg: [0.7, 2.4],   value: 38,  fight: 0.9,  shy: 0.5,
    body: '#7d8fa8', belly: '#f2d8c9', fin: '#c96f3b', pattern: 'spots',   accent: '#e2574c' },
  { id: 'catfish',  name: 'Mudwhisker',     rarity: 2, depth: [0.7, 0.97],  len: [92, 140],  kg: [1.6, 4.6],   value: 44,  fight: 0.85, shy: 0.3,
    body: '#5a5f73', belly: '#b9bcc9', fin: '#3f4356', pattern: 'plain',   accent: '#2e3244', whiskers: true },
  { id: 'koi',      name: 'Ember Koi',      rarity: 3, depth: [0.3, 0.7],   len: [76, 112],  kg: [1.2, 3.4],   value: 85,  fight: 0.8,  shy: 0.65,
    body: '#f3ede0', belly: '#fffaf0', fin: '#e2574c', pattern: 'blotch',  accent: '#e2574c' },
  { id: 'moonfin',  name: 'Moonfin',        rarity: 3, depth: [0.45, 0.85], len: [68, 98],   kg: [0.9, 2.6],   value: 110, fight: 1.05, shy: 0.7,
    body: '#a8c6e8', belly: '#eef6ff', fin: '#6f9fd8', pattern: 'glow',    accent: '#dceeff' },
  { id: 'sturgeon', name: 'Old Sturgeon',   rarity: 3, depth: [0.75, 0.98], len: [130, 188], kg: [4.5, 11],    value: 150, fight: 1.25, shy: 0.55,
    body: '#6b7263', belly: '#c9cdbd', fin: '#4a5044', pattern: 'plates',  accent: '#39402f' },
  { id: 'glass',    name: 'Glass Eel',      rarity: 4, depth: [0.55, 0.9],  len: [110, 158], kg: [0.6, 1.8],   value: 210, fight: 1.15, shy: 0.85,
    body: '#bfe8dd', belly: '#f2fffb', fin: '#7fc9b5', pattern: 'glow',    accent: '#ffffff', eel: true },
  { id: 'king',     name: 'Dusk King Carp', rarity: 4, depth: [0.5, 0.9],   len: [120, 172], kg: [5, 13],      value: 320, fight: 1.5,  shy: 0.8,
    body: '#c98a2e', belly: '#f7dfae', fin: '#8a5a1d', pattern: 'scales',  accent: '#7a4d14', crown: true },
];

export const RARITY_LABEL = ['', 'Common', 'Fine', 'Rare', 'Legendary'];
export const RARITY_COLOR = ['', '#c7d3de', '#8fd18b', '#7ab5ff', '#ffd166'];

// Weighted pick: rarity falls off steeply, better bait flattens the curve,
// and casting far into deep water favours the heavy bottom-dwellers.
export function pickSpecies(rng, baitLevel, castDepth01) {
  let total = 0;
  const weights = SPECIES.map((s) => {
    let w = Math.pow(0.42 + baitLevel * 0.09, s.rarity - 1);
    const mid = (s.depth[0] + s.depth[1]) / 2;
    w *= 1.25 - Math.abs(mid - castDepth01) * 0.9;
    total += w;
    return w;
  });
  let roll = rng() * total;
  for (let i = 0; i < SPECIES.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return SPECIES[i];
  }
  return SPECIES[0];
}

function bodyPath(ctx, len, h, eel) {
  ctx.beginPath();
  if (eel) {
    ctx.moveTo(-len * 0.5, 0);
    ctx.quadraticCurveTo(-len * 0.1, -h * 0.62, len * 0.32, -h * 0.34);
    ctx.quadraticCurveTo(len * 0.5, -h * 0.12, len * 0.5, 0);
    ctx.quadraticCurveTo(len * 0.5, h * 0.14, len * 0.3, h * 0.36);
    ctx.quadraticCurveTo(-len * 0.12, h * 0.6, -len * 0.5, 0);
  } else {
    ctx.moveTo(-len * 0.5, 0);
    ctx.quadraticCurveTo(-len * 0.18, -h * 0.58, len * 0.22, -h * 0.46);
    ctx.quadraticCurveTo(len * 0.46, -h * 0.3, len * 0.5, 0);
    ctx.quadraticCurveTo(len * 0.46, h * 0.32, len * 0.2, h * 0.48);
    ctx.quadraticCurveTo(-len * 0.2, h * 0.58, -len * 0.5, 0);
  }
  ctx.closePath();
}

// Paint one fish centred on (x, y), facing `dir` (+1 right, -1 left).
// `wag` is a phase in radians driving the tail; `alpha` fades deep silhouettes.
export function drawFish(ctx, sp, x, y, len, dir, wag, alpha = 1) {
  const h = len * (sp.eel ? 0.2 : 0.34);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  ctx.globalAlpha = alpha;

  if (sp.pattern === 'glow') {
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, len * 0.85);
    g.addColorStop(0, 'rgba(190,230,255,0.5)');
    g.addColorStop(1, 'rgba(190,230,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, len * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tail fin, swinging against the body.
  const tailSwing = Math.sin(wag) * h * 0.55;
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.46, 0);
  ctx.quadraticCurveTo(-len * 0.72, -h * 0.62 + tailSwing, -len * 0.78, -h * 0.72 + tailSwing);
  ctx.quadraticCurveTo(-len * 0.66, tailSwing * 0.7, -len * 0.78, h * 0.72 + tailSwing);
  ctx.quadraticCurveTo(-len * 0.7, h * 0.5 + tailSwing, -len * 0.46, 0);
  ctx.fill();

  // Dorsal fin.
  ctx.beginPath();
  ctx.moveTo(-len * 0.16, -h * 0.42);
  ctx.quadraticCurveTo(len * 0.02, -h * 0.95, len * 0.2, -h * 0.44);
  ctx.quadraticCurveTo(len * 0.02, -h * 0.3, -len * 0.16, -h * 0.42);
  ctx.fill();

  // Body with a light belly.
  const grad = ctx.createLinearGradient(0, -h * 0.6, 0, h * 0.6);
  grad.addColorStop(0, sp.body);
  grad.addColorStop(0.62, sp.body);
  grad.addColorStop(1, sp.belly);
  bodyPath(ctx, len, h, sp.eel);
  ctx.fillStyle = grad;
  ctx.fill();

  // Pattern, clipped to the body.
  ctx.save();
  bodyPath(ctx, len, h, sp.eel);
  ctx.clip();
  ctx.fillStyle = sp.accent;
  if (sp.pattern === 'stripes') {
    ctx.globalAlpha = alpha * 0.55;
    for (let i = 0; i < 5; i++) {
      const bx = -len * 0.34 + i * len * 0.17;
      ctx.beginPath();
      ctx.ellipse(bx, 0, len * 0.045, h * 0.62, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.pattern === 'stripe1') {
    ctx.globalAlpha = alpha * 0.8;
    ctx.fillRect(-len * 0.5, -h * 0.1, len, h * 0.2);
  } else if (sp.pattern === 'spots') {
    ctx.globalAlpha = alpha * 0.75;
    const spots = [[-0.3, -0.15], [-0.12, 0.12], [0.02, -0.22], [0.16, 0.05], [-0.2, 0.28], [0.28, -0.12], [-0.4, 0.1]];
    for (const [sx, sy] of spots) {
      ctx.beginPath();
      ctx.arc(sx * len, sy * h, len * 0.035, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.pattern === 'blotch') {
    ctx.globalAlpha = alpha * 0.9;
    const blobs = [[-0.28, -0.1, 0.16], [0.05, 0.12, 0.2], [0.3, -0.18, 0.13]];
    for (const [sx, sy, sr] of blobs) {
      ctx.beginPath();
      ctx.ellipse(sx * len, sy * h, sr * len, sr * h * 1.5, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.pattern === 'scales' || sp.pattern === 'plates') {
    ctx.globalAlpha = alpha * 0.4;
    ctx.strokeStyle = sp.accent;
    ctx.lineWidth = Math.max(1, len * 0.014);
    const rows = sp.pattern === 'plates' ? 2 : 3;
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(-len * 0.36 + i * len * 0.14 + (r % 2) * len * 0.07, -h * 0.28 + r * h * 0.3, len * 0.075, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }
    }
  } else if (sp.pattern === 'glow') {
    ctx.globalAlpha = alpha * 0.85;
    ctx.fillRect(-len * 0.5, -h * 0.07, len, h * 0.14);
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(-len * 0.3 + i * len * 0.2, h * 0.22, len * 0.028, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.globalAlpha = alpha;

  // Pectoral fin, flapping gently.
  ctx.fillStyle = sp.fin;
  ctx.save();
  ctx.translate(len * 0.16, h * 0.18);
  ctx.rotate(0.7 + Math.sin(wag * 1.4) * 0.35);
  ctx.beginPath();
  ctx.ellipse(len * 0.09, 0, len * 0.11, h * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Gill curve and eye.
  ctx.strokeStyle = 'rgba(20,30,40,0.35)';
  ctx.lineWidth = Math.max(1, len * 0.016);
  ctx.beginPath();
  ctx.arc(len * 0.3, 0, h * 0.42, -1.1, 1.1);
  ctx.stroke();
  ctx.fillStyle = '#10161f';
  ctx.beginPath();
  ctx.arc(len * 0.38, -h * 0.14, Math.max(1.6, len * 0.032), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(len * 0.39, -h * 0.18, Math.max(0.7, len * 0.013), 0, Math.PI * 2);
  ctx.fill();

  if (sp.whiskers) {
    ctx.strokeStyle = sp.accent;
    ctx.lineWidth = Math.max(1, len * 0.014);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(len * 0.48, s * h * 0.08);
      ctx.quadraticCurveTo(len * 0.66, s * h * 0.3, len * 0.74, s * h * 0.55);
      ctx.stroke();
    }
  }
  if (sp.crown) {
    ctx.fillStyle = '#ffd166';
    const cx = len * 0.34, cy = -h * 0.52, cw = len * 0.16;
    ctx.beginPath();
    ctx.moveTo(cx - cw / 2, cy);
    ctx.lineTo(cx - cw / 2, cy - cw * 0.45);
    ctx.lineTo(cx - cw * 0.18, cy - cw * 0.2);
    ctx.lineTo(cx, cy - cw * 0.62);
    ctx.lineTo(cx + cw * 0.18, cy - cw * 0.2);
    ctx.lineTo(cx + cw / 2, cy - cw * 0.45);
    ctx.lineTo(cx + cw / 2, cy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
