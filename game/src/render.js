// Pocket Strikers — everything the eye sees: the striped pitch, goals,
// players, the ball, the scoreboard, and the menu / goal / full-time
// overlays. All drawing is plain canvas 2D, no images.

import { PITCH, TEAMS } from './config.js';

// --- crowd ------------------------------------------------------------
// A deterministic crowd: seats are generated once from a seed so the
// stands look the same every frame but every fan is a different colour.
const CROWD = [];
(function seedCrowd() {
  let s = 987654321;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 90; i++) {
      CROWD.push({
        top: row % 2 === 0,
        x: rnd(),
        y: row,
        hue: Math.floor(rnd() * 360),
        jump: rnd(),
      });
    }
  }
})();

function drawCrowd(ctx, W, H, scale, ox, oy, excited) {
  ctx.save();
  ctx.fillStyle = '#152b1e';
  ctx.fillRect(0, 0, W, oy - 6);
  ctx.fillRect(0, oy + PITCH.height * scale + 6, W, H);
  for (const fan of CROWD) {
    const fx = ox + fan.x * PITCH.width * scale;
    const bounce = excited && fan.jump > 0.6 ? Math.sin(performance.now() / 90 + fan.x * 40) * 3 : 0;
    const fy = fan.top
      ? oy - 14 - fan.y * 9 + bounce
      : oy + PITCH.height * scale + 16 + fan.y * 9 - bounce;
    ctx.fillStyle = `hsl(${fan.hue} 65% 55%)`;
    ctx.beginPath();
    ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// --- pitch ------------------------------------------------------------
function drawPitch(ctx, scale, ox, oy) {
  const W = PITCH.width;
  const H = PITCH.height;
  // Mown stripes.
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e4f' : '#2a8f47';
    ctx.fillRect(ox + (i * W) / 12, oy, W / 12 + 1, H);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  // Boundary.
  ctx.strokeRect(ox, oy, W, H);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(ox + W / 2, oy);
  ctx.lineTo(ox + W / 2, oy + H);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ox + W / 2, oy + H / 2, PITCH.arcRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ox + W / 2, oy + H / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes and spots, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? ox : ox + W;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(x0, oy + (H - PITCH.boxHeight) / 2, dir * PITCH.boxWidth, PITCH.boxHeight);
    ctx.strokeRect(x0, oy + (H - 170) / 2, dir * 55, 170);
    ctx.beginPath();
    ctx.arc(x0 + dir * 95, oy + H / 2, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs (quarter circles).
  ctx.beginPath(); ctx.arc(ox, oy, 14, 0, Math.PI / 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(ox + W, oy, 14, Math.PI / 2, Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(ox, oy + H, 14, -Math.PI / 2, 0); ctx.stroke();
  ctx.beginPath(); ctx.arc(ox + W, oy + H, 14, Math.PI, Math.PI * 1.5); ctx.stroke();
}

// --- goals ------------------------------------------------------------
function drawGoals(ctx, scale, ox, oy, netShake) {
  const goalTop = (PITCH.height - PITCH.goalWidth) / 2;
  const goalBottom = (PITCH.height + PITCH.goalWidth) / 2;
  for (const side of [0, 1]) {
    const gx = side === 0 ? ox : ox + PITCH.width;
    const dir = side === 0 ? -1 : 1;
    const depth = PITCH.goalDepth + (netShake > 0 ? Math.sin(performance.now() / 30) * 2 * netShake : 0);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(Math.min(gx, gx + dir * depth), oy + goalTop, depth, PITCH.goalWidth);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(Math.min(gx, gx + dir * depth), oy + goalTop, depth, PITCH.goalWidth);
    // Net mesh.
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const ny = oy + goalTop + (PITCH.goalWidth * i) / 4;
      ctx.beginPath(); ctx.moveTo(gx, ny); ctx.lineTo(gx + dir * depth, ny); ctx.stroke();
    }
    for (let i = 1; i < 3; i++) {
      const nx = gx + (dir * depth * i) / 3;
      ctx.beginPath(); ctx.moveTo(nx, oy + goalTop); ctx.lineTo(nx, oy + goalBottom); ctx.stroke();
    }
  }
}

// --- players & ball ----------------------------------------------------
function drawPlayer(ctx, p, scale, ox, oy, isControlled, isCarrier) {
  const x = ox + p.x * scale;
  const y = oy + p.y * scale;
  const r = 15 * scale;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.8, r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled-player ring.
  if (isControlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, r + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x, y - r - 12);
    ctx.lineTo(x - 5, y - r - 4);
    ctx.lineTo(x + 5, y - r - 4);
    ctx.closePath();
    ctx.fill();
  }
  // Body: kit circle with a trim ring and shirt number.
  ctx.fillStyle = p.team.kit;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.team.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r - 1.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.max(11, 13 * scale)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.index + 1), x, y + 0.5);
  // Stamina bar under the controlled player.
  if (isControlled) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x - 16, y + r + 4, 32, 5);
    ctx.fillStyle = p.stamina > 30 ? '#ffd23f' : '#ff5a3c';
    ctx.fillRect(x - 16, y + r + 4, 32 * (p.stamina / 100), 5);
  }
  // Ball carrier gets a small highlight.
  if (isCarrier) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r + 2.5, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawBall(ctx, ball, scale, ox, oy) {
  const x = ox + ball.x * scale;
  const y = oy + ball.y * scale;
  const r = 9 * scale;
  const speed = Math.hypot(ball.vx, ball.vy);
  const lift = Math.min(6, speed / 130); // a hard shot lifts off the grass
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.9, r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y - lift);
  ctx.rotate(ball.spin);
  ctx.fillStyle = '#f8f8f2';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#22242a';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#22242a';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42);
    ctx.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  ctx.restore();
}

// --- scoreboard & HUD ---------------------------------------------------
export function formatClock(secondsLeft) {
  const s = Math.max(0, Math.ceil(secondsLeft));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

function drawScoreboard(ctx, W, score, secondsLeft, phase) {
  const bw = 340;
  const bh = 66;
  const bx = (W - bw) / 2;
  const by = 8;
  ctx.fillStyle = 'rgba(8,18,12,0.88)';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = TEAMS.home.kit;
  ctx.fillText('COM', bx + 52, by + 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(`${score.home}  –  ${score.away}`, bx + bw / 2, by + 24);
  ctx.fillStyle = TEAMS.away.kit;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('ARR', bx + bw - 52, by + 24);
  // Clock inside the bar, under the score.
  ctx.fillStyle = phase === 'play' ? '#ffd23f' : '#ffffff';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(formatClock(secondsLeft), bx + bw / 2, by + 52);
}

function drawHint(ctx, W, H, text) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '15px sans-serif';
  const w = ctx.measureText(text).width + 28;
  ctx.fillStyle = 'rgba(6,16,10,0.75)';
  ctx.beginPath();
  ctx.roundRect(W / 2 - w / 2, H - 38, w, 26, 13);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(text, W / 2, H - 24);
}

// --- overlays -----------------------------------------------------------
function panel(ctx, W, H, w, h) {
  const x = (W - w) / 2;
  const y = (H - h) / 2;
  ctx.fillStyle = 'rgba(6,16,10,0.86)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 2;
  ctx.stroke();
  return { x, y, w, h };
}

function drawMenu(ctx, W, H) {
  const p = panel(ctx, W, H, 620, 440);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText('POCKET STRIKERS', W / 2, p.y + 66);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px sans-serif';
  ctx.fillText('Five-a-side soccer — two minutes, winner takes the bragging rights.', W / 2, p.y + 108);
  // Team chips.
  ctx.fillStyle = TEAMS.home.kit;
  ctx.beginPath(); ctx.roundRect(W / 2 - 260, p.y + 140, 240, 54, 10); ctx.fill();
  ctx.fillStyle = TEAMS.away.kit;
  ctx.beginPath(); ctx.roundRect(W / 2 + 20, p.y + 140, 240, 54, 10); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('CRIMSON COMETS', W / 2 - 140, p.y + 168);
  ctx.fillText('AZURE ARROWS', W / 2 + 140, p.y + 168);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  const lines = [
    'Move: WASD or Arrow keys      Sprint: hold Shift (watch stamina)',
    'Shoot: SPACE — hold to charge power, release to strike',
    'Pass: X — or click the pitch to shoot toward your mouse',
    'You are the Comets. Score more than the Arrows before full time!',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, p.y + 228 + i * 26));
  // Start button.
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.roundRect(W / 2 - 130, p.y + 346, 260, 52, 12); ctx.fill();
  ctx.fillStyle = '#1a2b1f';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('KICK OFF  ▶', W / 2, p.y + 373);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '13px sans-serif';
  ctx.fillText('or press Enter', W / 2, p.y + 420);
  return { x: W / 2 - 130, y: p.y + 346, w: 260, h: 52 };
}

function drawGoalBanner(ctx, W, H, scorer, score) {
  ctx.save();
  ctx.textAlign = 'center';
  const pulse = 1 + Math.sin(performance.now() / 120) * 0.03;
  ctx.translate(W / 2, H * 0.34);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = 'rgba(6,16,10,0.72)';
  ctx.beginPath(); ctx.roundRect(-260, -52, 520, 104, 16); ctx.fill();
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText('GOAL!', 0, -6);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px sans-serif';
  ctx.fillText(`${scorer === 'home' ? 'CRIMSON COMETS' : 'AZURE ARROWS'}  ${score.home} – ${score.away}`, 0, 32);
  ctx.restore();
}

function drawCountdown(ctx, W, H, n) {
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(6,16,10,0.55)';
  ctx.beginPath(); ctx.arc(W / 2, H / 2 - 40, 64, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 84px sans-serif';
  ctx.fillText(String(n), W / 2, H / 2 - 32);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px sans-serif';
  ctx.fillText('Get ready…', W / 2, H / 2 + 48);
}

function drawFullTime(ctx, W, H, score) {
  const p = panel(ctx, W, H, 560, 360);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('FULL TIME', W / 2, p.y + 62);
  const result = score.home > score.away
    ? 'COMETS WIN!'
    : score.away > score.home ? 'ARROWS WIN!' : 'IT’S A DRAW!';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(result, W / 2, p.y + 116);
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(`${score.home}  –  ${score.away}`, W / 2, p.y + 178);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('Crimson Comets vs Azure Arrows — two minutes, end to end.', W / 2, p.y + 222);
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.roundRect(W / 2 - 130, p.y + 262, 260, 52, 12); ctx.fill();
  ctx.fillStyle = '#1a2b1f';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('PLAY AGAIN  ↻', W / 2, p.y + 289);
  return { x: W / 2 - 130, y: p.y + 262, w: 260, h: 52 };
}

// --- main entry ---------------------------------------------------------
// `view` carries everything the renderer needs for one frame:
// { phase, players, ball, score, secondsLeft, countdown, goalScorer,
//   goalTimer, controlled, shotPower, scene }
// Returns the clickable button rect for menu / full-time, or null.
export function render(ctx, canvas, view) {
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  // Fit the pitch (plus a little breathing room) into the canvas.
  const scale = Math.min((W - 24) / PITCH.width, (H - 130) / PITCH.height);
  const ox = (W - PITCH.width * scale) / 2;
  const oy = 84;
  const excited = view.phase === 'goal' || (view.phase === 'end' && view.score.home !== view.score.away);
  drawCrowd(ctx, W, H, scale, ox, oy, excited);
  drawPitch(ctx, scale, ox, oy);
  drawGoals(ctx, scale, ox, oy, view.phase === 'goal' ? 1 : 0);
  for (const p of view.players) {
    drawPlayer(ctx, p, scale, ox, oy, p === view.controlled, view.ball.owner === p);
  }
  drawBall(ctx, view.ball, scale, ox, oy);
  drawScoreboard(ctx, W, view.score, view.secondsLeft, view.phase);

  // Shot-power meter while the player charges a shot.
  if (view.shotPower > 0 && view.phase === 'play') {
    const bw = 180;
    const bx = W / 2 - bw / 2;
    const by = H - 64;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath(); ctx.roundRect(bx, by, bw, 14, 7); ctx.fill();
    ctx.fillStyle = view.shotPower > 0.75 ? '#ff5a3c' : '#ffd23f';
    ctx.beginPath(); ctx.roundRect(bx, by, bw * view.shotPower, 14, 7); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHOT POWER', W / 2, by - 8);
  }

  if (view.phase === 'menu') {
    drawHint(ctx, W, H, 'Click KICK OFF or press Enter — the crowd is waiting.');
    return { button: drawMenu(ctx, W, H), scale, ox, oy };
  }
  if (view.phase === 'countdown') {
    drawCountdown(ctx, W, H, view.countdown);
    return { button: null, scale, ox, oy };
  }
  if (view.phase === 'goal') {
    drawGoalBanner(ctx, W, H, view.goalScorer, view.score);
    return { button: null, scale, ox, oy };
  }
  if (view.phase === 'end') {
    return { button: drawFullTime(ctx, W, H, view.score), scale, ox, oy };
  }
  drawHint(ctx, W, H, 'WASD move · Shift sprint · Space shoot (hold to charge) · X pass · click pitch to aim a shot');
  return { button: null, scale, ox, oy };
}

// Convert a canvas pixel back into pitch coordinates (for mouse aiming).
export function canvasToPitch(px, py, view) {
  const { scale, ox, oy } = view;
  return { x: (px - ox) / scale, y: (py - oy) / scale };
}
