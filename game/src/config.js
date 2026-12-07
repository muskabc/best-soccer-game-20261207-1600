// Pocket Strikers — shared constants: pitch geometry, teams, match rules.
// Every number here is a tuning choice for a fast 5-a-side arcade match.

export const PITCH = {
  // Logical pitch size in world units; the renderer scales it to the canvas.
  width: 960,
  height: 600,
  margin: 36,          // grass border around the white lines
  goalWidth: 150,      // mouth of each goal
  goalDepth: 30,       // how deep the net box is
  boxWidth: 130,       // penalty box depth from the goal line
  boxHeight: 300,      // penalty box height
  arcRadius: 90,       // centre circle radius
};

export const TEAMS = {
  home: {
    key: 'home',
    name: 'CRIMSON COMETS',
    short: 'COM',
    kit: '#e63b3b',
    trim: '#ffd23f',
    socks: '#7a1010',
    attackDir: 1,      // attacks the right-hand goal
  },
  away: {
    key: 'away',
    name: 'AZURE ARROWS',
    short: 'ARR',
    kit: '#2f7fe0',
    trim: '#9fd8ff',
    socks: '#0d2f66',
    attackDir: -1,     // attacks the left-hand goal
  },
};

export const MATCH = {
  durationSec: 120,    // two-minute match
  playersPerTeam: 5,   // 1 keeper + 4 outfield
  ballRadius: 9,
  playerRadius: 15,
  baseSpeed: 235,      // world units per second
  sprintSpeed: 330,
  sprintDrain: 34,     // stamina per second while sprinting
  sprintRegen: 22,     // stamina per second while resting
  shootPower: 700,
  passPower: 420,
  ballFriction: 0.985, // per-frame decay at 60fps, scaled by dt
  kickoffCountdownSec: 3,
  goalCelebrateSec: 2.6,
};

// Formation slots as fractions of the pitch (x along the pitch, y across it),
// given for a team attacking to the right; the away team mirrors them.
export const FORMATION = [
  { role: 'keeper', x: 0.06, y: 0.50 },
  { role: 'defender', x: 0.28, y: 0.22 },
  { role: 'defender', x: 0.28, y: 0.78 },
  { role: 'midfield', x: 0.52, y: 0.38 },
  { role: 'forward', x: 0.68, y: 0.62 },
];

export const CONTROLS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  shoot: ['Space'],
  pass: ['KeyX'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  start: ['Enter'],
};
