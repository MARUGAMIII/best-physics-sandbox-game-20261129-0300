// Tumbleworks: everything the player sees.
// One job: paint the sky, the arena, every body with its material's look,
// particles, blasts and the drag ghost. No game logic lives here.

import { WORLD } from './config.js';
import { worldVerts } from './physics.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];   // {x,y,vx,vy,life,maxLife,size,color}
    this.flashes = [];     // {x,y,r,life}
    this.shake = 0;
    this.clouds = [];
    for (let i = 0; i < 6; i++) {
      this.clouds.push({ x: (i * 227) % WORLD.width, y: 40 + (i * 53) % 130, s: 0.7 + (i % 3) * 0.35, v: 4 + i * 1.5 });
    }
  }

  burst(x, y, count, color, speed = 260) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
        life: 0, maxLife: 0.4 + Math.random() * 0.5,
        size: 2 + Math.random() * 4, color,
      });
    }
  }

  dust(x, y, strength) {
    const n = Math.min(10, Math.floor(strength / 120));
    this.burst(x, y, n, '#cbb9a0', 140);
  }

  blast(x, y) {
    this.flashes.push({ x, y, r: 12, life: 0, maxLife: 0.35 });
    this.burst(x, y, 42, '#ff9d2e', 520);
    this.burst(x, y, 24, '#5a5a5a', 300);
    this.shake = 14;
  }

  draw(world, ui) {
    const ctx = this.ctx;
    const dt = 1 / 60;
    ctx.save();
    if (this.shake > 0.3) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.shake *= 0.88;
    } else this.shake = 0;

    this.drawSky(ctx, ui.time);
    this.drawHills(ctx);
    this.drawGrid(ctx);
    for (const b of world.bodies) this.drawBody(ctx, b);
    this.drawParticles(ctx, dt);
    this.drawFlashes(ctx, dt);
    if (ui.ghost) this.drawGhost(ctx, ui.ghost);
    if (ui.dragLine) this.drawDragLine(ctx, ui.dragLine);
    if (ui.banner) this.drawBanner(ctx, ui.banner);
    ctx.restore();
  }

  drawSky(ctx, time) {
    const g = ctx.createLinearGradient(0, 0, 0, WORLD.height);
    g.addColorStop(0, '#7ec8f2');
    g.addColorStop(0.55, '#a8dcf5');
    g.addColorStop(1, '#ffe9b8');
    ctx.fillStyle = g;
    ctx.fillRect(-20, -20, WORLD.width + 40, WORLD.height + 40);
    // Sun.
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(1120, 90, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,217,77,0.35)';
    ctx.beginPath(); ctx.arc(1120, 90, 62, 0, Math.PI * 2); ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const c of this.clouds) {
      const x = (c.x + time * c.v) % (WORLD.width + 200) - 100;
      ctx.beginPath();
      ctx.ellipse(x, c.y, 52 * c.s, 20 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 34 * c.s, c.y + 6, 36 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(x - 34 * c.s, c.y + 6, 34 * c.s, 15 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawHills(ctx) {
    ctx.fillStyle = '#8fc98a';
    ctx.beginPath();
    ctx.moveTo(0, WORLD.height);
    ctx.bezierCurveTo(220, 660, 420, 700, 640, 690);
    ctx.bezierCurveTo(860, 680, 1060, 700, WORLD.width, 660);
    ctx.lineTo(WORLD.width, WORLD.height);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7ab873';
    ctx.beginPath();
    ctx.moveTo(0, WORLD.height);
    ctx.bezierCurveTo(300, 730, 700, 740, WORLD.width, 720);
    ctx.lineTo(WORLD.width, WORLD.height);
    ctx.closePath(); ctx.fill();
  }

  drawGrid(ctx) {
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= WORLD.width; x += 80) { ctx.moveTo(x, 0); ctx.lineTo(x, WORLD.height); }
    for (let y = 0; y <= WORLD.height; y += 80) { ctx.moveTo(0, y); ctx.lineTo(WORLD.width, y); }
    ctx.stroke();
  }

  drawBody(ctx, b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    const m = b.material;
    ctx.fillStyle = m.fill;
    ctx.strokeStyle = m.edge;
    ctx.lineWidth = 3;
    if (b.shape === 'circle') {
      const r = b.radius;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (b.isBalloon) {
        // Balloon: shiny highlight, knot and a string.
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.4, r * 0.28, r * 0.18, -0.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = m.edge;
        ctx.beginPath(); ctx.moveTo(-6, r); ctx.lineTo(6, r); ctx.lineTo(0, r + 9); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#8a7a5a'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, r + 9); ctx.quadraticCurveTo(8, r + 34, -4, r + 52); ctx.stroke();
      } else {
        // Spokes show spin: a wheel reads as rolling, a ball as tumbling.
        ctx.strokeStyle = 'rgba(0,0,0,0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(r * 0.85, 0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-r * 0.6, r * 0.6); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.35, r * 0.3, 0, Math.PI * 2); ctx.fill();
        if (b.isWheel) {
          ctx.strokeStyle = m.edge; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#3c4654';
          ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2); ctx.fill();
        }
      }
    } else {
      const verts = b.verts;
      ctx.beginPath();
      ctx.moveTo(verts[0][0], verts[0][1]);
      for (let i = 1; i < verts.length; i++) ctx.lineTo(verts[i][0], verts[i][1]);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // Material texture: wood grain, steel rivets, glass shine.
      if (b.material === MATERIALS_WOOD) {
        ctx.strokeStyle = 'rgba(90,55,15,0.5)'; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-b.w / 2 + 8, -b.h / 4); ctx.lineTo(b.w / 2 - 8, -b.h / 4);
        ctx.moveTo(-b.w / 2 + 8, b.h / 4); ctx.lineTo(b.w / 2 - 8, b.h / 4);
        ctx.stroke();
      } else if (b.material === MATERIALS_STEEL) {
        ctx.fillStyle = '#39424e';
        for (const [rx, ry] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          ctx.beginPath(); ctx.arc(rx * (b.w / 2 - 10), ry * (b.h / 2 - 8), 3, 0, Math.PI * 2); ctx.fill();
        }
      } else if (b.material === MATERIALS_GLASS) {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath(); ctx.moveTo(-b.w / 2 + 6, -b.h / 2 + 6);
        ctx.lineTo(-b.w / 2 + 18, -b.h / 2 + 6); ctx.lineTo(-b.w / 2 + 6, -b.h / 2 + 18);
        ctx.closePath(); ctx.fill();
      }
      if (b.isStatic && b.w > 200) {
        // Platforms get hazard chevrons so they read as built structures.
        ctx.fillStyle = 'rgba(255,200,60,0.85)';
        for (let x = -b.w / 2 + 14; x < b.w / 2 - 10; x += 34) {
          ctx.beginPath();
          ctx.moveTo(x, -b.h / 2 + 3); ctx.lineTo(x + 12, 0); ctx.lineTo(x, b.h / 2 - 3);
          ctx.lineTo(x + 7, b.h / 2 - 3); ctx.lineTo(x + 19, 0); ctx.lineTo(x + 7, -b.h / 2 + 3);
          ctx.closePath(); ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  drawParticles(ctx, dt) {
    this.particles = this.particles.filter((p) => {
      p.life += dt;
      if (p.life >= p.maxLife) return false;
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt;
      ctx.globalAlpha = 1 - p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      return true;
    });
    ctx.globalAlpha = 1;
  }

  drawFlashes(ctx, dt) {
    this.flashes = this.flashes.filter((f) => {
      f.life += dt;
      if (f.life >= f.maxLife) return false;
      const t = f.life / f.maxLife;
      ctx.globalAlpha = 0.8 * (1 - t);
      ctx.fillStyle = '#ffb347';
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r + t * 130, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      return true;
    });
  }

  drawGhost(ctx, ghost) {
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.translate(ghost.x, ghost.y);
    ctx.rotate(ghost.angle);
    ctx.fillStyle = ghost.color;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    if (ghost.shape === 'circle') {
      ctx.beginPath(); ctx.arc(0, 0, ghost.size, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      const w = ghost.shape === 'plank' ? ghost.size * 2 : ghost.size;
      const h = ghost.shape === 'plank' ? 16 : ghost.size;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeRect(-w / 2, -h / 2, w, h);
    }
    ctx.restore();
  }

  drawDragLine(ctx, line) {
    ctx.save();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(line.x1, line.y1); ctx.lineTo(line.x2, line.y2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(line.x1, line.y1, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  drawBanner(ctx, banner) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, banner.life * 3);
    ctx.fillStyle = 'rgba(20,30,45,0.82)';
    const w = 560, h = 64;
    ctx.beginPath(); ctx.roundRect((WORLD.width - w) / 2, 26, w, h, 14); ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(banner.text, WORLD.width / 2, 58);
    ctx.restore();
  }
}

// Material singletons for the renderer's texture branches (same objects as config).
import { MATERIALS } from './config.js';
const MATERIALS_WOOD = MATERIALS.wood;
const MATERIALS_STEEL = MATERIALS.steel;
const MATERIALS_GLASS = MATERIALS.glass;
