// Pocket Strikers — the brains: teammate positioning, opponent pressing,
// and goalkeeper reactions. Each AI player picks one job per frame:
// chase the ball, hold its formation spot, or guard the goal.

import { PITCH, MATCH } from './config.js';
import { chase, nearestPlayer } from './physics.js';

// Where a formation slot sits on the pitch for a team attacking right
// (home) or left (away), shifted toward the ball so the team stays compact.
export function formationSpot(p, ball, attackDir) {
  const fx = attackDir === 1 ? p.slot.x : 1 - p.slot.x;
  let x = fx * PITCH.width;
  let y = p.slot.y * PITCH.height;
  // The whole shape leans toward the ball's position a little.
  const lean = 0.18;
  x += (ball.x - PITCH.width / 2) * lean * 0.55;
  y += (ball.y - PITCH.height / 2) * lean * 0.4;
  return { x, y };
}

function goalX(teamKey) {
  return teamKey === 'home' ? 0 : PITCH.width;
}

function ownGoalCentre(teamKey) {
  return { x: goalX(teamKey), y: PITCH.height / 2 };
}

// The keeper shuffles along the goal line, tracking the ball's angle,
// rushes out when the ball gets close, and dives across to cut off a
// shot that is already travelling toward the goal.
export function keeperThink(p, ball, dt) {
  const goal = ownGoalCentre(p.team.key);
  const distToBall = Math.hypot(ball.x - p.x, ball.y - p.y);
  let tx;
  let ty;
  // A shot is coming: read where it will cross the goal line and get there.
  // The keeper is good but not perfect: the read has an error, so some
  // well-placed shots beat the dive.
  const towardGoal = p.team.key === 'home' ? ball.vx < -200 : ball.vx > 200;
  if (!ball.owner && towardGoal) {
    const t = (goal.x - ball.x) / ball.vx;
    if (t > 0 && t < 1.2) {
      const crossY = ball.y + ball.vy * t;
      const goalTop = (PITCH.height - PITCH.goalWidth) / 2;
      const goalBottom = (PITCH.height + PITCH.goalWidth) / 2;
      if (crossY > goalTop - 20 && crossY < goalBottom + 20) {
        tx = goal.x + (p.team.key === 'home' ? 26 : -26);
        ty = Math.max(goalTop + 10, Math.min(goalBottom - 10, crossY + ball.shotErr));
        chase(p, tx, ty, MATCH.baseSpeed * 0.7, false, dt);
        return;
      }
    }
  }
  if (distToBall < 120 && ball.owner && ball.owner.team.key !== p.team.key) {
    // Rush the shooter.
    tx = ball.x;
    ty = ball.y;
  } else {
    // Stand a few steps off the line, level with the ball.
    const t = (ball.y - PITCH.height / 2) / (PITCH.height / 2);
    tx = goal.x + (p.team.key === 'home' ? 34 : -34);
    ty = PITCH.height / 2 + t * 55;
  }
  chase(p, tx, ty, MATCH.baseSpeed * 0.95, false, dt);
}

// Outfield AI: the closest player to a loose ball presses it; the rest
// hold their spots, with the nearest teammate drifting goal-side to
// offer a passing lane.
export function outfieldThink(p, ball, players, controlled, dt) {
  if (p === controlled) return; // the human drives this one
  const teamMates = players.filter((q) => q.team.key === p.team.key);
  const chaser = nearestPlayer(teamMates, ball.x, ball.y, (q) => q !== controlled && q.slot.role !== 'keeper');
  const ballFree = !ball.owner || ball.owner.team.key !== p.team.key;
  if (ballFree && p === chaser) {
    const sprint = Math.hypot(ball.x - p.x, ball.y - p.y) > 150;
    chase(p, ball.x, ball.y, MATCH.baseSpeed * 0.98, sprint, dt);
    return;
  }
  const spot = formationSpot(p, ball, p.team.attackDir);
  chase(p, spot.x, spot.y, MATCH.baseSpeed * 0.8, false, dt);
}

// When an AI player wins the ball, decide what to do with it:
// dribble upfield, pass to a better-placed teammate, or shoot when close.
export function aiWithBall(p, ball, players, dt) {
  const goal = { x: p.team.attackDir === 1 ? PITCH.width : 0, y: PITCH.height / 2 };
  const distToGoal = Math.hypot(goal.x - p.x, goal.y - p.y);
  const mates = players.filter((q) => q.team.key === p.team.key && q !== p && q.slot.role !== 'keeper');
  // Shoot when inside range: pick the corner far from the keeper.
  if (distToGoal < 260) {
    const keeper = players.find((q) => q.team.key !== p.team.key && q.slot.role === 'keeper');
    const keeperSide = keeper && keeper.y > PITCH.height / 2 ? -1 : 1;
    const aimY = PITCH.height / 2 + keeperSide * (PITCH.goalWidth / 2 - 18) + (Math.random() - 0.5) * 30;
    return { kind: 'shoot', tx: goal.x, ty: aimY, power: 0.7 + Math.random() * 0.25 };
  }
  // Pass forward to the teammate furthest upfield who is not marked.
  let bestMate = null;
  let bestGain = 0;
  for (const m of mates) {
    const gain = (m.x - p.x) * p.team.attackDir;
    const nearestFoe = nearestPlayer(players.filter((q) => q.team.key !== p.team.key), m.x, m.y);
    const foeDist = nearestFoe ? Math.hypot(nearestFoe.x - m.x, nearestFoe.y - m.y) : 999;
    if (gain > 40 && foeDist > 55 && gain > bestGain) { bestGain = gain; bestMate = m; }
  }
  if (bestMate && Math.random() < 0.85) {
    return { kind: 'pass', tx: bestMate.x, ty: bestMate.y, power: 0.25 };
  }
  // Otherwise carry it: run toward the goal, veering away from the
  // nearest opponent so the dribble does not run straight into a tackle.
  const foe = nearestPlayer(players.filter((q) => q.team.key !== p.team.key), p.x, p.y);
  let tx = goal.x;
  let ty = goal.y;
  if (foe) {
    const d = Math.hypot(foe.x - p.x, foe.y - p.y);
    if (d < 120) {
      const away = Math.atan2(p.y - foe.y, p.x - foe.x);
      tx = p.x + Math.cos(away) * 120 + p.team.attackDir * 160;
      ty = p.y + Math.sin(away) * 120;
    }
  }
  chase(p, tx, ty, MATCH.baseSpeed, true, dt);
  return { kind: 'dribble' };
}

// Pick which teammate the human controls: the one nearest the ball when
// defending, or the ball carrier when attacking. Switches automatically
// when possession changes.
export function pickControlled(players, ball, current) {
  const home = players.filter((p) => p.team.key === 'home');
  if (ball.owner && ball.owner.team.key === 'home') return ball.owner;
  if (current && ball.owner === null) {
    // Keep the current player while the ball is loose nearby.
    if (Math.hypot(current.x - ball.x, current.y - ball.y) < 130) return current;
  }
  const chaser = nearestPlayer(home, ball.x, ball.y, (p) => p.slot.role !== 'keeper');
  return chaser || current || home[1];
}
