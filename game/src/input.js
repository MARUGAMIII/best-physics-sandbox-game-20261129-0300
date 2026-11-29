// Tumbleworks: mouse, touch and keyboard input.
// One job: turn pointer gestures into spawns, grabs and bombs, and keep the
// toolbar's state in sync with what the player sees.

import { MATERIALS, TOOLS } from './config.js';
import { explode, makeBox, makeCircle } from './physics.js';

export class InputHandler {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.pointer = { x: 0, y: 0, down: false, startX: 0, startY: 0 };
    this.grabbed = null;      // body held by the spring
    this.grabPoint = null;    // {x, y} in canvas space where the spring pulls
    this.plankAim = null;     // drag vector while aiming a plank
    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  toWorld(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (this.canvas.width / rect.width),
      y: (e.clientY - rect.top) * (this.canvas.height / rect.height),
    };
  }

  onDown(e) {
    const p = this.toWorld(e);
    this.pointer = { x: p.x, y: p.y, down: true, startX: p.x, startY: p.y };
    this.game.sound.ensure();
    const tool = this.game.tool;
    if (tool.kind === 'grab') {
      const body = this.game.world.bodyAt(p.x, p.y);
      if (body) {
        this.grabbed = body;
        this.grabPoint = { x: p.x, y: p.y };
      }
      return;
    }
    if (tool.kind === 'erase') {
      const body = this.game.world.bodyAt(p.x, p.y);
      if (body) {
        this.game.world.remove(body);
        this.game.renderer.burst(p.x, p.y, 10, '#b0b8c4', 180);
        this.game.sound.pop();
      }
      return;
    }
    if (tool.kind === 'bomb') {
      const hit = explode(this.game.world.bodies, p.x, p.y, 260, 1500);
      this.game.renderer.blast(p.x, p.y);
      this.game.sound.boom();
      this.game.registerBlast(hit);
      return;
    }
    if (tool.kind === 'plank') {
      // Drag to aim: release sets the plank's angle.
      this.plankAim = { x: p.x, y: p.y };
      return;
    }
    this.spawnAt(tool, p.x, p.y, 0);
  }

  onMove(e) {
    const p = this.toWorld(e);
    this.pointer.x = p.x; this.pointer.y = p.y;
    if (this.grabbed && this.grabPoint) {
      this.grabPoint.x = p.x; this.grabPoint.y = p.y;
    }
    if (this.plankAim) this.plankAim = { x: p.x, y: p.y };
  }

  onUp(e) {
    const p = this.toWorld(e);
    this.pointer.down = false;
    if (this.plankAim) {
      const dx = p.x - this.plankAim.x, dy = p.y - this.plankAim.y;
      const angle = Math.atan2(dy, dx);
      const tool = this.game.tool;
      this.spawnAt(tool, this.plankAim.x, this.plankAim.y, Math.abs(dx) + Math.abs(dy) > 12 ? angle : 0);
      this.plankAim = null;
    }
    this.grabbed = null;
    this.grabPoint = null;
  }

  onKey(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    const tool = TOOLS.find((t) => t.key === e.key);
    if (tool) { this.game.setTool(tool.id); return; }
    if (e.key === ' ' || e.key.toLowerCase() === 'p') { e.preventDefault(); this.game.togglePause(); }
    if (e.key.toLowerCase() === 'c') this.game.clearDynamic();
    if (e.key.toLowerCase() === 'r') this.game.restartMission();
    if (e.key.toLowerCase() === 'm') this.game.toggleSound();
  }

  spawnAt(tool, x, y, angle) {
    const world = this.game.world;
    const mat = MATERIALS[tool.material];
    let body = null;
    if (tool.kind === 'ball') body = makeCircle(x, y, tool.size, mat);
    else if (tool.kind === 'balloon') body = makeCircle(x, y, tool.size, mat, { isBalloon: true });
    else if (tool.kind === 'wheel') {
      body = makeCircle(x, y, tool.size, mat);
      body.isWheel = true;
    } else if (tool.kind === 'box') body = makeBox(x, y, tool.size, tool.size, mat, { angle });
    else if (tool.kind === 'plank') body = makeBox(x, y, tool.size * 2, 16, mat, { angle });
    if (!body) return;
    world.add(body);
    this.game.renderer.burst(x, y, 6, mat.fill, 120);
    this.game.sound.pop();
    this.game.registerSpawn(tool.id);
  }

  // The grab spring: a soft constraint pulling the held body to the pointer.
  applyGrab(dt) {
    if (!this.grabbed || !this.grabPoint) return;
    const b = this.grabbed;
    if (b.isStatic) { this.grabbed = null; return; }
    const k = 0.045, damp = 0.86;
    const fx = (this.grabPoint.x - b.x) * k;
    const fy = (this.grabPoint.y - b.y) * k;
    b.vx = b.vx * damp + fx * 60 * dt * 60;
    b.vy = b.vy * damp + fy * 60 * dt * 60;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 1800) { b.vx *= 1800 / sp; b.vy *= 1800 / sp; }
  }

  ghost() {
    const tool = this.game.tool;
    if (this.pointer.down || !this.pointer.x) return null;
    if (tool.kind === 'grab' || tool.kind === 'erase' || tool.kind === 'bomb') return null;
    const mat = MATERIALS[tool.material];
    let angle = 0;
    if (this.plankAim) {
      angle = Math.atan2(this.pointer.y - this.plankAim.y, this.pointer.x - this.plankAim.x);
      return { x: this.plankAim.x, y: this.plankAim.y, angle, shape: 'plank', size: tool.size, color: mat.fill };
    }
    return {
      x: this.pointer.x, y: this.pointer.y, angle,
      shape: tool.kind === 'plank' ? 'plank' : tool.kind === 'box' ? 'box' : 'circle',
      size: tool.size, color: mat.fill,
    };
  }
}
