// main.js — boots Aurora Runway: builds the world, runs the frame loop,
// rolls the world view under the fixed cockpit, and owns the screen state
// (title, flying, results). A ?shot=<name> address stages one of the four
// screenshot scenes with a frozen pose; without it the game plays live.

import { buildWorld } from './world.js';
import { createRenderer, VIEW_W, VIEW_H } from './render.js';
import { createPlane, stepFlight } from './flight.js';
import { createInput } from './input.js';
import { createSoundEngine } from './audio.js';
import { drawCockpit } from './cockpit.js';
import { drawHud, drawTitleScreen, drawEndScreen } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const scene = document.createElement('canvas');
scene.width = VIEW_W; scene.height = VIEW_H;
const sceneCtx = scene.getContext('2d');

const world = buildWorld();
const renderer = createRenderer(world);
const input = createInput(canvas);
const sound = createSoundEngine();

let plane = createPlane();
let mode = 'title';               // title | flying | over
let lastGearKey = false;
let lastFlapKey = false;
let elapsed = 0;

// --- screenshot staging ------------------------------------------------------
const shotName = new URLSearchParams(location.search).get('shot');
const frozen = shotName !== null;
if (frozen) stageShot(shotName);

function stageShot(name) {
  mode = 'flying';
  Object.assign(plane, { state: 'flying', onGround: false, gearDown: false });
  if (name === 'takeoff') {
    Object.assign(plane, {
      x: 0, z: 640, alt: 0, heading: 0, pitch: 2, roll: 0,
      speed: 27, throttle: 0.85, onGround: true, gearDown: true,
      time: 6, fuel: 99,
    });
  } else if (name === 'ring') {
    Object.assign(plane, {
      x: -1905, z: -3244, alt: 212, heading: 250, pitch: 2, roll: -12,
      speed: 62, throttle: 0.62, ringsPassed: 2, nextRing: 2,
      time: 74, score: 1000, fuel: 76,
    });
  } else if (name === 'approach') {
    Object.assign(plane, {
      x: 18, z: 1450, alt: 18, heading: 359, pitch: -2, roll: 2,
      speed: 38, throttle: 0.34, gearDown: true, flaps: true,
      ringsPassed: 8, nextRing: 8, time: 187, score: 4000, fuel: 41,
    });
  } else if (name === 'victory') {
    mode = 'over';
    Object.assign(plane, {
      x: 0, z: 60, alt: 0, heading: 0, pitch: 0, roll: 0,
      speed: 0, throttle: 0, onGround: true, gearDown: true,
      ringsPassed: 8, nextRing: 8, time: 187, score: 5854, fuel: 41,
      state: 'landed', landingGrade: 'GREASED IT',
    });
  }
}

// --- game flow -----------------------------------------------------------------
function startFlight() {
  sound.unlock();
  plane = createPlane();
  plane.state = 'flying';
  mode = 'flying';
}

function handleEvents() {
  for (const ev of plane.events) {
    if (ev === 'ring') sound.chime();
    else if (ev === 'takeoff') sound.takeoff();
    else if (ev === 'landed') { sound.landed(); mode = 'over'; }
    else if (ev === 'crash') { sound.crash(); mode = 'over'; }
  }
  plane.events.length = 0;
}

let lastStamp = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.033, (now - lastStamp) / 1000);
  lastStamp = now;
  if (!frozen) elapsed += dt;
  const time = frozen ? 2.2 : elapsed;

  let control = { pitch: 0, roll: 0 };
  if (!frozen) {
    control = input.read(dt);
    if (mode === 'title' && (control.startPressed || control.clicked)) startFlight();
    else if (mode === 'over' && (control.restartPressed || control.clicked)) startFlight();
    else if (mode === 'flying') {
      if (control.gearPressed && !lastGearKey) plane.gearDown = !plane.gearDown;
      if (control.flapsPressed && !lastFlapKey) plane.flaps = !plane.flaps;
      stepFlight(plane, control, dt);
      handleEvents();
      sound.setEngine(plane.throttle, plane.speed, plane.state === 'flying');
      sound.setStall(plane.stalled, dt);
    }
    lastGearKey = control.gearPressed;
    lastFlapKey = control.flapsPressed;
  }

  // camera sits at the pilot's eye, about 3 m above the airframe datum
  const cam = {
    x: plane.x, z: plane.z, alt: plane.alt + 3,
    heading: plane.heading, pitch: plane.pitch,
  };
  renderer.drawScene(sceneCtx, cam, plane, time);

  // blit the world with the bank angle rolled in, slightly enlarged so the
  // corners never show, then lay the steady cockpit over it
  const bgGrad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  bgGrad.addColorStop(0, '#274069');
  bgGrad.addColorStop(0.46, '#f7bd7d');
  bgGrad.addColorStop(0.55, '#8a7a52');
  bgGrad.addColorStop(1, '#5d6b3a');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.rotate(-plane.roll * Math.PI / 180);
  ctx.scale(1.38, 1.38);
  ctx.drawImage(scene, -VIEW_W / 2, -VIEW_H / 2);
  ctx.restore();

  drawCockpit(ctx, plane, control, VIEW_W, VIEW_H);
  if (mode !== 'title') drawHud(ctx, plane, VIEW_W, VIEW_H);
  if (mode === 'title') drawTitleScreen(ctx, VIEW_W, VIEW_H);
  if (mode === 'over') drawEndScreen(ctx, plane, VIEW_W, VIEW_H);
}
requestAnimationFrame(frame);
