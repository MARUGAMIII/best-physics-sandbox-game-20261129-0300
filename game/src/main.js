// Tumbleworks: boot, the fixed-timestep loop and the HUD.
// One job: own the game object every other module talks to — mode, tool,
// mission state, score — and drive the frame loop. Physics lives in
// physics.js, scenes in world.js, drawing in render.js.

import { MISSIONS, TOOLS, WORLD } from './config.js';
import { PhysicsWorld } from './physics.js';
import { Renderer } from './render.js';
import { InputHandler } from './input.js';
import { SoundBank } from './audio.js';
import { MISSION_BUILDERS, buildFreePlay, scoreMission } from './world.js';
import { parseShot, stageShot } from './shots.js';

const $ = (id) => document.getElementById(id);

class Game {
  constructor() {
    this.canvas = $('game');
    this.canvas.width = WORLD.width;
    this.canvas.height = WORLD.height;
    this.world = new PhysicsWorld();
    this.renderer = new Renderer(this.canvas);
    this.sound = new SoundBank();
    this.input = new InputHandler(this.canvas, this);
    this.tool = TOOLS[0];
    this.mode = 'free';
    this.mission = null;
    this.missionState = null;
    this.missionScore = 0;
    this.missionDone = false;
    this.shotsLeft = 0;
    this.paused = false;
    this.slowMo = false;
    this.gravityScale = 1;
    this.banner = null;
    this.bannerUntil = 0;
    this.spawned = 0;
    this.blasts = 0;
    this.accumulator = 0;
    this.lastTime = 0;
    this.frameCount = 0;
    this.buildToolbar();
    this.buildMissions();
    this.bindChrome();
    buildFreePlay(this.world, 7);
    const shot = parseShot();
    if (shot) {
      stageShot(this, shot);
      this.updateHud();
      this.renderer.draw(this.world, this.uiState());
      return; // frozen frame: no loop, the screenshot is the render
    }
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  buildToolbar() {
    const bar = $('toolbar');
    bar.innerHTML = '';
    for (const tool of TOOLS) {
      const btn = document.createElement('button');
      btn.className = 'tool';
      btn.dataset.tool = tool.id;
      btn.title = `${tool.name} [${tool.key}] — ${tool.hint}`;
      btn.innerHTML = `<span class="tool-icon">${this.toolIcon(tool.id)}</span><span class="tool-name">${tool.name}</span><span class="tool-key">${tool.key}</span>`;
      btn.addEventListener('click', () => this.setTool(tool.id));
      bar.appendChild(btn);
    }
    this.setTool('ball');
  }

  toolIcon(id) {
    return { ball: '🔴', crate: '📦', plank: '🪵', wheel: '🛞', boulder: '🪨', balloon: '🎈', bomb: '💣', grab: '✋', erase: '🧽' }[id] || '•';
  }

  buildMissions() {
    const bar = $('missions');
    bar.innerHTML = '';
    const free = document.createElement('button');
    free.className = 'mission active';
    free.textContent = '🏖 Free Play';
    free.addEventListener('click', () => this.startFreePlay());
    bar.appendChild(free);
    for (const m of MISSIONS) {
      const btn = document.createElement('button');
      btn.className = 'mission';
      btn.dataset.mission = m.id;
      btn.textContent = `${m.icon} ${m.name}`;
      btn.title = m.goal;
      btn.addEventListener('click', () => this.startMission(m.id));
      bar.appendChild(btn);
    }
  }

  bindChrome() {
    $('pauseBtn').addEventListener('click', () => this.togglePause());
    $('clearBtn').addEventListener('click', () => this.clearDynamic());
    $('soundBtn').addEventListener('click', () => this.toggleSound());
    $('slowBtn').addEventListener('click', () => this.toggleSlowMo());
    $('gravity').addEventListener('input', (e) => {
      this.gravityScale = Number(e.target.value);
      $('gravityLabel').textContent = `${this.gravityScale.toFixed(1)}× gravity`;
    });
    $('helpBtn').addEventListener('click', () => {
      $('help').classList.toggle('open');
    });
  }

  setTool(id) {
    this.tool = TOOLS.find((t) => t.id === id) || TOOLS[0];
    document.querySelectorAll('.tool').forEach((el) => {
      el.classList.toggle('active', el.dataset.tool === this.tool.id);
    });
    $('hint').textContent = this.tool.hint;
  }

  startFreePlay() {
    this.mode = 'free';
    this.mission = null;
    this.missionState = null;
    this.missionScore = 0;
    this.missionDone = false;
    this.world = new PhysicsWorld();
    buildFreePlay(this.world, 7);
    this.markMissionButtons(null);
    this.showBanner('Free Play — build anything, break everything');
    this.updateHud();
  }

  startMission(id, opts = {}) {
    const def = MISSIONS.find((m) => m.id === id);
    if (!def) return;
    this.mode = 'mission';
    this.mission = def;
    this.missionDone = false;
    this.missionScore = 0;
    this.shotsLeft = def.balls;
    this.world = new PhysicsWorld();
    this.missionState = MISSION_BUILDERS[id](this.world);
    this.markMissionButtons(id);
    if (!opts.silent) this.showBanner(`${def.icon} ${def.name} — ${def.goal}`);
    this.updateHud();
  }

  restartMission() {
    if (this.mode === 'mission' && this.mission) this.startMission(this.mission.id);
    else this.startFreePlay();
  }

  markMissionButtons(id) {
    document.querySelectorAll('.mission').forEach((el) => {
      const active = (id === null && !el.dataset.mission) || el.dataset.mission === id;
      el.classList.toggle('active', active);
    });
  }

  clearDynamic() {
    this.world.clearDynamic();
    this.renderer.particles.length = 0;
    if (this.mode === 'mission' && this.mission) this.restartMission();
    this.updateHud();
  }

  togglePause() {
    this.paused = !this.paused;
    $('pauseBtn').textContent = this.paused ? '▶ Resume' : '⏸ Pause';
  }

  toggleSound() {
    this.sound.enabled = !this.sound.enabled;
    $('soundBtn').textContent = this.sound.enabled ? '🔊 Sound' : '🔇 Muted';
  }

  toggleSlowMo() {
    this.slowMo = !this.slowMo;
    $('slowBtn').classList.toggle('active', this.slowMo);
  }

  showBanner(text) {
    this.banner = { text, life: 0 };
    this.bannerUntil = performance.now() + 3600;
  }

  registerSpawn(toolId) {
    this.spawned++;
    if (this.mode === 'mission' && this.mission) {
      if (this.mission.id === 'bridge' && toolId === 'wheel') {
        // The wheel is the mission piece; nothing to count down.
      } else if (this.shotsLeft > 0) {
        this.shotsLeft--;
      }
    }
    this.updateHud();
  }

  registerBlast(hit) {
    this.blasts++;
    // A bomb is a throw like any other spawn: in a mission with a throw
    // limit it consumes one, so the limit cannot be bypassed with bombs.
    if (this.mode === 'mission' && this.mission && this.mission.balls > 0 && this.shotsLeft > 0) {
      this.shotsLeft--;
    }
    this.updateHud();
  }

  uiState() {
    return {
      time: this.world.time,
      ghost: this.input.ghost(),
      dragLine: this.input.grabbed && this.input.grabPoint
        ? { x1: this.input.grabbed.x, y1: this.input.grabbed.y, x2: this.input.grabPoint.x, y2: this.input.grabPoint.y }
        : null,
      banner: this.banner && performance.now() < this.bannerUntil ? this.banner : null,
    };
  }

  updateHud() {
    $('bodies').textContent = `${this.world.bodies.length} bodies`;
    $('spawned').textContent = `${this.spawned} spawned · ${this.blasts} blasts`;
    if (this.mode === 'mission' && this.mission) {
      const result = scoreMission(this.mission.id, this.missionState, this.world);
      this.missionScore = result.score;
      const stars = this.mission.stars;
      const starCount = result.score >= stars[2] ? 3 : result.score >= stars[1] ? 2 : result.score >= stars[0] ? 1 : 0;
      $('score').innerHTML = `${this.mission.icon} ${this.mission.name} — <b>${result.detail}</b> ${'★'.repeat(starCount)}${'☆'.repeat(3 - starCount)}`;
      if (result.done && !this.missionDone) {
        this.missionDone = true;
        this.showBanner(`🏆 ${this.mission.name} complete! Score ${result.score} — ${'★'.repeat(starCount)}`);
        this.sound.win();
      }
    } else {
      $('score').textContent = 'Free Play — no score, just chaos';
    }
    $('shots').textContent = this.mode === 'mission' && this.mission.balls
      ? `🎯 ${this.shotsLeft} throws left`
      : '';
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    if (!this.lastTime) this.lastTime = now;
    let frame = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    if (this.banner) this.banner.life += frame;
    if (!this.paused) {
      if (this.slowMo) frame *= 0.35;
      this.accumulator += frame;
      const dt = 1 / WORLD.stepHz;
      let steps = 0;
      while (this.accumulator >= dt && steps < 12) {
        this.input.applyGrab(dt);
        this.world.step(dt, this.gravityScale);
        this.accumulator -= dt;
        steps++;
      }
      // Impacts become dust and sound, then are drained.
      for (const hit of this.world.impacts) {
        if (hit.strength > 500) this.renderer.dust(hit.x, hit.y, hit.strength);
        this.sound.thud(hit.strength);
      }
      this.world.impacts.length = 0;
      if (this.mode === 'mission' && (this.frameCount++ % 15 === 0)) this.updateHud();
    }
    this.renderer.draw(this.world, this.uiState());
  }
}

new Game();
