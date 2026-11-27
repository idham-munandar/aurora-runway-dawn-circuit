// render.js — draws the world from the cockpit: dawn sky, a per-pixel
// ground pass over the painted terrain texture, then projected 3D features
// (mountains, clouds, houses, hangars, gates, runway lights). The finished
// scene is handed to main.js, which rolls it and lays the cockpit over it.

import { WORLD_SIZE, TEXTURE_SIZE, METRES_PER_PIXEL, RUNWAY, RINGS, RING_RADIUS, sampleGround } from './world.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
const GROUND_W = 640;
const GROUND_H = 400;
const FOCAL = 700;               // projection focal length at full resolution
const SUN_BEARING = 38;          // degrees: the sun sits east-north-east

const HAZE = [240, 190, 138];    // dawn haze the ground fades into

export function createRenderer(world) {
  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = GROUND_W; groundCanvas.height = GROUND_H;
  const gtx = groundCanvas.getContext('2d');
  const groundImage = gtx.createImageData(GROUND_W, GROUND_H);
  const groundPixels = new Uint32Array(groundImage.data.buffer);
  const tex = world.pixels;

  function headingVector(headingDeg) {
    const h = headingDeg * Math.PI / 180;
    return { fx: Math.sin(h), fz: -Math.cos(h), rx: Math.cos(h), rz: Math.sin(h) };
  }

  // Screen projection shared by every 3D feature. Returns null when behind.
  function project(cam, wx, wy, wz, horizonY) {
    const dx = wx - cam.x, dy = wy - cam.alt, dz = wz - cam.z;
    const v = headingVector(cam.heading);
    const fwd = dx * v.fx + dz * v.fz;
    if (fwd < 6) return null;
    const right = dx * v.rx + dz * v.rz;
    return {
      x: VIEW_W / 2 + (right / fwd) * FOCAL,
      y: horizonY - (dy / fwd) * FOCAL,
      scale: FOCAL / fwd,
      dist: fwd,
    };
  }

  function drawSky(ctx, cam, horizonY) {
    const grad = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 1));
    grad.addColorStop(0, '#274069');
    grad.addColorStop(0.45, '#5d83ac');
    grad.addColorStop(0.78, '#d99a68');
    grad.addColorStop(1, '#f7bd7d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, Math.ceil(horizonY) + 1);
    // below-horizon base (the ground pass covers most of this)
    ctx.fillStyle = '#8a7a52';
    ctx.fillRect(0, Math.ceil(horizonY), VIEW_W, VIEW_H - Math.ceil(horizonY));

    // sun disc and glow, placed by its bearing against our heading
    let rel = (SUN_BEARING - cam.heading) % 360;
    if (rel > 180) rel -= 360; if (rel < -180) rel += 360;
    const sunX = VIEW_W / 2 + (rel / 55) * (VIEW_W / 2);
    const sunY = horizonY - VIEW_H * 0.055;
    if (sunX > -260 && sunX < VIEW_W + 260) {
      const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 300);
      glow.addColorStop(0, 'rgba(255,236,190,0.95)');
      glow.addColorStop(0.25, 'rgba(255,196,120,0.55)');
      glow.addColorStop(1, 'rgba(255,180,110,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sunX - 320, sunY - 320, 640, 640);
      ctx.fillStyle = '#fff3cf';
      ctx.beginPath(); ctx.arc(sunX, sunY, 26, 0, Math.PI * 2); ctx.fill();
    }
    // a few high dawn clouds as soft bands
    ctx.fillStyle = 'rgba(255,214,178,0.20)';
    for (let i = 0; i < 5; i++) {
      const bandY = horizonY * (0.24 + i * 0.13);
      const off = ((cam.heading * 6 + i * 340) % (VIEW_W + 400)) - 200;
      ctx.beginPath();
      ctx.ellipse(VIEW_W - off, bandY, 230 - i * 22, 9 + i * 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawGround(cam, horizonY) {
    const v = headingVector(cam.heading);
    const horizonRow = Math.round(horizonY / 2); // ground canvas is half height
    const camAlt = Math.max(cam.alt, 1.6);
    const F = 350; // focal at half resolution
    for (let row = 0; row < GROUND_H; row++) {
      const p = row - horizonRow;
      const base = row * GROUND_W;
      if (p <= 0) { // above the horizon: haze colour, mostly covered by sky
        for (let i = 0; i < GROUND_W; i++) groundPixels[base + i] = 0xFF8ABEF0;
        continue;
      }
      const dist = (camAlt * F) / p;
      const halfSpan = dist * (GROUND_W / 2) / F;
      const cxw = cam.x + v.fx * dist;
      const czw = cam.z + v.fz * dist;
      const fog = Math.min(0.92, 1 - Math.exp(-dist / 5200));
      const fr = HAZE[0], fg = HAZE[1], fb = HAZE[2];
      const keep = 1 - fog;
      // walk the row in texture space
      let wx = cxw - v.rx * halfSpan;
      let wz = czw - v.rz * halfSpan;
      const stepX = (v.rx * halfSpan * 2) / GROUND_W;
      const stepZ = (v.rz * halfSpan * 2) / GROUND_W;
      for (let col = 0; col < GROUND_W; col++) {
        const c = sampleGround(tex, wx, wz);
        if (c === 0 || fog <= 0.01) {
          groundPixels[base + col] = c === 0 ? 0xFF6E7F4D : c;
        } else {
          const r = ((c & 0xFF) * keep + fr * fog) | 0;
          const gg = (((c >> 8) & 0xFF) * keep + fg * fog) | 0;
          const b = (((c >> 16) & 0xFF) * keep + fb * fog) | 0;
          groundPixels[base + col] = (255 << 24) | (b << 16) | (gg << 8) | r;
        }
        wx += stepX; wz += stepZ;
      }
    }
    gtx.putImageData(groundImage, 0, 0);
  }

  function drawMountains(ctx, cam, horizonY) {
    for (const m of world.mountains) {
      const bx = cam.x + Math.sin(m.bearing) * m.distance;
      const bz = cam.z - Math.cos(m.bearing) * m.distance;
      const base = project(cam, bx, 0, bz, horizonY);
      if (!base) continue;
      const topY = horizonY - (m.height / m.distance) * FOCAL;
      const halfPx = (m.halfWidth / m.distance) * FOCAL;
      const shade = Math.round(96 * m.shade);
      ctx.fillStyle = `rgb(${shade - 18},${shade + 2},${shade + 34})`;
      ctx.beginPath();
      ctx.moveTo(base.x - halfPx, horizonY + 4);
      ctx.lineTo(base.x, topY);
      ctx.lineTo(base.x + halfPx, horizonY + 4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(245,248,255,0.85)'; // snow cap
      const capH = (horizonY - topY) * 0.24;
      ctx.beginPath();
      ctx.moveTo(base.x - halfPx * 0.24, topY + capH);
      ctx.lineTo(base.x, topY);
      ctx.lineTo(base.x + halfPx * 0.24, topY + capH);
      ctx.closePath(); ctx.fill();
    }
  }

  function drawClouds(ctx, cam, horizonY, time) {
    const sorted = world.clouds
      .map((c) => ({ c, d: Math.hypot(c.x - cam.x, c.z - cam.z) }))
      .sort((a, b) => b.d - a.d);
    for (const { c } of sorted) {
      const driftX = c.x + Math.sin(time * 0.01 + c.z) * c.drift * 8;
      const p = project(cam, driftX, c.y, c.z, horizonY);
      if (!p || p.x < -300 || p.x > VIEW_W + 300) continue;
      const r = c.r * p.scale;
      if (r < 4) continue;
      const grad = ctx.createRadialGradient(p.x, p.y, r * 0.1, p.x, p.y, r);
      grad.addColorStop(0, 'rgba(255,240,224,0.55)');
      grad.addColorStop(0.7, 'rgba(250,220,196,0.28)');
      grad.addColorStop(1, 'rgba(250,220,196,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 1.7, r * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBox(ctx, cam, horizonY, item) {
    const corners = [
      [-1, -1], [1, -1], [1, 1], [-1, 1],
    ].map(([sx, sz]) => project(cam, item.x + sx * item.w / 2, 0, item.z + sz * item.d / 2, horizonY));
    if (corners.some((c) => !c)) return;
    const tops = [
      [-1, -1], [1, -1], [1, 1], [-1, 1],
    ].map(([sx, sz]) => project(cam, item.x + sx * item.w / 2, item.h, item.z + sz * item.d / 2, horizonY));
    if (tops.some((c) => !c)) return;
    // walls: two faces are enough at this scale; pick the two facing us
    ctx.fillStyle = item.wall;
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0]]) {
      ctx.beginPath();
      ctx.moveTo(corners[a].x, corners[a].y);
      ctx.lineTo(corners[b].x, corners[b].y);
      ctx.lineTo(tops[b].x, tops[b].y);
      ctx.lineTo(tops[a].x, tops[a].y);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = item.roof; // roof slab
    ctx.beginPath();
    ctx.moveTo(tops[0].x, tops[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(tops[i].x, tops[i].y);
    ctx.closePath(); ctx.fill();
  }

  function drawBuildings(ctx, cam, horizonY) {
    const items = [];
    for (const h of world.houses) items.push(h);
    for (const h of world.hangars) items.push(h);
    items
      .map((it) => ({ it, d: Math.hypot(it.x - cam.x, it.z - cam.z) }))
      .filter(({ d }) => d < 3200 && d > 30)
      .sort((a, b) => b.d - a.d)
      .forEach(({ it }) => drawBox(ctx, cam, horizonY, it));
  }

  function drawRunwayLights(ctx, cam, horizonY) {
    ctx.fillStyle = '#ffe9a8';
    for (let z = RUNWAY.zMin; z <= RUNWAY.zMax; z += 120) {
      for (const x of [-RUNWAY.halfWidth - 5, RUNWAY.halfWidth + 5]) {
        const p = project(cam, x, 1.2, z, horizonY);
        if (!p || p.dist > 4200) continue;
        const r = Math.max(1.1, 5 * p.scale * 0.14);
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      }
    }
    // PAPI lights beside the landing threshold: two white, two red
    const papi = [[-38, '#ffffff'], [-46, '#ffffff'], [-54, '#ff5545'], [-62, '#ff5545']];
    for (const [x, colour] of papi) {
      const p = project(cam, x, 2, RUNWAY.thresholdZ, horizonY);
      if (!p) continue;
      ctx.fillStyle = colour;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, 3.4 * p.scale * 0.2), 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawRings(ctx, cam, horizonY, nextRing, passedCount, time) {
    for (let i = RINGS.length - 1; i >= 0; i--) {
      const ring = RINGS[i];
      const face = ring.face * Math.PI / 180;
      const ux = Math.cos(face), uz = Math.sin(face);       // ring plane axis
      const pts = [];
      let visible = true;
      for (let k = 0; k <= 40; k++) {
        const t = (k / 40) * Math.PI * 2;
        const wx = ring.x + Math.cos(t) * RING_RADIUS * ux;
        const wz = ring.z + Math.cos(t) * RING_RADIUS * uz;
        const wy = ring.y + Math.sin(t) * RING_RADIUS;
        const p = project(cam, wx, wy, wz, horizonY);
        if (!p) { visible = false; break; }
        pts.push(p);
      }
      if (!visible || pts.length < 8) continue;
      const isNext = i === nextRing;
      const isPassed = i < passedCount;
      const pulse = isNext ? 0.72 + 0.28 * Math.sin(time * 5) : 1;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
      ctx.closePath();
      if (isPassed) {
        ctx.strokeStyle = 'rgba(120,220,150,0.35)';
        ctx.lineWidth = Math.max(1.5, pts[0].scale * 1.6);
        ctx.shadowBlur = 0;
      } else if (isNext) {
        ctx.strokeStyle = `rgba(255,196,64,${0.95 * pulse})`;
        ctx.lineWidth = Math.max(3, pts[0].scale * 3.4);
        ctx.shadowColor = 'rgba(255,170,40,0.95)';
        ctx.shadowBlur = 26 * pulse;
      } else {
        ctx.strokeStyle = 'rgba(64,224,208,0.75)';
        ctx.lineWidth = Math.max(2, pts[0].scale * 2.2);
        ctx.shadowColor = 'rgba(64,224,208,0.7)';
        ctx.shadowBlur = 12;
      }
      ctx.stroke();
      if (isNext) { // translucent heart so the gate reads at a glance
        ctx.fillStyle = 'rgba(255,190,60,0.10)';
        ctx.fill();
      }
      ctx.restore();
      // gate number floating at its centre
      const c = project(cam, ring.x, ring.y, ring.z, horizonY);
      if (c && !isPassed) {
        ctx.fillStyle = isNext ? '#ffd76a' : 'rgba(180,255,246,0.85)';
        ctx.font = `700 ${Math.max(13, Math.min(30, c.scale * 15))}px system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), c.x, c.y);
      }
    }
  }

  // Full scene: sky, ground, then features far-to-near.
  function drawScene(ctx, cam, state, time) {
    const horizonY = VIEW_H * 0.46 - cam.pitch * 5.2;
    drawSky(ctx, cam, horizonY);
    drawGround(cam, horizonY);
    ctx.drawImage(groundCanvas, 0, 0, VIEW_W, VIEW_H);
    drawMountains(ctx, cam, horizonY);
    drawClouds(ctx, cam, horizonY, time);
    drawBuildings(ctx, cam, horizonY);
    drawRunwayLights(ctx, cam, horizonY);
    drawRings(ctx, cam, horizonY, state.nextRing, state.ringsPassed, time);
    return horizonY;
  }

  return { drawScene, project };
}
