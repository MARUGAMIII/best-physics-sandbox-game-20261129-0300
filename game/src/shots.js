// Tumbleworks: deterministic screenshot staging.
// One job: when the page opens with ?shot=<name>&seed=<n>, build one fixed
// scene, run the physics a fixed number of steps, then freeze it, so a
// headless screenshot is the same render every time. Normal play ignores it.

import { MATERIALS } from './config.js';
import { PhysicsWorld, explode, makeBox, makeCircle } from './physics.js';
import { buildFreePlay } from './world.js';
import { mulberry32, range } from './random.js';

const SHOT_STEPS = {
  cover: 150,    // 1.25 s: the tower is mid-collapse, balls in the air
  bridge: 90,    // the wheel is mid-bridge, rolling toward the flag
  basket: 170,   // balls arcing down toward the basket
  sandbox: 240,  // free play, two seconds in: everything tumbling
};

export function parseShot() {
  const q = new URLSearchParams(window.location.search);
  const shot = q.get('shot');
  if (!shot) return null;
  return { name: shot, seed: Number(q.get('seed') || 1) };
}

export function stageShot(game, shot) {
  const rng = mulberry32(shot.seed * 7919 + 13);
  const dt = 1 / 120;
  const steps = SHOT_STEPS[shot.name] ?? 150;

  if (shot.name === 'bridge') {
    game.startMission('bridge', { silent: true });
  } else if (shot.name === 'basket') {
    game.startMission('basket', { silent: true });
  } else {
    game.world = new PhysicsWorld();
    buildFreePlay(game.world, shot.seed);
  }
  const world = game.world;

  if (shot.name === 'bridge') {
    // The player's bridge, already built: planks pinned across the gap so the
    // shot shows the crossing itself, wheel mid-bridge and rolling.
    const planks = [
      [500, 545, 0.10], [610, 552, -0.05], [720, 548, 0.07], [800, 545, -0.08],
    ];
    for (const [x, y, a] of planks) {
      world.add(makeBox(x, y, 150, 16, MATERIALS.wood, { angle: a, isStatic: true }));
    }
    const wheel = makeCircle(640, 505, 30, MATERIALS.steel);
    wheel.isWheel = true;
    wheel.vx = 320;
    world.add(wheel);
  } else if (shot.name === 'basket') {
    // One ball already scored, resting in the basket; two more arcing in.
    world.add(makeCircle(1075, 720, 24, MATERIALS.rubber));
    for (let i = 0; i < 2; i++) {
      const b = makeCircle(range(rng, 620, 760), range(rng, 150, 260), 24, MATERIALS.rubber);
      b.vx = range(rng, 260, 340);
      world.add(b);
    }
    world.add(makeCircle(820, 160, 26, MATERIALS.glass));
  } else if (shot.name === 'sandbox') {
    explode(world.bodies, 640, 500, 420, 900);
    for (let i = 0; i < 4; i++) {
      world.add(makeCircle(range(rng, 300, 980), range(rng, 80, 220), range(rng, 18, 30),
        i % 2 ? MATERIALS.rubber : MATERIALS.glass));
    }
  } else {
    // cover: the free-play tower, hit by a blast as the shot begins.
    explode(world.bodies, 240, 560, 300, 1100);
    const b = makeCircle(520, 180, 28, MATERIALS.rubber);
    b.vx = -260;
    world.add(b);
  }

  for (let i = 0; i < steps; i++) world.step(dt, game.gravityScale);
  // Drain impacts so the frozen frame renders no fresh particles.
  world.impacts.length = 0;
  game.paused = true;
  // The pause button still says "Pause" unless told otherwise; keep its
  // label in sync with the frozen state so staged shots read correctly.
  document.getElementById('pauseBtn').textContent = '▶ Resume';
  game.banner = null;
  return true;
}
