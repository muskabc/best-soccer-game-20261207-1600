// Pocket Strikers — the match itself: phases, kickoffs, goals, the clock,
// and who controls the ball. The renderer only draws; this module decides.

import { PITCH, TEAMS, MATCH, FORMATION } from './config.js';
import {
  makeBall, makePlayer, stepBall, goalScored, dribble, kick, chase, deflect,
  nearestPlayer, separate, tickTimers, clampToPitch,
} from './physics.js';
import { keeperThink, outfieldThink, aiWithBall, pickControlled, formationSpot } from './ai.js';
import { sfx } from './audio.js';
import { moveVector, actionHeld, actionPressed, mouseClicked, mousePos } from './input.js';

export function newMatch() {
  const players = [];
  for (const teamKey of ['home', 'away']) {
    const team = TEAMS[teamKey];
    FORMATION.forEach((slot, i) => {
      players.push(makePlayer(team, slot, i));
    });
  }
  const state = {
    phase: 'menu',           // menu | countdown | play | goal | end
    players,
    ball: makeBall(),
    score: { home: 0, away: 0 },
    secondsLeft: MATCH.durationSec,
    countdown: MATCH.kickoffCountdownSec,
    countdownT: 0,
    goalScorer: null,
    goalT: 0,
    controlled: null,
    shotCharge: 0,           // 0..1 while Space is held
    shotPower: 0,            // shown by the renderer
    idleT: 0,                // seconds since the human last moved
    lastKicker: null,
    endReason: '',
  };
  placeForKickoff(state, 'home');
  state.controlled = pickControlled(players, state.ball, null);
  return state;
}

function placeForKickoff(state, kickingTeam) {
  const { players, ball } = state;
  for (const p of players) {
    const spot = formationSpot(p, { x: PITCH.width / 2, y: PITCH.height / 2 }, p.team.attackDir);
    // Kickoff: the kicking team's forward stands beside the ball.
    if (p.team.key === kickingTeam && p.slot.role === 'forward') {
      p.x = PITCH.width / 2 - 26 * p.team.attackDir;
      p.y = PITCH.height / 2 + 10;
    } else {
      p.x = spot.x;
      p.y = spot.y;
    }
    p.vx = 0; p.vy = 0;
    p.stamina = 100;
    p.kickCooldown = 0;
  }
  ball.x = PITCH.width / 2;
  ball.y = PITCH.height / 2;
  ball.vx = 0; ball.vy = 0;
  ball.owner = null;
  ball.lastTouch = null;
  state.controlled = pickControlled(players, ball, null);
}

export function startMatch(state) {
  state.score = { home: 0, away: 0 };
  state.secondsLeft = MATCH.durationSec;
  state.goalScorer = null;
  state.shotCharge = 0;
  state.shotPower = 0;
  placeForKickoff(state, 'home');
  state.phase = 'countdown';
  state.countdownT = 0;
  state.countdown = MATCH.kickoffCountdownSec;
  sfx.whistle(1);
  sfx.crowd(true);
}

function beginPlay(state) {
  state.phase = 'play';
  sfx.whistle(1);
}

// The closest player to a loose ball claims it when they touch it.
function tryClaim(state) {
  const { ball, players } = state;
  if (ball.owner) return;
  if (ball.noDeflectT > 0) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 380) return; // too hot to trap
  const taker = nearestPlayer(players, ball.x, ball.y, (p) => {
    // A player the ball is racing away from cannot trap it from behind.
    if (speed <= 250) return true;
    return ball.vx * (p.x - ball.x) + ball.vy * (p.y - ball.y) > 0;
  });
  if (!taker) return;
  const d = Math.hypot(taker.x - ball.x, taker.y - ball.y);
  if (d < MATCH.playerRadius + MATCH.ballRadius + 4) {
    ball.owner = taker;
    ball.lastTouch = taker;
    taker.kickCooldown = 0.25;
  }
}

// A tackle: an opponent close to the carrier with a cool-down ready
// pokes the ball loose.
function tryTackle(state, dt) {
  const { ball, players } = state;
  if (!ball.owner) return;
  for (const p of players) {
    p.kickCooldown = Math.max(0, p.kickCooldown - dt);
    if (p.team.key === ball.owner.team.key) continue;
    if (p.kickCooldown > 0) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < MATCH.playerRadius + MATCH.ballRadius + 4) {
      // The tackler wins it a little under half the time; otherwise the
      // ball squirts loose for anyone to chase.
      ball.owner = Math.random() < 0.45 ? p : null;
      ball.vx = (Math.random() - 0.5) * 260;
      ball.vy = (Math.random() - 0.5) * 260;
      ball.lastTouch = p;
      p.kickCooldown = 1.6;
      sfx.kick(0.25);
      break;
    }
  }
}

// Human controls: move, sprint, charge/release a shot, pass, or click
// the pitch to aim a shot at the mouse.
function humanControl(state, dt) {
  const p = state.controlled;
  const ball = state.ball;
  if (!p) return;
  const mv = moveVector();
  const sprint = actionHeld('sprint');
  const speed = MATCH.baseSpeed * (ball.owner === p ? 0.88 : 1);
  if (mv.x !== 0 || mv.y !== 0) {
    state.idleT = 0;
    // The human gets the same stamina and sprint rules as the AI.
    let v = speed;
    p.sprinting = false;
    if (sprint && p.stamina > 8) {
      v = MATCH.sprintSpeed;
      p.sprinting = true;
      p.stamina = Math.max(0, p.stamina - MATCH.sprintDrain * dt);
    } else {
      p.stamina = Math.min(100, p.stamina + MATCH.sprintRegen * dt);
    }
    p.vx = mv.x * v;
    p.vy = mv.y * v;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    clampToPitch(p, MATCH.playerRadius);
  } else {
    p.vx = 0; p.vy = 0; p.sprinting = false;
    p.stamina = Math.min(100, p.stamina + MATCH.sprintRegen * dt);
    // Idle assist: if the human has not steered for a while, the
    // controlled player jogs toward the ball on its own, so the game
    // never stalls with a player standing still.
    state.idleT += dt;
    if (state.idleT > 1.2 && ball.owner !== p) {
      chase(p, ball.x, ball.y, MATCH.baseSpeed * 0.7, false, dt);
    }
  }

  if (ball.owner !== p) {
    state.shotCharge = 0;
    state.shotPower = 0;
    return;
  }
  // Charge a shot while Space is held; release to strike.
  if (actionHeld('shoot')) {
    state.shotCharge = Math.min(1, state.shotCharge + dt * 1.4);
    state.shotPower = state.shotCharge;
  } else if (state.shotCharge > 0.12) {
    const goalX = p.team.attackDir === 1 ? PITCH.width : 0;
    const aimY = PITCH.height / 2 + (Math.random() - 0.5) * 110;
    kick(ball, p, goalX, aimY, 0.35 + state.shotCharge * 0.65);
    sfx.kick(0.35 + state.shotCharge * 0.65);
    state.shotCharge = 0;
    state.shotPower = 0;
  } else {
    state.shotCharge = 0;
    state.shotPower = 0;
  }
  // Pass to the best-placed teammate.
  if (actionPressed('pass')) {
    const mates = state.players.filter((q) => q.team.key === p.team.key && q !== p);
    let best = null;
    let bestScore = -Infinity;
    for (const m of mates) {
      const forward = (m.x - p.x) * p.team.attackDir;
      const dist = Math.hypot(m.x - p.x, m.y - p.y);
      const s = forward * 1.4 - dist * 0.4;
      if (s > bestScore) { bestScore = s; best = m; }
    }
    if (best) {
      kick(ball, p, best.x, best.y, 0.2);
      sfx.pass();
    }
  }
}

// Mouse: clicking the pitch while carrying the ball shoots toward the click.
function mouseControl(state, view) {
  if (!mouseClicked()) return null;
  state.idleT = 0;
  const p = state.controlled;
  if (!p || state.ball.owner !== p) return null;
  const pos = mousePos();
  const { canvasToPitch } = view;
  const target = canvasToPitch(pos.x, pos.y, view);
  kick(state.ball, p, target.x, target.y, 0.8);
  sfx.kick(0.8);
  return 'shot';
}

export function update(state, dt, view) {
  tickTimers(dt);
  if (state.phase === 'menu') {
    // Idle drift: the ball sits at the centre spot, players hold shape.
    return;
  }
  if (state.phase === 'countdown') {
    state.countdownT += dt;
    const n = MATCH.kickoffCountdownSec - Math.floor(state.countdownT);
    state.countdown = Math.max(1, n);
    if (state.countdownT >= MATCH.kickoffCountdownSec) beginPlay(state);
    return;
  }
  if (state.phase === 'goal') {
    state.goalT += dt;
    stepBall(state.ball, dt);
    if (state.goalT >= MATCH.goalCelebrateSec) {
      if (state.secondsLeft <= 0) { endMatch(state); return; }
      placeForKickoff(state, state.goalScorer === 'home' ? 'away' : 'home');
      state.phase = 'countdown';
      state.countdownT = 0;
      state.goalScorer = null;
    }
    return;
  }
  if (state.phase === 'end') return;

  // --- play ---
  state.secondsLeft -= dt;
  if (state.secondsLeft <= 0) {
    state.secondsLeft = 0;
    endMatch(state);
    return;
  }

  humanControl(state, dt);
  mouseControl(state, view);
  for (const p of state.players) {
    if (p === state.controlled) continue;
    if (p.slot.role === 'keeper') keeperThink(p, state.ball, dt);
    else outfieldThink(p, state.ball, state.players, state.controlled, dt);
  }
  // AI with the ball decides: shoot, pass or dribble. The human's player
  // joins in too when the human has not steered for a while, so an idle
  // carrier dribbles upfield instead of standing still to be tackled.
  if (state.ball.owner) {
    const owner = state.ball.owner;
    const humanDriving = owner === state.controlled && state.idleT <= 1.2;
    if (!humanDriving && owner.kickCooldown <= 0) {
      const decision = aiWithBall(owner, state.ball, state.players, dt);
      if (decision.kind === 'shoot') {
        kick(state.ball, owner, decision.tx, decision.ty, decision.power);
        sfx.kick(decision.power);
        owner.kickCooldown = 0.6;
      } else if (decision.kind === 'pass') {
        kick(state.ball, owner, decision.tx, decision.ty, decision.power);
        sfx.pass();
        owner.kickCooldown = 0.6;
      }
    }
  }
  if (state.ball.owner) {
    dribble(state.ball, state.ball.owner, dt);
  } else {
    stepBall(state.ball, dt);
    const blocker = deflect(state.ball, state.players);
    if (blocker && !state.ball.owner) sfx.kick(0.2);
    tryClaim(state);
  }
  tryTackle(state, dt);
  separate(state.players);
  state.controlled = pickControlled(state.players, state.ball, state.controlled);

  // Goal?
  const scorer = goalScored(state.ball);
  if (scorer) {
    state.score[scorer] += 1;
    state.goalScorer = scorer;
    state.phase = 'goal';
    state.goalT = 0;
    state.ball.owner = null;
    sfx.goalCheer();
    const status = document.getElementById('status');
    if (status) status.textContent = `Goal! ${scorer === 'home' ? 'Crimson Comets' : 'Azure Arrows'} score. ${state.score.home} to ${state.score.away}.`;
  }
}

function endMatch(state) {
  state.phase = 'end';
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.endReason = state.score.home === state.score.away ? 'draw'
    : state.score.home > state.score.away ? 'home-win' : 'away-win';
  sfx.whistle(3);
  sfx.crowd(false);
  const status = document.getElementById('status');
  if (status) {
    status.textContent = `Full time. Crimson Comets ${state.score.home}, Azure Arrows ${state.score.away}.`;
  }
}
