// world.js — the Dawn Circuit world: a painted top-down terrain texture plus
// the 3D feature lists (rings, houses, hangars, mountains, clouds) that the
// renderer projects into the cockpit view. Everything is generated from a
// seeded random source so the world is identical on every load.

export const WORLD_SIZE = 16384;          // metres, square
export const TEXTURE_SIZE = 2048;          // pixels, square
export const METRES_PER_PIXEL = WORLD_SIZE / TEXTURE_SIZE;

export const RUNWAY = {
  halfWidth: 24,
  zMin: -920,
  zMax: 920,
  thresholdZ: 900,                        // landing threshold when flying north
};

// mulberry32: small deterministic PRNG so the painted world never changes.
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function worldToTexture(x, z) {
  return [(x + WORLD_SIZE / 2) / METRES_PER_PIXEL,
          (z + WORLD_SIZE / 2) / METRES_PER_PIXEL];
}

// The eight gates of the Dawn Circuit, flown in order after take-off.
// Each gate has a facing direction (the heading you cross it on).
export const RINGS = [
  { x: 0,     y: 130, z: -2300, face: 0 },
  { x: -1000, y: 185, z: -3500, face: 305 },
  { x: -2300, y: 215, z: -3100, face: 245 },
  { x: -2900, y: 175, z: -1600, face: 185 },
  { x: -2400, y: 150, z: 100,   face: 140 },
  { x: -1100, y: 195, z: 1100,  face: 95 },
  { x: 500,   y: 165, z: 1300,  face: 55 },
  { x: 300,   y: 115, z: 2400,  face: 350 },
];
export const RING_RADIUS = 27;

function coastX(z) {
  return 2850 + 620 * Math.sin(z / 1700) + 280 * Math.sin(z / 733 + 1.7);
}

function riverX(z) {
  return -1500 + 1250 * Math.sin(z / 2400 + 0.8) + 480 * Math.sin(z / 977 + 2.1);
}

// Paints the terrain onto an offscreen canvas and returns it together with
// the 3D feature lists that sit on top of the flat ground.
export function buildWorld() {
  const rand = seededRandom(20261126);
  const cv = document.createElement('canvas');
  cv.width = TEXTURE_SIZE; cv.height = TEXTURE_SIZE;
  const g = cv.getContext('2d');
  const S = 1 / METRES_PER_PIXEL; // metres -> pixels scale
  const px = (x) => (x + WORLD_SIZE / 2) * S;
  const pz = (z) => (z + WORLD_SIZE / 2) * S;

  // --- base grassland: broad tonal blocks with speckle -------------------
  g.fillStyle = '#66813d';
  g.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
  const baseTones = ['#5d7a38', '#6d8a42', '#718c46', '#617c39', '#77924a'];
  for (let i = 0; i < 260; i++) {
    g.fillStyle = baseTones[(rand() * baseTones.length) | 0];
    g.globalAlpha = 0.25 + rand() * 0.3;
    const w = 60 + rand() * 260;
    g.fillRect(rand() * TEXTURE_SIZE, rand() * TEXTURE_SIZE, w, w * (0.5 + rand()));
  }
  g.globalAlpha = 1;

  // --- patchwork fields in the farmland belt ------------------------------
  const fieldPalette = ['#b3a05c', '#7d9a47', '#59743a', '#8f6f43', '#a9b465',
                        '#c2b06a', '#6d8a42', '#98783e', '#7c9a52'];
  const cell = 800;
  for (let fx = -6600; fx < 2600; fx += cell) {
    for (let fz = -6600; fz < 6600; fz += cell) {
      if (fx > coastX(fz) - 500) continue;
      const jx = fx + (rand() - 0.5) * 60, jz = fz + (rand() - 0.5) * 60;
      g.fillStyle = fieldPalette[(rand() * fieldPalette.length) | 0];
      g.fillRect(px(jx), pz(jz), cell * S - 3, cell * S - 3);
      if (rand() < 0.4) { // plough lines on some fields
        g.strokeStyle = 'rgba(60,45,25,0.18)';
        g.lineWidth = 1;
        for (let lx = 8; lx < cell * S - 6; lx += 7) {
          g.beginPath();
          g.moveTo(px(jx) + lx, pz(jz) + 3);
          g.lineTo(px(jx) + lx, pz(jz) + cell * S - 6);
          g.stroke();
        }
      }
    }
  }

  // --- the sea: east coast with a sandy shore ------------------------------
  g.beginPath();
  g.moveTo(px(coastX(-WORLD_SIZE / 2)), 0);
  for (let z = -WORLD_SIZE / 2; z <= WORLD_SIZE / 2; z += 200) g.lineTo(px(coastX(z)), pz(z));
  g.lineTo(TEXTURE_SIZE, TEXTURE_SIZE);
  g.lineTo(TEXTURE_SIZE, 0);
  g.closePath();
  const seaGrad = g.createLinearGradient(px(2600), 0, TEXTURE_SIZE, 0);
  seaGrad.addColorStop(0, '#7fa8b8');
  seaGrad.addColorStop(0.12, '#4d7ea3');
  seaGrad.addColorStop(1, '#2c5a85');
  g.fillStyle = seaGrad;
  g.fill();
  g.strokeStyle = '#d9c48f';
  g.lineWidth = 26 * S;
  g.beginPath();
  for (let z = -WORLD_SIZE / 2; z <= WORLD_SIZE / 2; z += 200) {
    const X = px(coastX(z)), Y = pz(z);
    if (z === -WORLD_SIZE / 2) g.moveTo(X, Y); else g.lineTo(X, Y);
  }
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 3;
  for (let i = 0; i < 130; i++) { // wave flecks
    const z = (rand() - 0.5) * WORLD_SIZE;
    const x = coastX(z) + 150 + rand() * 2600;
    g.beginPath();
    g.moveTo(px(x), pz(z));
    g.lineTo(px(x) + 14 + rand() * 22, pz(z));
    g.stroke();
  }

  // --- the river: sandy banks, then water ----------------------------------
  const riverPath = [];
  for (let z = -WORLD_SIZE / 2; z <= WORLD_SIZE / 2; z += 160) riverPath.push([riverX(z), z]);
  const strokePath = (pts, widthM, style) => {
    g.strokeStyle = style;
    g.lineWidth = widthM * S;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    pts.forEach(([x, z], i) => { if (i === 0) g.moveTo(px(x), pz(z)); else g.lineTo(px(x), pz(z)); });
    g.stroke();
  };
  strokePath(riverPath, 150, '#c9b183');
  strokePath(riverPath, 96, '#48779e');
  strokePath(riverPath, 40, '#5d8cb3');

  // --- roads ----------------------------------------------------------------
  g.strokeStyle = '#98938a';
  g.lineWidth = 11 * S;
  g.beginPath(); // town to airfield, east-west
  g.moveTo(px(-3400), pz(-600)); g.lineTo(px(300), pz(-600)); g.stroke();
  g.beginPath(); // north-south road east of the strip
  g.moveTo(px(1150), pz(-6200)); g.lineTo(px(1150), pz(6200)); g.stroke();
  g.beginPath(); // coastal road
  for (let z = -7000; z <= 7000; z += 200) {
    const X = px(coastX(z) - 320), Y = pz(z);
    if (z === -7000) g.moveTo(X, Y); else g.lineTo(X, Y);
  }
  g.stroke();

  // --- the town of Port Aurora and its 3D houses ----------------------------
  const houses = [];
  const roofTones = ['#b56a4a', '#c9c2b4', '#8a4f3a', '#d9d3c3', '#a35a41', '#bf7a52'];
  const wallTones = ['#e6ddcb', '#ded3bd', '#efe8da', '#d8cbb2'];
  const townCX = -3250, townCZ = -600;
  for (let bx = -3; bx <= 3; bx++) {
    for (let bz = -2; bz <= 2; bz++) {
      const cx = townCX + bx * 210, cz = townCZ + bz * 210;
      for (let k = 0; k < 4; k++) {
        const hx = cx + (rand() - 0.5) * 130;
        const hz = cz + (rand() - 0.5) * 130;
        const w = 26 + rand() * 22, d = 22 + rand() * 18, h = 9 + rand() * 9;
        const roof = roofTones[(rand() * roofTones.length) | 0];
        houses.push({ x: hx, z: hz, w, d, h, roof, wall: wallTones[(rand() * wallTones.length) | 0] });
        g.fillStyle = roof;
        g.fillRect(px(hx - w / 2), pz(hz - d / 2), w * S, d * S);
      }
    }
  }
  // scattered farmhouses across the fields
  for (let i = 0; i < 16; i++) {
    const hx = -6000 + rand() * 7800, hz = -6000 + rand() * 12000;
    if (Math.abs(hx) < 260 && Math.abs(hz) < 1200) continue;
    const w = 24 + rand() * 16, d = 20 + rand() * 14, h = 8 + rand() * 5;
    const roof = roofTones[(rand() * roofTones.length) | 0];
    houses.push({ x: hx, z: hz, w, d, h, roof, wall: '#e8e0cc' });
    g.fillStyle = roof;
    g.fillRect(px(hx - w / 2), pz(hz - d / 2), w * S, d * S);
  }

  // --- the airfield: apron, hangars, and the runway itself -------------------
  g.fillStyle = '#6f7276'; // apron concrete
  g.fillRect(px(48), pz(-170), 150 * S, 340 * S);
  const hangars = [
    { x: 260, z: -120, w: 90, d: 60, h: 22, roof: '#7a4a38', wall: '#9aa0a4' },
    { x: 260, z: 10,   w: 90, d: 60, h: 22, roof: '#5d6a72', wall: '#a8adb0' },
    { x: 260, z: 140,  w: 90, d: 60, h: 22, roof: '#7a4a38', wall: '#9aa0a4' },
  ];
  for (const hg of hangars) {
    g.fillStyle = hg.roof;
    g.fillRect(px(hg.x - hg.w / 2), pz(hg.z - hg.d / 2), hg.w * S, hg.d * S);
  }
  g.fillStyle = '#3a3d42'; // asphalt
  g.fillRect(px(-RUNWAY.halfWidth), pz(RUNWAY.zMin), RUNWAY.halfWidth * 2 * S, (RUNWAY.zMax - RUNWAY.zMin) * S);
  g.fillStyle = '#e8e6df'; // edge stripes
  g.fillRect(px(-RUNWAY.halfWidth), pz(RUNWAY.zMin), 2.2 * S, (RUNWAY.zMax - RUNWAY.zMin) * S);
  g.fillRect(px(RUNWAY.halfWidth - 2.2), pz(RUNWAY.zMin), 2.2 * S, (RUNWAY.zMax - RUNWAY.zMin) * S);
  for (let z = RUNWAY.zMin + 60; z < RUNWAY.zMax - 40; z += 90) { // centreline dashes
    g.fillRect(px(-1.1), pz(z), 2.2 * S, 42 * S);
  }
  for (const endZ of [RUNWAY.zMin + 26, RUNWAY.zMax - 66]) { // threshold bars
    for (let b = -3; b <= 3; b++) {
      if (b === 0) continue;
      g.fillRect(px(b * 5.6 - 1.6), pz(endZ), 3.2 * S, 40 * S);
    }
  }
  // taxiway from apron to runway midpoint
  g.fillStyle = '#43464b';
  g.fillRect(px(24), pz(-14), 30 * S, 28 * S);

  // --- grain over everything so the ground never looks flat ------------------
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,240,0.045)';
    g.fillRect(rand() * TEXTURE_SIZE, rand() * TEXTURE_SIZE, 2.4, 2.4);
  }

  // --- mountains ringing the horizon and drifting clouds ----------------------
  const mountains = [];
  for (let i = 0; i < 42; i++) {
    const bearing = (i / 42) * Math.PI * 2 + (rand() - 0.5) * 0.1;
    if (bearing > 0.9 && bearing < 2.2) continue; // keep the sea horizon open
    mountains.push({
      bearing,
      distance: 13800 + rand() * 1600,
      height: 520 + rand() * 640,
      halfWidth: 900 + rand() * 1100,
      shade: 0.82 + rand() * 0.3,
    });
  }
  const clouds = [];
  for (let i = 0; i < 30; i++) {
    clouds.push({
      x: (rand() - 0.5) * 17000,
      y: 300 + rand() * 220,
      z: (rand() - 0.5) * 17000,
      r: 190 + rand() * 300,
      drift: 1.5 + rand() * 2.5,
    });
  }

  // Flatten the texture to pixels once: the ground renderer samples this.
  const img = g.getImageData(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
  const pixels = new Uint32Array(img.data.buffer.slice(0));

  return { textureCanvas: cv, pixels, houses, hangars, mountains, clouds };
}

// Ground colour lookup used by the mode-7 style ground renderer.
export function sampleGround(pixels, x, z) {
  const tx = ((x + WORLD_SIZE / 2) / METRES_PER_PIXEL) | 0;
  const ty = ((z + WORLD_SIZE / 2) / METRES_PER_PIXEL) | 0;
  if (tx < 0 || ty < 0 || tx >= TEXTURE_SIZE || ty >= TEXTURE_SIZE) return 0;
  return pixels[ty * TEXTURE_SIZE + tx];
}
