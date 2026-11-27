// input.js — keyboard and mouse controls. Arrows / WASD fly the aeroplane,
// the mouse steers by its offset from the screen centre while it moves,
// G toggles the gear and F the flaps. Exposes one smoothed control vector
// that flight.js consumes each frame.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, active: false, lastMove: -10 };
  let clicked = false;
  let time = 0;

  const steerKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
  window.addEventListener('keydown', (e) => {
    if (steerKeys.includes(e.code)) e.preventDefault();
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    mouse.active = true;
    mouse.lastMove = time;
  });
  canvas.addEventListener('mousedown', () => { clicked = true; });
  canvas.addEventListener('mouseleave', () => { mouse.active = false; });

  function axis(neg, pos) {
    return (keys.has(pos) ? 1 : 0) - (keys.has(neg) ? 1 : 0);
  }

  return {
    // Called once per frame with the frame time; returns the control vector.
    read(dt) {
      time += dt;
      let pitch = axis('KeyW', 'KeyS') + axis('ArrowUp', 'ArrowDown');
      let roll = axis('KeyA', 'KeyD') + axis('ArrowLeft', 'ArrowRight');
      // mouse steering fades in while the pointer is fresh, keys override
      if (mouse.active && time - mouse.lastMove < 2.5 && pitch === 0 && roll === 0) {
        pitch = mouse.y * 1.15;
        roll = mouse.x * 1.25;
      }
      const throttleDelta =
        (keys.has('PageUp') || keys.has('KeyE') ? 0.55 : 0) -
        (keys.has('PageDown') || keys.has('KeyQ') ? 0.55 : 0);
      const out = {
        pitch: Math.max(-1, Math.min(1, pitch)),
        roll: Math.max(-1, Math.min(1, roll)),
        throttleDelta,
        gearPressed: keys.has('KeyG'),
        flapsPressed: keys.has('KeyF'),
        startPressed: keys.has('Enter') || keys.has('Space'),
        restartPressed: keys.has('KeyR'),
        clicked,
      };
      clicked = false;
      return out;
    },
    consumeGear() { keys.delete('KeyG'); },
    consumeFlaps() { keys.delete('KeyF'); },
  };
}
