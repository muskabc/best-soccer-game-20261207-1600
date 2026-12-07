// Pocket Strikers — keyboard and mouse input, polled once per frame.
// The game reads held keys as a movement vector and edge-triggered
// actions (shoot / pass / confirm) so a held key never double-fires.

import { CONTROLS } from './config.js';

const held = new Set();
const pressed = new Set();
let mouse = { x: 0, y: 0, clicked: false, down: false };

function codeOf(action) { return CONTROLS[action]; }

export function bindInput(canvas) {
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => { held.clear(); pressed.clear(); mouse.down = false; });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
    mouse.down = true;
    mouse.clicked = true;
  });
  window.addEventListener('pointerup', () => { mouse.down = false; });
}

// Movement vector from the held movement keys, normalised.
export function moveVector() {
  let x = 0;
  let y = 0;
  if (codeOf('left').some((c) => held.has(c))) x -= 1;
  if (codeOf('right').some((c) => held.has(c))) x += 1;
  if (codeOf('up').some((c) => held.has(c))) y -= 1;
  if (codeOf('down').some((c) => held.has(c))) y += 1;
  if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
  return { x, y };
}

export function actionHeld(action) {
  return codeOf(action).some((c) => held.has(c));
}

// True once for the frame in which the key went down.
export function actionPressed(action) {
  return codeOf(action).some((c) => pressed.has(c));
}

export function mouseClicked() { return mouse.clicked; }
export function mousePos() { return { x: mouse.x, y: mouse.y }; }
export function mouseDown() { return mouse.down; }

// Call at the end of every frame so edge triggers fire exactly once.
export function endFrame() {
  pressed.clear();
  mouse.clicked = false;
}
