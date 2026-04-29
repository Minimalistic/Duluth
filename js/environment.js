import { CONFIG } from './config.js';
import { randRange, randInt, TAU } from './math.js';

class Particle {
  constructor(type, w, h) {
    this.type = type;
    this.reset(w, h, true);
  }

  reset(w, h, initial = false) {
    this.x = randRange(0, w);
    this.y = randRange(0, h);

    if (this.type === 'mist') {
      this.size = randRange(20, 55);
      this.opacity = randRange(0.006, 0.018);
      this.vx = randRange(-0.06, 0.06);
      this.vy = randRange(-0.015, 0.015);
      this.phase = randRange(0, TAU);
    } else if (this.type === 'firefly') {
      this.y = randRange(h * 0.15, h * CONFIG.GROUND_LEVEL);
      this.size = randRange(2, 3.5);
      this.opacity = 0;
      this.vx = randRange(-0.25, 0.25);
      this.vy = randRange(-0.15, 0.15);
      this.phase = randRange(0, TAU);
      this.pulseSpeed = randRange(0.6, 1.8);
    } else if (this.type === 'spore') {
      this.y = initial ? randRange(h * 0.3, h) : h + 5;
      this.size = randRange(0.8, 2.2);
      this.opacity = randRange(0.08, 0.25);
      this.vx = randRange(-0.08, 0.08);
      this.vy = randRange(-0.25, -0.06);
      this.phase = randRange(0, TAU);
    }
  }

  update(dt, time, w, h) {
    this.x += this.vx * dt * 0.06;
    this.y += this.vy * dt * 0.06;

    if (this.type === 'mist') {
      this.x += Math.sin(time * 0.0002 + this.phase) * 0.02;
      if (this.x < -this.size) this.x = w + this.size;
      if (this.x > w + this.size) this.x = -this.size;
    } else if (this.type === 'firefly') {
      this.opacity = Math.max(0, Math.sin(time * 0.001 * this.pulseSpeed + this.phase)) * 0.7;
      this.x += Math.sin(time * 0.0004 + this.phase) * 0.08;
      this.y += Math.cos(time * 0.0006 + this.phase * 1.3) * 0.06;
      if (this.x < -10 || this.x > w + 10) this.reset(w, h);
    } else if (this.type === 'spore') {
      this.x += Math.sin(time * 0.0008 + this.phase) * 0.04;
      if (this.y < -5) this.reset(w, h);
    }
  }

  draw(ctx) {
    if (this.type === 'mist') {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, TAU);
      ctx.fillStyle = `rgba(170,210,170,${this.opacity})`;
      ctx.fill();
    } else if (this.type === 'firefly') {
      if (this.opacity < 0.05) return;
      const g = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.size * 5);
      g.addColorStop(0, `rgba(210,255,110,${this.opacity * 0.5})`);
      g.addColorStop(0.3, `rgba(160,235,60,${this.opacity * 0.15})`);
      g.addColorStop(1, 'rgba(160,235,60,0)');
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size * 5, 0, TAU);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size * 0.4, 0, TAU);
      ctx.fillStyle = `rgba(255,255,210,${this.opacity})`;
      ctx.fill();
    } else if (this.type === 'spore') {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, TAU);
      ctx.fillStyle = `rgba(190,225,170,${this.opacity})`;
      ctx.fill();
    }
  }
}

export class Environment {
  constructor(w, h) {
    this.width = w;
    this.height = h;
    this.particles = [];
    this.bgCanvas = null;
    this.lightRays = [];
    this.init();
  }

  init() {
    for (let i = 0; i < CONFIG.MIST_COUNT; i++)
      this.particles.push(new Particle('mist', this.width, this.height));
    for (let i = 0; i < CONFIG.FIREFLY_COUNT; i++)
      this.particles.push(new Particle('firefly', this.width, this.height));
    for (let i = 0; i < CONFIG.SPORE_COUNT; i++)
      this.particles.push(new Particle('spore', this.width, this.height));

    this.generateLightRays();
    this.renderBackground();
  }

  generateLightRays() {
    this.lightRays = [];
    for (let i = 0; i < 5; i++) {
      this.lightRays.push({
        x: randRange(this.width * 0.05, this.width * 0.95),
        topW: randRange(8, 25),
        botW: randRange(50, 120),
        h: randRange(this.height * 0.3, this.height * 0.7),
        alpha: randRange(0.015, 0.035),
      });
    }
  }

  resize(w, h) {
    this.width = w;
    this.height = h;
    this.generateLightRays();
    this.renderBackground();
  }

  renderBackground() {
    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.width = this.width;
    this.bgCanvas.height = this.height;
    const ctx = this.bgCanvas.getContext('2d');
    const w = this.width, h = this.height;
    const gy = h * CONFIG.GROUND_LEVEL;

    // Sky / canopy
    const sky = ctx.createLinearGradient(0, 0, 0, gy);
    sky.addColorStop(0, '#040e06');
    sky.addColorStop(0.4, '#081a0b');
    sky.addColorStop(1, '#0e2a10');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, gy);

    // Ground
    const gnd = ctx.createLinearGradient(0, gy, 0, h);
    gnd.addColorStop(0, '#162812');
    gnd.addColorStop(0.25, '#1a1008');
    gnd.addColorStop(1, '#0c0804');
    ctx.fillStyle = gnd;
    ctx.fillRect(0, gy, w, h - gy);

    // Ground texture
    for (let i = 0; i < 350; i++) {
      const x = randRange(0, w);
      const y = randRange(gy - 8, h);
      const sz = randRange(1, 4);
      const r = Math.random();
      ctx.beginPath();
      if (r < 0.4) {
        ctx.ellipse(x, y, sz * 1.5, sz, randRange(0, Math.PI), 0, TAU);
        ctx.fillStyle = `rgba(${randInt(70,130)},${randInt(55,85)},${randInt(18,45)},${randRange(0.08,0.25)})`;
      } else if (r < 0.7) {
        ctx.arc(x, y, sz, 0, TAU);
        ctx.fillStyle = `rgba(${randInt(25,70)},${randInt(80,130)},${randInt(25,55)},${randRange(0.06,0.2)})`;
      } else {
        ctx.arc(x, y, sz * 0.6, 0, TAU);
        ctx.fillStyle = `rgba(0,0,0,${randRange(0.04,0.12)})`;
      }
      ctx.fill();
    }

    // Light rays
    for (const ray of this.lightRays) {
      ctx.beginPath();
      ctx.moveTo(ray.x - ray.topW / 2, 0);
      ctx.lineTo(ray.x + ray.topW / 2, 0);
      ctx.lineTo(ray.x + ray.botW / 2, ray.h);
      ctx.lineTo(ray.x - ray.botW / 2, ray.h);
      ctx.closePath();
      const rg = ctx.createLinearGradient(0, 0, 0, ray.h);
      rg.addColorStop(0, `rgba(170,215,130,${ray.alpha})`);
      rg.addColorStop(0.6, `rgba(170,215,130,${ray.alpha * 0.4})`);
      rg.addColorStop(1, 'rgba(170,215,130,0)');
      ctx.fillStyle = rg;
      ctx.fill();
    }

    // Vignette
    const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.22, w / 2, h / 2, w * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  update(dt, time) {
    for (const p of this.particles) p.update(dt, time, this.width, this.height);
  }

  drawBackground(ctx) {
    ctx.drawImage(this.bgCanvas, 0, 0);
  }

  drawMidground(ctx, time) {
    // Mist layer
    for (const p of this.particles) {
      if (p.type === 'mist') p.draw(ctx);
    }
    // Dappled light — small, subtle shifting patches
    for (let i = 0; i < 5; i++) {
      const x = this.width * (0.1 + 0.15 * i) + Math.sin(time * 0.00006 + i * 1.9) * this.width * 0.06;
      const y = this.height * (0.45 + i * 0.08) + Math.cos(time * 0.00009 + i * 1.4) * this.height * 0.04;
      const sz = 30 + Math.sin(time * 0.0001 + i) * 8;
      const g = ctx.createRadialGradient(x, y, 0, x, y, sz);
      g.addColorStop(0, 'rgba(170,215,130,0.025)');
      g.addColorStop(1, 'rgba(170,215,130,0)');
      ctx.beginPath();
      ctx.arc(x, y, sz, 0, TAU);
      ctx.fillStyle = g;
      ctx.fill();
    }
  }

  drawForeground(ctx) {
    for (const p of this.particles) {
      if (p.type !== 'mist') p.draw(ctx);
    }
  }
}
