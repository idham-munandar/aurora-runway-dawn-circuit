// cockpit.js — the instrument panel: glareshield, airspeed indicator,
// artificial horizon, altimeter, vertical-speed and fuel gauges, throttle
// quadrant, gear and warning lamps, and the control yoke. Drawn over the
// rolled world view, so the panel stays steady while the world banks.

const PANEL_TOP = 566;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function gaugeFace(ctx, cx, cy, r, label) {
  const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.15, cx, cy, r);
  grad.addColorStop(0, '#2b3442');
  grad.addColorStop(1, '#11161d');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#c8a24a';
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.arc(cx, cy, r - 4, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#d8c58f';
  ctx.font = `600 ${Math.round(r * 0.19)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + r * 0.64);
}

function needle(ctx, cx, cy, r, angleDeg, colour = '#ffb84d') {
  const a = (angleDeg - 90) * Math.PI / 180;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(a) * r * 0.18, cy - Math.sin(a) * r * 0.18);
  ctx.lineTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82);
  ctx.stroke();
  ctx.fillStyle = '#e8e4da';
  ctx.beginPath(); ctx.arc(cx, cy, 4.4, 0, Math.PI * 2); ctx.fill();
}

function tickRing(ctx, cx, cy, r, from, to, count, format) {
  ctx.fillStyle = '#cfd6de';
  ctx.font = `600 ${Math.round(r * 0.17)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i <= count; i++) {
    const v = from + (to - from) * (i / count);
    const a = (-210 + 240 * (i / count)) * Math.PI / 180;
    const x1 = cx + Math.cos(a) * r * 0.86, y1 = cy + Math.sin(a) * r * 0.86;
    const x2 = cx + Math.cos(a) * r * 0.97, y2 = cy + Math.sin(a) * r * 0.97;
    ctx.strokeStyle = '#cfd6de'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    if (format) {
      const tx = cx + Math.cos(a) * r * 0.66, ty = cy + Math.sin(a) * r * 0.66;
      ctx.fillText(format(v), tx, ty);
    }
  }
}

function drawAirspeed(ctx, cx, cy, r, knots) {
  gaugeFace(ctx, cx, cy, r, 'AIRSPEED');
  // coloured arcs: white working range, red beyond 165 kt
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#e8e8e8';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.93, Math.PI * 0.78, Math.PI * 1.62); ctx.stroke();
  ctx.strokeStyle = '#e34b3f';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.93, Math.PI * 1.62, Math.PI * 1.78); ctx.stroke();
  tickRing(ctx, cx, cy, r, 0, 180, 9, (v) => String(Math.round(v / 10)));
  needle(ctx, cx, cy, r, -120 + 240 * Math.min(1, knots / 180));
  ctx.fillStyle = '#9fd8ff';
  ctx.font = `700 ${Math.round(r * 0.3)}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(knots)), cx, cy - r * 0.34);
  ctx.font = `500 ${Math.round(r * 0.15)}px system-ui, sans-serif`;
  ctx.fillStyle = '#8fa3b8';
  ctx.fillText('KT', cx, cy - r * 0.1);
}

function drawAltimeter(ctx, cx, cy, r, metres) {
  gaugeFace(ctx, cx, cy, r, 'ALTIMETER');
  // clock-style dial: 0 at the top, one full turn per 1000 m
  ctx.fillStyle = '#cfd6de';
  ctx.font = `600 ${Math.round(r * 0.17)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i < 10; i++) {
    const a = (-90 + i * 36) * Math.PI / 180;
    const x1 = cx + Math.cos(a) * r * 0.86, y1 = cy + Math.sin(a) * r * 0.86;
    const x2 = cx + Math.cos(a) * r * 0.97, y2 = cy + Math.sin(a) * r * 0.97;
    ctx.strokeStyle = '#cfd6de'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.fillText(String(i), cx + Math.cos(a) * r * 0.66, cy + Math.sin(a) * r * 0.66);
  }
  const hundreds = (metres % 1000) / 1000;
  const thousands = (metres % 10000) / 1000;
  needle(ctx, cx, cy, r, hundreds * 360, '#ffb84d');
  needle(ctx, cx, cy, r * 0.72, thousands * 360, '#e8e4da');
  ctx.fillStyle = '#9fd8ff';
  ctx.font = `700 ${Math.round(r * 0.3)}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(metres)), cx, cy - r * 0.34);
  ctx.font = `500 ${Math.round(r * 0.15)}px system-ui, sans-serif`;
  ctx.fillStyle = '#8fa3b8';
  ctx.fillText('M', cx, cy - r * 0.1);
}

function drawHorizon(ctx, cx, cy, r, pitch, roll) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-roll * Math.PI / 180);
  const pitchPx = pitch * r * 0.055;
  ctx.translate(0, pitchPx);
  ctx.fillStyle = '#5d8fc4'; // sky
  ctx.fillRect(-r * 1.6, -r * 1.6, r * 3.2, r * 1.6);
  ctx.fillStyle = '#7a5c38'; // ground
  ctx.fillRect(-r * 1.6, 0, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, 0); ctx.lineTo(r * 1.6, 0); ctx.stroke();
  ctx.lineWidth = 1.4;
  for (const deg of [-20, -10, 10, 20]) {
    const y = -deg * r * 0.055;
    const w = deg % 20 === 0 ? r * 0.34 : r * 0.2;
    ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(w, y); ctx.stroke();
  }
  ctx.restore();
  // bezel and fixed aircraft symbol
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#c8a24a';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ffc95e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.16, cy); ctx.lineTo(cx, cy + r * 0.12);
  ctx.lineTo(cx + r * 0.16, cy); ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();
  ctx.fillStyle = '#ffc95e';
  ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d8c58f';
  ctx.font = `600 ${Math.round(r * 0.17)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', cx, cy + r + 13);
}

function drawSmallGauge(ctx, cx, cy, r, label, valueText, frac, colour) {
  gaugeFace(ctx, cx, cy, r, label);
  needle(ctx, cx, cy, r, -120 + 240 * Math.min(1, Math.max(0, frac)));
  ctx.fillStyle = colour;
  ctx.font = `700 ${Math.round(r * 0.3)}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(valueText, cx, cy - r * 0.3);
}

function lamp(ctx, x, y, text, on, colour) {
  ctx.fillStyle = on ? colour : 'rgba(70,76,84,0.85)';
  roundRect(ctx, x, y, 86, 24, 5); ctx.fill();
  ctx.fillStyle = on ? '#14100a' : '#79828e';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 43, y + 13);
}

export function drawCockpit(ctx, plane, input, W, H) {
  // dashboard body
  const grad = ctx.createLinearGradient(0, PANEL_TOP - 46, 0, H);
  grad.addColorStop(0, '#39424f');
  grad.addColorStop(0.12, '#232a34');
  grad.addColorStop(1, '#12161c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, PANEL_TOP + 26);
  ctx.quadraticCurveTo(W * 0.5, PANEL_TOP - 58, W, PANEL_TOP + 26);
  ctx.lineTo(W, H);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(200,162,74,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, PANEL_TOP + 26);
  ctx.quadraticCurveTo(W * 0.5, PANEL_TOP - 58, W, PANEL_TOP + 26);
  ctx.stroke();

  const cy = 678, R = 76;
  drawAirspeed(ctx, 168, cy, R, plane.speed * 1.944);
  drawHorizon(ctx, 400, cy, R + 8, plane.pitch, plane.roll);
  drawAltimeter(ctx, 640, cy, R, plane.alt);

  // right cluster: vertical speed and fuel
  drawSmallGauge(ctx, 852, cy - 26, 52, 'VERT M/S', (plane.vspeed >= 0 ? '+' : '') + plane.vspeed.toFixed(1),
    (plane.vspeed + 10) / 20, '#9fd8ff');
  drawSmallGauge(ctx, 986, cy - 26, 52, 'FUEL %', String(Math.round(plane.fuel)),
    plane.fuel / 100, plane.fuel < 22 ? '#ff7a5e' : '#9fd8ff');

  // throttle quadrant
  const tx = 1108, ty = cy - 66;
  ctx.fillStyle = '#0d1116';
  roundRect(ctx, tx, ty, 118, 128, 10); ctx.fill();
  ctx.strokeStyle = '#c8a24a'; ctx.lineWidth = 1.6; roundRect(ctx, tx, ty, 118, 128, 10); ctx.stroke();
  ctx.fillStyle = '#d8c58f';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THROTTLE', tx + 59, ty + 16);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '700 16px ui-monospace, monospace';
  ctx.fillText(Math.round(plane.throttle * 100) + '%', tx + 59, ty + 36);
  ctx.fillStyle = '#39424f';
  roundRect(ctx, tx + 50, ty + 48, 18, 62, 8); ctx.fill();
  const leverY = ty + 48 + (1 - plane.throttle) * 48;
  ctx.fillStyle = '#e8b23f';
  roundRect(ctx, tx + 34, leverY, 50, 14, 7); ctx.fill();

  // lamps: gear, flaps, stall, fuel
  lamp(ctx, 816, cy + 64, 'GEAR ▼', plane.gearDown, '#69d97a');
  lamp(ctx, 916, cy + 64, 'FLAPS', plane.flaps, '#69c7d9');
  lamp(ctx, 1016, cy + 64, 'STALL', plane.stalled, '#ff5147');
  lamp(ctx, 1116, cy + 64, 'LOW FUEL', plane.fuel < 22, '#ffb84d');

  // the yoke, turning and pushing with the pilot's hands
  ctx.save();
  ctx.translate(400 + input.roll * 26, 796 + input.pitch * 10);
  ctx.rotate(input.roll * 0.5);
  ctx.strokeStyle = '#05070a';
  ctx.lineWidth = 17;
  ctx.beginPath();
  ctx.moveTo(-86, -16); ctx.quadraticCurveTo(-40, 12, 0, 4);
  ctx.quadraticCurveTo(40, 12, 86, -16);
  ctx.stroke();
  ctx.strokeStyle = '#1d232c';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(-86, -16); ctx.quadraticCurveTo(-40, 12, 0, 4);
  ctx.quadraticCurveTo(40, 12, 86, -16);
  ctx.stroke();
  ctx.fillStyle = '#0a0d11';
  roundRect(ctx, -30, -8, 60, 26, 8); ctx.fill();
  ctx.restore();
}

export { PANEL_TOP };
