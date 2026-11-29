// Tumbleworks: world constants, materials and mission definitions.
// One job: every tunable number lives here, so the engine never hard-codes a feel.

export const WORLD = {
  width: 1280,
  height: 800,
  gravity: 1500,          // px / s^2, chunky arcade gravity
  stepHz: 120,            // fixed physics steps per second
  maxBodies: 140,         // cap keeps the O(n^2) broadphase cheap
  airDrag: 0.12,          // per-second velocity damping
  angularDrag: 0.35,
  restVelocity: 24,       // impacts slower than this get no bounce (settles stacks)
  maxSpeed: 2400,
};

// Materials: density, bounciness, friction and the look the renderer paints.
export const MATERIALS = {
  wood:   { density: 0.9,  restitution: 0.25, friction: 0.55, fill: '#b07a3e', edge: '#7d5222', label: 'Wood' },
  steel:  { density: 2.4,  restitution: 0.12, friction: 0.35, fill: '#8b98a8', edge: '#5a6675', label: 'Steel' },
  rubber: { density: 0.7,  restitution: 0.82, friction: 0.9,  fill: '#e4572e', edge: '#a83218', label: 'Rubber' },
  stone:  { density: 3.2,  restitution: 0.05, friction: 0.8,  fill: '#9a938a', edge: '#6d675f', label: 'Stone' },
  glass:  { density: 1.1,  restitution: 0.4,  friction: 0.2,  fill: '#a8d8e8', edge: '#6fa8bc', label: 'Glass' },
  balloon:{ density: 0.08, restitution: 0.5,  friction: 0.4,  fill: '#f2c14e', edge: '#c8931f', label: 'Balloon' },
};

// Spawnable tools in the toolbar, in display order.
export const TOOLS = [
  { id: 'ball',    kind: 'ball',    material: 'rubber', size: 26, key: '1', name: 'Bouncy Ball', hint: 'Click to drop a rubber ball' },
  { id: 'crate',   kind: 'box',     material: 'wood',   size: 46, key: '2', name: 'Wood Crate',  hint: 'Click to drop a wooden crate' },
  { id: 'plank',   kind: 'plank',   material: 'wood',   size: 110, key: '3', name: 'Plank',      hint: 'Click to drop a plank (drag to aim it)' },
  { id: 'wheel',   kind: 'wheel',   material: 'steel',  size: 30, key: '4', name: 'Steel Wheel', hint: 'Click to drop a heavy rolling wheel' },
  { id: 'boulder', kind: 'ball',    material: 'stone',  size: 40, key: '5', name: 'Boulder',     hint: 'Click to drop a heavy boulder' },
  { id: 'balloon', kind: 'balloon', material: 'balloon',size: 30, key: '6', name: 'Balloon',     hint: 'Click to release a floating balloon' },
  { id: 'bomb',    kind: 'bomb',    material: 'rubber', size: 90, key: '7', name: 'Boom Bomb',   hint: 'Click to detonate a blast' },
  { id: 'grab',    kind: 'grab',    material: 'wood',   size: 0,  key: '8', name: 'Grab',        hint: 'Drag bodies around with a spring' },
  { id: 'erase',   kind: 'erase',   material: 'wood',   size: 0,  key: '9', name: 'Eraser',      hint: 'Click a body to remove it' },
];

// The three scored missions. Each is a preset scene plus a win rule.
export const MISSIONS = [
  {
    id: 'tower', name: 'Tower Topple', icon: '🏗',
    goal: 'Knock crates off the platform. 5 balls, most crates down wins.',
    balls: 5, stars: [4, 8, 12],
  },
  {
    id: 'bridge', name: 'Bridge Run', icon: '🌉',
    goal: 'Span the gap with planks, then roll the wheel across to the flag.',
    balls: 0, stars: [1, 1, 1],
  },
  {
    id: 'basket', name: 'Basket Blitz', icon: '🏀',
    goal: 'Drop 5 balls into the basket. Every ball in scores a star point.',
    balls: 5, stars: [2, 3, 5],
  },
];
