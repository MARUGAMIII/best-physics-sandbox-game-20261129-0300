// Tumbleworks: a small impulse-based 2D rigid-body engine.
// One job: circles and convex polygons, gravity, SAT collision, friction and
// restitution. No library, no network: every number here is ours.
//
// Bodies are plain objects: { shape:'circle'|'poly', x, y, angle, vx, vy,
// av, invMass, inertia, invInertia, restitution, friction, material,
// isStatic, radius | verts (local), sleep-ish damping via WORLD }.

import { WORLD } from './config.js';

export function makeCircle(x, y, radius, material, opts = {}) {
  const density = material.density;
  const mass = density * Math.PI * radius * radius / 1000;
  return {
    shape: 'circle', x, y, angle: 0, vx: 0, vy: 0, av: 0,
    radius, material,
    invMass: opts.isStatic ? 0 : 1 / mass,
    inertia: 0.5 * mass * radius * radius,
    invInertia: opts.isStatic ? 0 : 1 / (0.5 * mass * radius * radius),
    restitution: material.restitution, friction: material.friction,
    isStatic: !!opts.isStatic, isBalloon: !!opts.isBalloon,
    id: opts.id ?? 0, born: opts.born ?? 0,
  };
}

export function makeBox(x, y, w, h, material, opts = {}) {
  const density = material.density;
  const mass = density * w * h / 1000;
  const hw = w / 2, hh = h / 2;
  return {
    shape: 'poly', x, y, angle: opts.angle ?? 0, vx: 0, vy: 0, av: 0,
    verts: [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]],
    w, h, material,
    invMass: opts.isStatic ? 0 : 1 / mass,
    inertia: mass * (w * w + h * h) / 12,
    invInertia: opts.isStatic ? 0 : 12 / (mass * (w * w + h * h)),
    restitution: material.restitution, friction: material.friction,
    isStatic: !!opts.isStatic,
    id: opts.id ?? 0, born: opts.born ?? 0,
  };
}

// World-space vertices of a polygon body.
export function worldVerts(body) {
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  return body.verts.map(([lx, ly]) => [body.x + lx * c - ly * s, body.y + lx * s + ly * c]);
}

function dot(ax, ay, bx, by) { return ax * bx + ay * by; }

// Support point of a polygon in direction (dx, dy).
function support(verts, dx, dy) {
  let best = verts[0], bestD = -Infinity;
  for (const v of verts) {
    const d = dot(v[0], v[1], dx, dy);
    if (d > bestD) { bestD = d; best = v; }
  }
  return best;
}

// --- Collision tests. Each returns { nx, ny, depth, px, py } or null. ---

function collideCircleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const rr = a.radius + b.radius;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr || d2 === 0) return null;
  const d = Math.sqrt(d2);
  return { nx: dx / d, ny: dy / d, depth: rr - d, px: a.x + (dx / d) * a.radius, py: a.y + (dy / d) * a.radius };
}

function collideCirclePoly(circle, poly) {
  const verts = worldVerts(poly);
  // Closest point on the polygon to the circle centre.
  let closest = null, bestD2 = Infinity;
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i], q = verts[(i + 1) % verts.length];
    const ex = q[0] - p[0], ey = q[1] - p[1];
    const len2 = ex * ex + ey * ey;
    let t = len2 === 0 ? 0 : ((circle.x - p[0]) * ex + (circle.y - p[1]) * ey) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = p[0] + ex * t, cy = p[1] + ey * t;
    const d2 = (circle.x - cx) * (circle.x - cx) + (circle.y - cy) * (circle.y - cy);
    if (d2 < bestD2) { bestD2 = d2; closest = [cx, cy]; }
  }
  if (bestD2 >= circle.radius * circle.radius) return null;
  let nx = circle.x - closest[0], ny = circle.y - closest[1];
  let d = Math.sqrt(bestD2);
  if (d < 0.001) {
    // Centre inside the polygon: push out along the smallest face axis.
    let minDepth = Infinity, ax = 0, ay = 0;
    for (let i = 0; i < verts.length; i++) {
      const p = verts[i], q = verts[(i + 1) % verts.length];
      let ex = q[0] - p[0], ey = q[1] - p[1];
      const len = Math.hypot(ex, ey) || 1;
      ex /= len; ey /= len;
      const ox = -ey, oy = ex; // outward normal candidate
      const dist = (circle.x - p[0]) * ox + (circle.y - p[1]) * oy;
      if (dist < minDepth) { minDepth = dist; ax = ox; ay = oy; }
    }
    // (-ey, ex) is the INWARD normal for this vertex winding, so negate it
    // to get the outward push direction.
    return { nx: -ax, ny: -ay, depth: circle.radius + minDepth, px: circle.x, py: circle.y };
  }
  nx /= d; ny /= d;
  return { nx, ny, depth: circle.radius - d, px: closest[0], py: closest[1] };
}

function projectVerts(verts, ax, ay) {
  let min = Infinity, max = -Infinity;
  for (const v of verts) {
    const d = dot(v[0], v[1], ax, ay);
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

function collidePolyPoly(a, b) {
  const va = worldVerts(a), vb = worldVerts(b);
  let minOverlap = Infinity, axisX = 0, axisY = 0;
  const axes = [];
  for (const verts of [va, vb]) {
    for (let i = 0; i < verts.length; i++) {
      const p = verts[i], q = verts[(i + 1) % verts.length];
      let ex = q[0] - p[0], ey = q[1] - p[1];
      const len = Math.hypot(ex, ey) || 1;
      axes.push([-ey / len, ex / len]);
    }
  }
  for (const [ax, ay] of axes) {
    const [minA, maxA] = projectVerts(va, ax, ay);
    const [minB, maxB] = projectVerts(vb, ax, ay);
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      // Normal must point from A to B.
      const cx = b.x - a.x, cy = b.y - a.y;
      const sign = dot(cx, cy, ax, ay) < 0 ? -1 : 1;
      axisX = ax * sign; axisY = ay * sign;
    }
  }
  // Contact point: midpoint of the deepest support points on each body.
  const sa = support(va, axisX, axisY);
  const sb = support(vb, -axisX, -axisY);
  return {
    nx: axisX, ny: axisY, depth: minOverlap,
    px: (sa[0] + sb[0]) / 2, py: (sa[1] + sb[1]) / 2,
  };
}

export function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return collideCircleCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'poly') {
    const c = collideCirclePoly(a, b);
    return c ? { nx: -c.nx, ny: -c.ny, depth: c.depth, px: c.px, py: c.py } : null;
  }
  if (a.shape === 'poly' && b.shape === 'circle') return collideCirclePoly(b, a);
  return collidePolyPoly(a, b);
}

// --- Solver ---

function applyImpulse(a, b, contact) {
  const { nx, ny, depth, px, py } = contact;
  const totalInv = a.invMass + b.invMass;
  if (totalInv === 0) return 0;
  // Positional correction (split by inverse mass, 80% of the overlap).
  const correction = Math.max(depth - 0.5, 0) * 0.8 / totalInv;
  a.x -= nx * correction * a.invMass;
  a.y -= ny * correction * a.invMass;
  b.x += nx * correction * b.invMass;
  b.y += ny * correction * b.invMass;

  const rax = px - a.x, ray = py - a.y;
  const rbx = px - b.x, rby = py - b.y;
  const vaX = a.vx - a.av * ray, vaY = a.vy + a.av * rax;
  const vbX = b.vx - b.av * rby, vbY = b.vy + b.av * rbx;
  const rvx = vbX - vaX, rvy = vbY - vaY;
  const vn = rvx * nx + rvy * ny;
  if (vn > 0) return 0; // separating already
  const restitution = Math.min(a.restitution, b.restitution);
  const e = vn < -WORLD.restVelocity ? restitution : 0;
  const raCn = rax * ny - ray * nx;
  const rbCn = rbx * ny - rby * nx;
  const kn = totalInv + a.invInertia * raCn * raCn + b.invInertia * rbCn * rbCn;
  const jn = -(1 + e) * vn / kn;
  const ix = jn * nx, iy = jn * ny;
  a.vx -= ix * a.invMass; a.vy -= iy * a.invMass;
  a.av -= a.invInertia * (rax * iy - ray * ix);
  b.vx += ix * b.invMass; b.vy += iy * b.invMass;
  b.av += b.invInertia * (rbx * iy - rby * ix);

  // Friction, clamped by Coulomb's law.
  const tx = -ny, ty = nx;
  const vt = rvx * tx + rvy * ty;
  const raCt = rax * ty - ray * tx;
  const rbCt = rbx * ty - rby * tx;
  const kt = totalInv + a.invInertia * raCt * raCt + b.invInertia * rbCt * rbCt;
  const mu = Math.sqrt(a.friction * b.friction);
  let jt = -vt / kt;
  jt = Math.max(-jn * mu, Math.min(jn * mu, jt));
  const fx = jt * tx, fy = jt * ty;
  a.vx -= fx * a.invMass; a.vy -= fy * a.invMass;
  a.av -= a.invInertia * (rax * fy - ray * fx);
  b.vx += fx * b.invMass; b.vy += fy * b.invMass;
  b.av += b.invInertia * (rbx * fy - rby * fx);
  return Math.abs(jn);
}

// A radial blast: shove everything nearby away from (x, y).
export function explode(bodies, x, y, radius, power) {
  let hit = 0;
  for (const b of bodies) {
    if (b.isStatic) continue;
    const dx = b.x - x, dy = b.y - y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > radius) continue;
    const fall = 1 - d / radius;
    const imp = power * fall;
    b.vx += (dx / d) * imp;
    b.vy += (dy / d) * imp - imp * 0.35;
    b.av += (dx > 0 ? 1 : -1) * imp * 0.004 * fall;
    hit++;
  }
  return hit;
}

export class PhysicsWorld {
  constructor() {
    this.bodies = [];
    this.time = 0;
    this.nextId = 1;
    this.impacts = []; // {x, y, strength} for particles + sound, drained by the game
  }

  add(body) {
    if (this.bodies.length >= WORLD.maxBodies) this.bodies.shift();
    body.id = this.nextId++;
    body.born = this.time;
    this.bodies.push(body);
    return body;
  }

  remove(body) {
    const i = this.bodies.indexOf(body);
    if (i >= 0) this.bodies.splice(i, 1);
  }

  clearDynamic() {
    this.bodies = this.bodies.filter((b) => b.isStatic);
  }

  bodyAt(x, y) {
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      if (b.isStatic) continue;
      if (b.shape === 'circle') {
        if (Math.hypot(x - b.x, y - b.y) <= b.radius + 6) return b;
      } else {
        const verts = worldVerts(b);
        let inside = true;
        for (let j = 0; j < verts.length; j++) {
          const p = verts[j], q = verts[(j + 1) % verts.length];
          if ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]) < 0) { inside = false; break; }
        }
        if (inside) return b;
      }
    }
    return null;
  }

  step(dt, gravityScale = 1) {
    const g = WORLD.gravity * gravityScale;
    for (const b of this.bodies) {
      if (b.isStatic) continue;
      if (b.isBalloon) {
        // Buoyancy beats gravity: balloons rise, gently.
        b.vy -= g * 1.35 * dt;
        b.vy = Math.max(b.vy, -160);
        b.vx *= 1 - 0.4 * dt;
      } else {
        b.vy += g * dt;
      }
      const drag = 1 - WORLD.airDrag * dt;
      b.vx *= drag;
      b.vy *= drag;
      b.av *= 1 - WORLD.angularDrag * dt;
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > WORLD.maxSpeed) {
        b.vx *= WORLD.maxSpeed / sp;
        b.vy *= WORLD.maxSpeed / sp;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.av * dt;
      // Soft walls: the arena is a box, the floor is the ground.
      if (b.shape === 'circle') {
        if (b.x < b.radius) { b.x = b.radius; b.vx = Math.abs(b.vx) * b.restitution; }
        if (b.x > WORLD.width - b.radius) { b.x = WORLD.width - b.radius; b.vx = -Math.abs(b.vx) * b.restitution; }
        if (b.y > WORLD.height - b.radius) {
          b.y = WORLD.height - b.radius;
          if (Math.abs(b.vy) > 60) this.impacts.push({ x: b.x, y: WORLD.height - b.radius, strength: Math.abs(b.vy) });
          b.vy = -Math.abs(b.vy) * b.restitution;
          if (Math.abs(b.vy) < 20) b.vy = 0;
        }
        if (b.y < b.radius) { b.y = b.radius; b.vy = Math.abs(b.vy) * b.restitution; }
      }
    }
    // Narrow phase, two solver passes for stabler stacks.
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.bodies.length; i++) {
        for (let j = i + 1; j < this.bodies.length; j++) {
          const a = this.bodies[i], b = this.bodies[j];
          if (a.isStatic && b.isStatic) continue;
          const contact = collide(a, b);
          if (!contact) continue;
          const impulse = applyImpulse(a, b, contact);
          if (pass === 0 && impulse > 260) {
            this.impacts.push({ x: contact.px, y: contact.py, strength: impulse });
          }
        }
      }
    }
    this.time += dt;
  }
}
