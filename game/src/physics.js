// Pocket Strikers — the physics of the match: running, dribbling,
// kicking, and the ball's bounce off the pitch walls and goal frames.

import { PITCH, MATCH } from './config.js';
import { sfx } from './audio.js';

export function makeBall() {
  return {
    x: PITCH.width / 2,
    y: PITCH.height / 2,
    vx: 0,
    vy: 0,
    spin: 0,        // visual rotation for the ball's panels
    owner: null,    // player currently dribbling the ball, if any
    lastTouch: null,
    noDeflectT: 0,  // seconds after a kick during which nobody may
                    // trap or block the ball (it has just left the foot)
    shotErr: 0,     // the keeper's read error on the current shot, fixed
                    // at kick time so a wrong read is a real miss
  };
}

export function makePlayer(team, slot, index) {
  return {
    team,
    slot,           // formation slot (role + home position)
    index,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    stamina: 100,
    sprinting: false,
    kickCooldown: 0,
    homeX: 0,       // formation anchor, recomputed on kickoff
    homeY: 0,
  };
}

export function speedOf(p) { return Math.hypot(p.vx, p.vy); }

export function clampToPitch(p, r) {
  p.x = Math.max(r, Math.min(PITCH.width - r, p.x));
  p.y = Math.max(r, Math.min(PITCH.height - r, p.y));
}

// Move a player toward a target point at up to `speed`, with stamina
// draining while sprinting and refilling while jogging.
export function chase(p, tx, ty, speed, sprint, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { p.vx = 0; p.vy = 0; p.sprinting = false; return; }
  let v = speed;
  p.sprinting = false;
  if (sprint && p.stamina > 8) {
    v = MATCH.sprintSpeed;
    p.sprinting = true;
    p.stamina = Math.max(0, p.stamina - MATCH.sprintDrain * dt);
  } else {
    p.stamina = Math.min(100, p.stamina + MATCH.sprintRegen * dt);
  }
  p.vx = (dx / d) * v;
  p.vy = (dy / d) * v;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  clampToPitch(p, MATCH.playerRadius);
}

// A player holding the ball dribbles it along, slightly slower than
// running free so a chase can catch up.
export function dribble(ball, p, dt) {
  ball.x = p.x;
  ball.y = p.y + 4;
  ball.vx = p.vx * 0.92;
  ball.vy = p.vy * 0.92;
  void dt;
}

// Kick the ball from `from` toward (`tx`, `ty`) with the given power.
export function kick(ball, from, tx, ty, power) {
  const dx = tx - from.x;
  const dy = ty - from.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = MATCH.passPower + power * (MATCH.shootPower - MATCH.passPower);
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.owner = null;
  ball.lastTouch = from;
  ball.noDeflectT = 0.35;
  ball.shotErr = (Math.random() * 2 - 1) * 55;
}

// One physics step for a free ball: friction, wall bounces, goal frames.
export function stepBall(ball, dt) {
  const r = MATCH.ballRadius;
  ball.noDeflectT = Math.max(0, ball.noDeflectT - dt);
  const decay = Math.pow(MATCH.ballFriction, dt * 60);
  ball.vx *= decay;
  ball.vy *= decay;
  if (Math.abs(ball.vx) < 4) ball.vx = 0;
  if (Math.abs(ball.vy) < 4) ball.vy = 0;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.02;

  const goalTop = (PITCH.height - PITCH.goalWidth) / 2;
  const goalBottom = (PITCH.height + PITCH.goalWidth) / 2;
  const inMouth = ball.y > goalTop + r && ball.y < goalBottom - r;

  // Left / right walls: the ball bounces unless it is inside a goal mouth.
  if (ball.x < r) {
    if (inMouth && ball.x < -PITCH.goalDepth) { /* inside the net: goal handled by the match */ }
    else if (inMouth) { /* rolling into the net, keep going */ }
    else { ball.x = r; ball.vx = Math.abs(ball.vx) * 0.55; sfxPostMaybe(ball); }
  }
  if (ball.x > PITCH.width - r) {
    if (inMouth && ball.x > PITCH.width + PITCH.goalDepth) { /* inside the net */ }
    else if (inMouth) { /* rolling into the net */ }
    else { ball.x = PITCH.width - r; ball.vx = -Math.abs(ball.vx) * 0.55; sfxPostMaybe(ball); }
  }
  // Top / bottom walls always bounce.
  if (ball.y < r) { ball.y = r; ball.vy = Math.abs(ball.vy) * 0.55; }
  if (ball.y > PITCH.height - r) { ball.y = PITCH.height - r; ball.vy = -Math.abs(ball.vy) * 0.55; }
}

// A free ball that runs into a player is stopped or deflected: a slow
// ball is trapped and claimed, a hard shot is blocked and bounces away.
// A player the ball is already moving away from cannot catch it from
// behind — interceptions happen in front of the ball, not behind it.
export function deflect(ball, players) {
  if (ball.noDeflectT > 0) return null;
  const speed = Math.hypot(ball.vx, ball.vy);
  for (const p of players) {
    const dx = ball.x - p.x;
    const dy = ball.y - p.y;
    const d = Math.hypot(dx, dy);
    const contact = MATCH.playerRadius + MATCH.ballRadius;
    if (d >= contact || d < 0.01) continue;
    // Ball racing away from this player: they are behind the play.
    if (speed > 250 && ball.vx * -dx + ball.vy * -dy < 0) continue;
    // A hard shot gives a defender almost no time to react: it only gets
    // blocked when it comes almost straight at them.
    if (speed > 450 && d > MATCH.playerRadius * 0.55 + MATCH.ballRadius) continue;
    const nx = dx / d;
    const ny = dy / d;
    if (speed < 380) {
      ball.owner = p;
      ball.lastTouch = p;
      p.kickCooldown = 0.25;
      return p;
    }
    // Block: push the ball out to contact distance and reflect the
    // incoming velocity, keeping some of it so the ball spills loose.
    ball.x = p.x + nx * contact;
    ball.y = p.y + ny * contact;
    const along = ball.vx * nx + ball.vy * ny;
    if (along < 0) {
      ball.vx -= 1.6 * along * nx;
      ball.vy -= 1.6 * along * ny;
    }
    ball.vx *= 0.55;
    ball.vy *= 0.55;
    ball.lastTouch = p;
    return p;
  }
  return null;
}

// True when the ball has fully crossed a goal line inside the mouth.
export function goalScored(ball) {
  const goalTop = (PITCH.height - PITCH.goalWidth) / 2;
  const goalBottom = (PITCH.height + PITCH.goalWidth) / 2;
  const inMouth = ball.y > goalTop && ball.y < goalBottom;
  if (!inMouth) return null;
  if (ball.x < -PITCH.goalDepth + 6) return 'away'; // home's goal conceded: away scores
  if (ball.x > PITCH.width + PITCH.goalDepth - 6) return 'home';
  return null;
}

let postTimer = 0;
function sfxPostMaybe(ball) {
  // Only ping the post when the ball hits a frame hard; throttled.
  if (postTimer > 0) return;
  if (Math.hypot(ball.vx, ball.vy) < 200) return;
  postTimer = 0.4;
  sfx.post();
}

// Give the physics module a tick so the post-ping throttle counts down.
export function tickTimers(dt) { postTimer = Math.max(0, postTimer - dt); }

// Nearest player of either team to a point, with an optional filter.
export function nearestPlayer(players, x, y, filter) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (filter && !filter(p)) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

// Separate overlapping players so the pack does not stack into one dot.
export function separate(players) {
  const min = MATCH.playerRadius * 2 * 0.9;
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        clampToPitch(a, MATCH.playerRadius);
        clampToPitch(b, MATCH.playerRadius);
      }
    }
  }
}
