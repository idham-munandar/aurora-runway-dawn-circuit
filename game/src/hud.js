// hud.js — everything that floats over the windshield: the numeric HUD
// (altitude, speed, heading), the compass tape, mission status, centre
// reticle, and the title / victory / crash screens.

import { scoreBreakdown } from './flight.js';
import { RINGS } from './world.js';

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function hudBlock(ctx, x, y, lines, align = 'left') {
  ctx.font = '700 21px ui-monospace, SFMono-Regular, monospace';
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 26;
  ctx.fillStyle = 'rgba(8,14,20,0.55)';
  ctx.beginPath(); ctx.roundRect(align === 'left' ? x : x - w, y, w, lines.length * 27 + 16, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,94,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(align === 'left' ? x : x - w, y, w, lines.length * 27 + 16, 9); ctx.stroke();
  ctx.fillStyle = '#ffe9b0';
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  lines.forEach((line, i) => ctx.fillText(line, align === 'left' ? x + 13 : x - 13, y + 9 + i * 27));
}

function drawCompassTape(ctx, heading, W) {
  const cx = W / 2;
  ctx.fillStyle = 'rgba(8,14,20,0.55)';
  ctx.beginPath(); ctx.roundRect(cx - 210, 14, 420, 40, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,94,0.5)';
  ctx.beginPath(); ctx.roundRect(cx - 210, 14, 420, 40, 8); ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - 204, 16, 408, 36); ctx.clip();
  ctx.fillStyle = '#e8eef4';
  ctx.font = '700 17px ui-monospace, monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const pxPerDeg = 4.4;
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round((heading + d) / 5) * 5) % 360 + 360) % 360;
    const x = cx + (deg - heading + (Math.abs(deg - heading) > 180 ? (deg - heading > 0 ? -360 : 360) : 0)) * pxPerDeg;
    if (x < cx - 200 || x > cx + 200) continue;
    if (deg % 30 === 0) {
      const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
      ctx.fillText(names[deg] || String(deg / 10).padStart(2, '0'), x, 30);
      ctx.fillRect(x - 1, 42, 2, 8);
    } else {
      ctx.fillRect(x - 1, 44, 2, 6);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffc95e';
  ctx.beginPath();
  ctx.moveTo(cx - 7, 54); ctx.lineTo(cx + 7, 54); ctx.lineTo(cx, 64);
  ctx.closePath(); ctx.fill();
  ctx.font = '700 15px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(heading)).padStart(3, '0') + '°', cx, 90);
}

export function drawHud(ctx, plane, W, H) {
  drawCompassTape(ctx, plane.heading, W);
  hudBlock(ctx, 18, 14, [
    'ALT ' + String(Math.round(plane.alt)).padStart(4, '0') + ' M',
    'SPD ' + String(Math.round(plane.speed * 1.944)).padStart(3, '0') + ' KT',
    'HDG ' + String(Math.round(plane.heading)).padStart(3, '0') + '°',
  ]);
  const mission = plane.nextRing < RINGS.length
    ? 'GATE ' + (plane.nextRing + 1) + ' / ' + RINGS.length
    : 'FINAL — LAND';
  hudBlock(ctx, W - 18, 14, [
    mission,
    'TIME ' + fmtTime(plane.time),
    'SCORE ' + plane.score,
  ], 'right');

  // centre reticle with a small flight-path cue
  const cx = W / 2, cy = H * 0.40;
  ctx.strokeStyle = 'rgba(255,233,176,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 15, cy);
  ctx.moveTo(cx + 15, cy); ctx.lineTo(cx + 34, cy);
  ctx.moveTo(cx, cy + 15); ctx.lineTo(cx, cy + 26);
  ctx.stroke();

  if (plane.stalled) {
    ctx.fillStyle = 'rgba(255,60,45,0.9)';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STALL', cx, cy + 66);
  }
  if (plane.onGround && plane.state === 'flying' && plane.speed < 27 && plane.throttle > 0.05) {
    ctx.fillStyle = 'rgba(255,233,176,0.85)';
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FULL THROTTLE — ROTATE AT 52 KT (PULL WITH ↓ OR MOUSE)', cx, 108);
  }
  if (plane.nextRing >= RINGS.length && plane.state === 'flying') {
    ctx.fillStyle = 'rgba(255,233,176,0.9)';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ALL GATES FLOWN — GEAR DOWN (G), LINE UP ON THE RUNWAY, TOUCH DOWN GENTLY', cx, 108);
  }
}

function panel(ctx, W, H, w, h) {
  const x = (W - w) / 2, y = (H - h) / 2;
  ctx.fillStyle = 'rgba(10,16,24,0.82)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = '#c8a24a';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.stroke();
  return { x, y, w, h };
}

export function drawTitleScreen(ctx, W, H) {
  const { x, y, w } = panel(ctx, W, H, 700, 470);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = '800 64px system-ui, sans-serif';
  ctx.fillText('AURORA RUNWAY', W / 2, y + 96);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '600 25px system-ui, sans-serif';
  ctx.fillText('—  D A W N   C I R C U I T  —', W / 2, y + 140);
  ctx.fillStyle = '#e8eef4';
  ctx.font = '400 20px system-ui, sans-serif';
  const lines = [
    'Take off at dawn, thread all 8 glowing gates over the',
    'patchwork fields, the river and Port Aurora, then bring',
    'her home and land on the runway you left.',
    '',
    'E / Q throttle · ↓ pull up · ↑ push down · ← → bank',
    'Mouse steers too · G gear · F flaps · Full throttle drinks fuel.',
    'Gentle sink, gear down, under 90 kt on the centreline.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, y + 196 + i * 30));
  ctx.fillStyle = '#ffc95e';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillText('CLICK OR PRESS ENTER TO FLY', W / 2, y + 196 + lines.length * 30 + 26);
  void x; void w;
}

export function drawEndScreen(ctx, plane, W, H) {
  const landed = plane.state === 'landed';
  const { y } = panel(ctx, W, H, 640, 480);
  ctx.textAlign = 'center';
  ctx.fillStyle = landed ? '#8fe388' : '#ff7a5e';
  ctx.font = '800 46px system-ui, sans-serif';
  ctx.fillText(landed ? 'CIRCUIT COMPLETE' : 'FLIGHT ENDED', W / 2, y + 74);
  if (landed) {
    const b = scoreBreakdown(plane);
    ctx.fillStyle = '#e8eef4';
    ctx.font = '400 22px system-ui, sans-serif';
    ctx.fillText('Landing: ' + plane.landingGrade + '  ·  Time ' + fmtTime(plane.time), W / 2, y + 118);
    const rows = [
      ['Gates flown (' + b.gatesFlown + ' of 8)', b.gates],
      ['Landing bonus', b.landing],
      ['Time bonus', b.timeBonus],
      ['Fuel saved bonus', b.fuelBonus],
    ];
    ctx.font = '500 23px ui-monospace, monospace';
    rows.forEach(([label, value], i) => {
      ctx.textAlign = 'left';
      ctx.fillText(label, W / 2 - 250, y + 176 + i * 40);
      ctx.textAlign = 'right';
      ctx.fillText(String(value), W / 2 + 250, y + 176 + i * 40);
    });
    ctx.strokeStyle = 'rgba(200,162,74,0.7)';
    ctx.beginPath();
    ctx.moveTo(W / 2 - 250, y + 176 + rows.length * 40 + 4);
    ctx.lineTo(W / 2 + 250, y + 176 + rows.length * 40 + 4);
    ctx.stroke();
    ctx.fillStyle = '#ffd76a';
    ctx.font = '800 34px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('TOTAL', W / 2 - 250, y + 176 + rows.length * 40 + 48);
    ctx.textAlign = 'right';
    ctx.fillText(String(b.total), W / 2 + 250, y + 176 + rows.length * 40 + 48);
  } else {
    ctx.fillStyle = '#e8eef4';
    ctx.font = '400 22px system-ui, sans-serif';
    const words = plane.endReason.split(' — ');
    ctx.fillText(words[0], W / 2, y + 130);
    ctx.font = '400 20px system-ui, sans-serif';
    if (words[1]) ctx.fillText(words[1], W / 2, y + 166);
    ctx.fillText('Gates flown: ' + plane.ringsPassed + ' of 8 · Score ' + plane.score, W / 2, y + 226);
  }
  ctx.fillStyle = '#ffc95e';
  ctx.font = '800 25px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PRESS R OR CLICK TO FLY AGAIN', W / 2, y + 428);
}
