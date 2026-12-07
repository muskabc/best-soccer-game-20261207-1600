// Pocket Strikers — bootstrap: canvas sizing, the frame loop, and the
// menu / kickoff / restart wiring. Also drives deterministic screenshot
// scenes from the URL (?scene=menu|play|end) so the entry's images are
// reproducible renders of the real game.

import { newMatch, startMatch, update } from './game.js';
import { render, canvasToPitch } from './render.js';
import { bindInput, actionPressed, mouseClicked, mousePos, endFrame } from './input.js';
import { sfx } from './audio.js';
import { PITCH } from './config.js';

const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');
// The renderer only reads .width/.height off this object, so hand it the
// CSS-pixel size while the real canvas keeps a device-pixel backing store.
const screen = { width: window.innerWidth, height: window.innerHeight };

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  screen.width = window.innerWidth;
  screen.height = window.innerHeight;
  canvas.width = Math.floor(screen.width * dpr);
  canvas.height = Math.floor(screen.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

bindInput(canvas);
fitCanvas();
window.addEventListener('resize', fitCanvas);

const params = new URLSearchParams(location.search);
const scene = params.get('scene') || params.get('shot') || '';

const state = newMatch();
let lastButton = null;
let view = { scale: 1, ox: 0, oy: 0 };

// --- deterministic screenshot scenes -----------------------------------
// ?scene=menu  -> title screen
// ?scene=play  -> a lively mid-match moment (players spread, ball loose)
// ?scene=end   -> full-time screen with a 2–1 result
// These use the same state machine as normal play; they only preset it.
function applyScene() {
  if (scene === 'play') {
    startMatch(state);
    state.phase = 'play';
    state.secondsLeft = 67; // 1:07 left on the clock
    state.score = { home: 1, away: 0 };
    // Spread the players into a mid-match shape around a loose ball.
    const spots = [
      [300, 300], [430, 180], [430, 430], [560, 260], [640, 380], // comets
      [700, 300], [560, 430], [560, 170], [460, 330], [900, 300], // arrows
    ];
    state.players.forEach((p, i) => {
      const s = spots[i % spots.length];
      p.x = s[0]; p.y = s[1];
    });
    state.ball.x = 520; state.ball.y = 300;
    state.ball.vx = 140; state.ball.vy = -40;
    state.ball.owner = null;
    state.controlled = state.players[3];
  } else if (scene === 'end') {
    state.score = { home: 2, away: 1 };
    state.secondsLeft = 0;
    state.phase = 'end';
    state.players.forEach((p, i) => {
      p.x = 180 + (i % 5) * 150;
      p.y = 200 + Math.floor(i / 5) * 200;
    });
    state.ball.x = PITCH.width / 2;
    state.ball.y = PITCH.height / 2;
  } else if (scene === 'goal') {
    startMatch(state);
    state.phase = 'goal';
    state.score = { home: 1, away: 0 };
    state.goalScorer = 'home';
    state.ball.x = PITCH.width + 12;
    state.ball.y = PITCH.height / 2;
  }
}
applyScene();

function insideButton(pos, btn) {
  return btn && pos.x >= btn.x && pos.x <= btn.x + btn.w && pos.y >= btn.y && pos.y <= btn.y + btn.h;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  const renderView = {
    phase: state.phase,
    players: state.players,
    ball: state.ball,
    score: state.score,
    secondsLeft: state.secondsLeft,
    countdown: state.countdown,
    goalScorer: state.goalScorer,
    controlled: state.controlled,
    shotPower: state.shotPower,
    canvasToPitch: (px, py) => canvasToPitch(px, py, view),
  };

  // Menu / full-time buttons: Enter key or a click on the button.
  if (state.phase === 'menu' || state.phase === 'end') {
    if (actionPressed('start')) {
      sfx.unlock();
      sfx.click();
      startMatch(state);
    } else if (mouseClicked() && lastButton && insideButton(mousePos(), lastButton)) {
      sfx.unlock();
      sfx.click();
      startMatch(state);
    }
  } else {
    update(state, dt, renderView);
  }

  const out = render(ctx, screen, renderView);
  view = out;
  lastButton = out.button;

  endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Keep the tab title in step with the match for screen readers.
setInterval(() => {
  document.title = state.phase === 'play'
    ? `Pocket Strikers — COM ${state.score.home}–${state.score.away} ARR`
    : 'Pocket Strikers — a tiny soccer game';
}, 1000);
