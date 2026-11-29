// Tumbleworks: scenes, presets and the three scored missions.
// One job: turn a mode name into bodies on the ground, and judge each
// mission's win rule. The engine never knows what a "mission" is.

import { MATERIALS, WORLD } from './config.js';
import { makeBox, makeCircle } from './physics.js';
import { mulberry32, range } from './random.js';

export function ground(world) {
  // Floor, side walls (as static boxes) and a couple of platforms.
  world.add(makeBox(WORLD.width / 2, WORLD.height + 30, WORLD.width + 200, 60, MATERIALS.stone, { isStatic: true }));
  world.add(makeBox(-30, WORLD.height / 2, 60, WORLD.height, MATERIALS.stone, { isStatic: true }));
  world.add(makeBox(WORLD.width + 30, WORLD.height / 2, 60, WORLD.height, MATERIALS.stone, { isStatic: true }));
}

export function platform(world, x, y, w) {
  return world.add(makeBox(x, y, w, 22, MATERIALS.steel, { isStatic: true }));
}

// A starter free-play scene: a crate tower, a ramp, a seesaw plank and a
// few loose balls, so the first screen already shows parts in motion.
export function buildFreePlay(world, seed = 7) {
  const rng = mulberry32(seed);
  ground(world);
  platform(world, 240, 640, 260);
  platform(world, 1040, 600, 260);
  // Crate tower on the left platform.
  const bx = 240, by = 640 - 11;
  for (let row = 0; row < 4; row++) {
    const n = 4 - row;
    for (let i = 0; i < n; i++) {
      world.add(makeBox(bx + (i - (n - 1) / 2) * 48, by - 24 - row * 48, 46, 46, MATERIALS.wood));
    }
  }
  // Ramp on the right platform.
  world.add(makeBox(1040, 560, 180, 20, MATERIALS.wood, { angle: -0.35, isStatic: true }));
  // Seesaw plank balanced on a steel peg, centre stage.
  world.add(makeCircle(640, 700, 16, MATERIALS.steel, { isStatic: true }));
  world.add(makeBox(640, 668, 220, 18, MATERIALS.wood, { angle: 0.06 }));
  // Loose balls scattered by the seeded RNG.
  for (let i = 0; i < 5; i++) {
    world.add(makeCircle(range(rng, 420, 860), range(rng, 120, 320), range(rng, 18, 30),
      i % 2 ? MATERIALS.rubber : MATERIALS.glass));
  }
  world.add(makeBox(880, 740, 90, 26, MATERIALS.steel, { angle: 0.2 }));
}

// --- Missions ---

function towerScene(world) {
  ground(world);
  platform(world, 300, 660, 420);
  const bx = 300;
  for (let row = 0; row < 5; row++) {
    const n = 5 - row;
    for (let i = 0; i < n; i++) {
      world.add(makeBox(bx + (i - (n - 1) / 2) * 48, 660 - 11 - 24 - row * 48, 46, 46,
        row % 2 ? MATERIALS.wood : MATERIALS.glass));
    }
  }
  // A heavy boulder on top, worth knocking down too.
  world.add(makeCircle(bx, 660 - 11 - 5 * 48 - 30, 30, MATERIALS.stone));
  return { crates: world.bodies.filter((b) => !b.isStatic).map((b) => ({ body: b, x0: b.x, y0: b.y })) };
}

function towerScore(state) {
  let down = 0;
  for (const c of state.crates) {
    if (Math.abs(c.body.x - c.x0) > 90 || c.body.y > 700) down++;
  }
  return down;
}

function bridgeScene(world) {
  ground(world);
  platform(world, 260, 560, 420);   // left ledge
  platform(world, 1020, 560, 420);  // right ledge, the flag lives here
  // The gap: 340 px of nothing between x=470 and x=810.
  // Flag pole + red flag on the right ledge, the finish line.
  world.add(makeBox(1020, 505, 8, 110, MATERIALS.steel, { isStatic: true }));
  world.add(makeBox(1044, 462, 44, 26, MATERIALS.rubber, { isStatic: true }));
  // A few spare planks lying flat on the left ledge for the player to reuse.
  for (let i = 0; i < 3; i++) {
    world.add(makeBox(200 + i * 30, 541 - i * 18, 130, 16, MATERIALS.wood));
  }
  return { flagX: 900 };
}

function basketScene(world) {
  ground(world);
  platform(world, 300, 620, 300);
  // Basket: a U of static steel at the right.
  world.add(makeBox(1010, 700, 24, 130, MATERIALS.steel, { isStatic: true }));
  world.add(makeBox(1140, 700, 24, 130, MATERIALS.steel, { isStatic: true }));
  world.add(makeBox(1075, 758, 154, 20, MATERIALS.steel, { isStatic: true }));
  // A high ledge on the left to drop balls from.
  platform(world, 300, 380, 320);
  return { basket: { x0: 1022, x1: 1128, yTop: 640 } };
}

export const MISSION_BUILDERS = {
  tower: towerScene,
  bridge: bridgeScene,
  basket: basketScene,
};

// Score a mission from the live world. Returns { score, done, detail }.
export function scoreMission(missionId, state, world) {
  if (missionId === 'tower') {
    const down = towerScore(state);
    return { score: down, done: down >= 12, detail: `${down} / ${state.crates.length} crates down` };
  }
  if (missionId === 'bridge') {
    const wheel = world.bodies.find((b) => b.isWheel);
    if (wheel && wheel.x > state.flagX && wheel.y < 560) {
      return { score: 1, done: true, detail: 'Wheel crossed the gap!' };
    }
    return { score: 0, done: false, detail: wheel ? 'Wheel is rolling…' : 'Roll a wheel across the gap' };
  }
  if (missionId === 'basket') {
    let inside = 0;
    for (const b of world.bodies) {
      if (b.isStatic || b.shape !== 'circle' || b.isBalloon) continue;
      if (b.x > state.basket.x0 && b.x < state.basket.x1 && b.y > state.basket.yTop && b.y < 760) inside++;
    }
    return { score: inside, done: inside >= 3, detail: `${inside} ball${inside === 1 ? '' : 's'} in the basket` };
  }
  return { score: 0, done: false, detail: '' };
}
