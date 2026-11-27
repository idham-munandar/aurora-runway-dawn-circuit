// audio.js — every sound is synthesized with WebAudio; the game ships no
// audio files. A piston engine whose note follows the throttle, wind that
// rises with airspeed, a two-note chime for each gate, and short motifs
// for take-off, landing and a crash.

export function createSoundEngine() {
  let ac = null;
  let engineOsc = null, engineGain = null, engineFilter = null;
  let windGain = null, windFilter = null;
  let master = null;
  let stallTimer = 0;

  function ensureContext() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0.5;
    master.connect(ac.destination);

    // engine: two detuned saws through a low-pass, gain tracks throttle
    engineOsc = ac.createOscillator();
    engineOsc.type = 'sawtooth';
    const engineOsc2 = ac.createOscillator();
    engineOsc2.type = 'square';
    engineFilter = ac.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ac.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    engineOsc2.start();
    engineOsc2.detune.value = 1205;

    // wind: looped noise through a band-pass, gain tracks airspeed
    const len = ac.sampleRate * 2;
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ac.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    windFilter = ac.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 600;
    windFilter.Q.value = 0.7;
    windGain = ac.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    noise.start();
    return true;
  }

  function tone(freq, at, dur, type = 'sine', vol = 0.24) {
    if (!ac) return;
    const o = ac.createOscillator();
    const gn = ac.createGain();
    o.type = type;
    o.frequency.value = freq;
    gn.gain.setValueAtTime(0, ac.currentTime + at);
    gn.gain.linearRampToValueAtTime(vol, ac.currentTime + at + 0.02);
    gn.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + at + dur);
    o.connect(gn); gn.connect(master);
    o.start(ac.currentTime + at);
    o.stop(ac.currentTime + at + dur + 0.05);
  }

  return {
    unlock() { ensureContext(); },
    setEngine(throttle, speedMs, running) {
      if (!ac) return;
      const t = ac.currentTime;
      const rpm = 52 + throttle * 68 + speedMs * 0.22;
      engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
      engineFilter.frequency.setTargetAtTime(300 + throttle * 700, t, 0.1);
      engineGain.gain.setTargetAtTime(running ? 0.05 + throttle * 0.13 : 0, t, 0.12);
      windGain.gain.setTargetAtTime(Math.min(0.16, speedMs * 0.0022), t, 0.2);
      windFilter.frequency.setTargetAtTime(400 + speedMs * 14, t, 0.2);
    },
    setStall(stalled, dt) {
      if (!ac) return;
      stallTimer -= dt;
      if (stalled && stallTimer <= 0) {
        tone(1180, 0, 0.11, 'square', 0.07);
        stallTimer = 0.24;
      }
    },
    chime() { tone(1318, 0, 0.16); tone(1760, 0.09, 0.3); },
    takeoff() { tone(523, 0, 0.14, 'triangle', 0.2); tone(784, 0.1, 0.24, 'triangle', 0.2); },
    landed() { tone(659, 0, 0.16, 'triangle', 0.22); tone(880, 0.12, 0.2, 'triangle', 0.22); tone(1318, 0.26, 0.42, 'triangle', 0.22); },
    crash() {
      if (!ac) return;
      tone(82, 0, 0.7, 'sawtooth', 0.3);
      tone(55, 0.05, 0.9, 'square', 0.22);
    },
  };
}
