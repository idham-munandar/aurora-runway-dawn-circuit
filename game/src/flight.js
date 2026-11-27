// flight.js — the aeroplane and the Dawn Circuit mission: throttle, lift,
// stall, turning, fuel burn, gate detection and the landing judgement.
// Speeds are metres/second inside; the cockpit converts to knots.

import { RINGS, RING_RADIUS, RUNWAY } from './world.js';

export const ROTATE_SPEED = 27;      // m/s, about 52 kt
export const STALL_SPEED = 24;       // m/s, about 47 kt
const MAX_SPEED = 86;
const GROUND_Y = 0;

export function createPlane() {
  return {
    x: 0, z: 700, alt: 0,            // starts on the runway, facing north
    heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0, vspeed: 0,
    gearDown: true, flaps: false,
    onGround: true, stalled: false,
    fuel: 100,
    ringsPassed: 0, nextRing: 0,
    time: 0, score: 0,
    state: 'ready',                  // ready | flying | landed | crashed
    endReason: '',
    landingGrade: '',
    events: [],                      // 'ring' | 'takeoff' | 'chime' ... drained by main
  };
}

function wrapHeading(h) {
  h %= 360;
  return h < 0 ? h + 360 : h;
}

function headingDelta(a, b) {
  let d = wrapHeading(a) - wrapHeading(b);
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

// Advances the simulation one step. input = {pitch, roll, throttleDelta,
// throttleSet} with pitch/roll in -1..1. Returns nothing; results land on
// the plane object and its events queue.
export function stepFlight(p, input, dt) {
  if (p.state === 'landed' || p.state === 'crashed') return;
  p.time += dt;

  // --- throttle and fuel ---------------------------------------------------
  if (typeof input.throttleSet === 'number') p.throttle = input.throttleSet;
  p.throttle = Math.min(1, Math.max(0, p.throttle + (input.throttleDelta || 0) * dt));
  const burn = (0.085 + p.throttle * 0.21) * dt;
  p.fuel = Math.max(0, p.fuel - burn);
  if (p.fuel <= 0) p.throttle = 0;

  // --- longitudinal dynamics -------------------------------------------------
  const thrust = p.throttle * 13.5;
  const drag = 0.0038 * p.speed * p.speed + (p.onGround ? 0.55 : 0.12);
  const slope = p.onGround ? 0 : Math.sin(p.pitch * Math.PI / 180) * 9.4;
  p.speed = Math.max(0, Math.min(MAX_SPEED, p.speed + (thrust - drag - slope) * dt));

  // --- attitude ----------------------------------------------------------------
  const pitchAuthority = p.onGround && p.speed < ROTATE_SPEED ? 0.25 : 1;
  const targetPitch = input.pitch * 16 * pitchAuthority;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 3.2);
  const targetRoll = input.roll * 52;
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * 3.8);

  // turning: banked flight curves the heading, faster when slow and steep
  if (!p.onGround) {
    const turnRate = (9.8 * Math.tan(p.roll * Math.PI / 180)) / Math.max(p.speed, 12);
    p.heading = wrapHeading(p.heading + turnRate * 57.3 * dt);
  } else if (p.speed > 2 && p.speed < ROTATE_SPEED) {
    p.heading = wrapHeading(p.heading + input.roll * 14 * dt); // nose-wheel steering
  }

  // --- lift, stall and vertical speed -------------------------------------------
  const liftSpeed = p.flaps ? STALL_SPEED - 4 : STALL_SPEED;
  p.stalled = !p.onGround && p.speed < liftSpeed;
  let climb = Math.sin(p.pitch * Math.PI / 180) * p.speed;
  if (p.stalled) climb -= (liftSpeed - p.speed) * 0.85 + 2.2;
  if (p.speed < ROTATE_SPEED && !p.onGround) climb -= (ROTATE_SPEED - p.speed) * 0.24;
  p.vspeed += (climb - p.vspeed) * Math.min(1, dt * 2.6);

  // --- integrate position ---------------------------------------------------------
  const hRad = p.heading * Math.PI / 180;
  p.x += Math.sin(hRad) * p.speed * dt;
  p.z += -Math.cos(hRad) * p.speed * dt;

  const wasOnGround = p.onGround;
  if (p.onGround) {
    if (p.speed >= ROTATE_SPEED && p.pitch > 4.5) {
      p.onGround = false;
      p.alt = 0.4;
      p.events.push('takeoff');
    }
  } else {
    p.alt += p.vspeed * dt;
    if (p.alt <= GROUND_Y) {
      p.alt = GROUND_Y;
      touchDown(p);
    }
  }
  if (wasOnGround && p.onGround) p.alt = 0;

  // terrain strike away from the strip at altitude is impossible (flat
  // world), but flying into the sea or town at ground level ends the run.
  if (!p.onGround && p.alt < 0) { p.alt = 0; touchDown(p); }

  // --- gates ----------------------------------------------------------------------
  if (!p.onGround && p.nextRing < RINGS.length) {
    const ring = RINGS[p.nextRing];
    const d = Math.hypot(p.x - ring.x, p.alt + 3 - ring.y, p.z - ring.z);
    if (d < RING_RADIUS + 7) {
      p.ringsPassed++;
      p.nextRing++;
      p.score += 500;
      p.events.push('ring');
    }
  }
}

function onRunway(p) {
  return Math.abs(p.x) <= RUNWAY.halfWidth + 6 && p.z >= RUNWAY.zMin - 40 && p.z <= RUNWAY.zMax + 40;
}

function touchDown(p) {
  const sink = -p.vspeed;
  const aligned = Math.abs(headingDelta(p.heading, 0)) <= 28 || Math.abs(headingDelta(p.heading, 180)) <= 28;
  if (!onRunway(p)) {
    p.state = 'crashed';
    p.endReason = 'TERRAIN IMPACT — the circuit ends off the runway.';
  } else if (!p.gearDown) {
    p.state = 'crashed';
    p.endReason = 'BELLY LANDING — the gear was still up.';
  } else if (!aligned) {
    p.state = 'crashed';
    p.endReason = 'GROUND LOOP — touchdown far off the runway heading.';
  } else if (p.speed > 47) {
    p.state = 'crashed';
    p.endReason = 'TOO FAST — the aeroplane floated and ran out of runway.';
  } else if (sink > 6.5) {
    p.state = 'crashed';
    p.endReason = 'HARD LANDING — the gear collapsed under the impact.';
  } else {
    p.state = 'landed';
    p.onGround = true;
    p.landingGrade = sink < 2.2 ? 'GREASED IT' : sink < 4.2 ? 'FIRM BUT SAFE' : 'HEAVY, BUT WHOLE';
    const timeBonus = Math.max(0, 900 - Math.floor(p.time) * 2);
    const fuelBonus = Math.round(p.fuel) * 8;
    p.score += 1000 + timeBonus + fuelBonus + (sink < 2.2 ? 400 : sink < 4.2 ? 200 : 0);
    p.events.push('landed');
  }
  if (p.state === 'crashed') p.events.push('crash');
  p.vspeed = 0;
}

// Score helpers for the results screen.
export function scoreBreakdown(p) {
  const timeBonus = Math.max(0, 900 - Math.floor(p.time) * 2);
  return {
    gates: p.ringsPassed * 500,
    gatesFlown: p.ringsPassed,
    landing: p.state === 'landed' ? 1000 : 0,
    timeBonus: p.state === 'landed' ? timeBonus : 0,
    fuelBonus: p.state === 'landed' ? Math.round(p.fuel) * 8 : 0,
    total: p.score,
  };
}
