import { randRange, randInt, hsl, TAU } from './math.js';
import { CONFIG } from './config.js';

class Plant {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.growth = 0;
    this.eaten = false;
    this.energy = CONFIG.PLANT_ENERGY;
    this.swayPhase = randRange(0, TAU);
    this.swayAmt = randRange(0.005, 0.015);
    this.isCreature = false;
  }

  update(dt) {
    if (this.growth < 1) this.growth = Math.min(1, this.growth + CONFIG.PLANT_GROW_RATE * dt);
  }

  canBeEaten() { return this.growth > 0.3; }
  consume() { this.growth = 0; } // regrows from roots
}

export class Fern extends Plant {
  constructor(x, y) {
    super(x, y);
    this.height = randRange(45, 95);
    this.lean = randRange(-0.12, 0.12);
    this.hue = randInt(90, 148);
    this.branchAngle = randRange(0.35, 0.5);
    this.segments = [];
    this._branch(0, 0, -Math.PI / 2 + this.lean, this.height, 3.2, 0);
  }

  _branch(x, y, ang, len, w, depth) {
    if (depth > 5 || len < 3) return;
    const nx = x + Math.cos(ang) * len;
    const ny = y + Math.sin(ang) * len;
    const light = 20 + depth * 7;
    const sat = 45 + depth * 5;

    this.segments.push({ x1: x, y1: y, x2: nx, y2: ny,
      width: Math.max(0.4, w), color: hsl(this.hue, sat, light), depth });

    this._branch(nx, ny, ang + this.lean * 0.2, len * 0.76, w * 0.6, depth + 1);
    this._branch(nx, ny, ang - this.branchAngle, len * 0.48, w * 0.4, depth + 1);
    this._branch(nx, ny, ang + this.branchAngle, len * 0.48, w * 0.4, depth + 1);

    if (depth >= 2 && len > 8) {
      for (let i = 1; i <= 3; i++) {
        const t = i / 4;
        const lx = x + (nx - x) * t;
        const ly = y + (ny - y) * t;
        const la = ang + (i % 2 ? -1 : 1) * (0.45 + depth * 0.08);
        const ll = len * 0.22;
        this.segments.push({ x1: lx, y1: ly,
          x2: lx + Math.cos(la) * ll, y2: ly + Math.sin(la) * ll,
          width: Math.max(0.3, w * 0.25),
          color: hsl(this.hue, sat + 8, light + 9), depth: depth + 1 });
      }
    }
  }

  draw(ctx, time) {
    const vis = Math.floor(this.segments.length * this.growth);
    if (!vis) return;
    const sway = Math.sin(time * 0.0008 + this.swayPhase) * this.swayAmt;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.lineCap = 'round';
    for (let i = 0; i < vis; i++) {
      const s = this.segments[i];
      const off = sway * s.depth * 3;
      ctx.beginPath();
      ctx.moveTo(s.x1 + off * 0.4, s.y1);
      ctx.lineTo(s.x2 + off, s.y2);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.stroke();
    }
    ctx.restore();
  }
}

export class Flower extends Plant {
  constructor(x, y) {
    super(x, y);
    this.stemH = randRange(22, 50);
    this.petals = randInt(5, 8);
    this.petalSize = randRange(4, 8);
    this.petalHue = [340, 30, 48, 280, 12, 55][randInt(0, 5)];
    this.petalSat = randRange(55, 88);
    this.stemCurve = randRange(-12, 12);
    this.centerSize = this.petalSize * 0.35;
  }

  draw(ctx, time) {
    if (this.growth < 0.08) return;
    const sway = Math.sin(time * 0.001 + this.swayPhase) * this.swayAmt;
    ctx.save();
    ctx.translate(this.x, this.y);

    const stemVis = Math.min(1, this.growth * 1.5);
    const sh = this.stemH * stemVis;
    const sx = sway * 12;

    // Stem
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(this.stemCurve + sx * 0.6, -sh * 0.5, sx, -sh);
    ctx.strokeStyle = hsl(118, 38, 26);
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Stem leaves
    if (this.growth > 0.3) {
      const ly = -sh * 0.4;
      const lx = this.stemCurve * 0.4 + sx * 0.4;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.quadraticCurveTo(lx + side * 7, ly - 2.5, lx + side * 5, ly + 1.5);
        ctx.strokeStyle = hsl(122, 42, 30);
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
    }

    // Bloom
    if (this.growth > 0.5) {
      const fg = (this.growth - 0.5) * 2;
      const fx = sx, fy = -sh;
      const ps = this.petalSize * fg;

      for (let i = 0; i < this.petals; i++) {
        const a = (i / this.petals) * TAU - Math.PI / 2;
        const mx = fx + Math.cos(a) * ps * 0.5;
        const my = fy + Math.sin(a) * ps * 0.5;
        ctx.beginPath();
        ctx.ellipse(mx, my, ps * 0.55, ps * 0.28, a, 0, TAU);
        const g = ctx.createRadialGradient(mx, my, 0, mx, my, ps * 0.45);
        g.addColorStop(0, hsl(this.petalHue, this.petalSat, 62));
        g.addColorStop(1, hsl(this.petalHue, this.petalSat - 10, 42));
        ctx.fillStyle = g;
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(fx, fy, this.centerSize * fg, 0, TAU);
      ctx.fillStyle = hsl(48, 78, 52);
      ctx.fill();
    }
    ctx.restore();
  }
}

export class Mushroom extends Plant {
  constructor(x, y) {
    super(x, y);
    this.capW = randRange(6, 15);
    this.capH = randRange(4, 9);
    this.stemH = randRange(6, 15);
    this.stemW = randRange(2, 4);
    const ct = Math.random();
    if (ct < 0.5) {
      this.capHue = randInt(10, 30); this.capSat = randRange(38, 68);
      this.capLight = randRange(24, 42); this.glow = false;
    } else if (ct < 0.8) {
      this.capHue = randInt(0, 14); this.capSat = randRange(55, 78);
      this.capLight = randRange(28, 42); this.glow = false;
    } else {
      this.capHue = randInt(155, 200); this.capSat = randRange(55, 78);
      this.capLight = randRange(38, 52); this.glow = true;
    }
    this.spots = Array.from({ length: 3 }, () => ({
      x: randRange(-0.45, 0.45), y: randRange(0.3, 0.75), size: randRange(1, 2.4),
    }));
  }

  draw(ctx, time) {
    if (this.growth < 0.08) return;
    const g = this.growth;
    ctx.save();
    ctx.translate(this.x, this.y);

    // Bioluminescent glow
    if (this.glow && g > 0.4) {
      const pulse = 0.5 + Math.sin(time * 0.0018 + this.swayPhase) * 0.3;
      const gl = ctx.createRadialGradient(0, -this.stemH * g * 0.5, 0,
        0, -this.stemH * g * 0.5, this.capW * 2.5);
      gl.addColorStop(0, `rgba(90,200,255,${0.07 * pulse})`);
      gl.addColorStop(1, 'rgba(90,200,255,0)');
      ctx.beginPath();
      ctx.arc(0, -this.stemH * g * 0.5, this.capW * 2.5, 0, TAU);
      ctx.fillStyle = gl;
      ctx.fill();
    }

    // Stem
    const sh = this.stemH * g;
    ctx.beginPath();
    ctx.moveTo(-this.stemW * 0.45, 0);
    ctx.lineTo(-this.stemW * 0.35, -sh);
    ctx.lineTo(this.stemW * 0.35, -sh);
    ctx.lineTo(this.stemW * 0.45, 0);
    ctx.closePath();
    ctx.fillStyle = hsl(42, 18, 72);
    ctx.fill();

    // Cap
    if (g > 0.25) {
      const cg = Math.min(1, (g - 0.25) / 0.75);
      const cw = this.capW * cg, ch = this.capH * cg;
      ctx.beginPath();
      ctx.moveTo(-cw, -sh);
      ctx.quadraticCurveTo(-cw * 0.7, -sh - ch, 0, -sh - ch);
      ctx.quadraticCurveTo(cw * 0.7, -sh - ch, cw, -sh);
      ctx.closePath();
      const cGrad = ctx.createLinearGradient(0, -sh - ch, 0, -sh);
      cGrad.addColorStop(0, hsl(this.capHue, this.capSat, this.capLight + 8));
      cGrad.addColorStop(1, hsl(this.capHue, this.capSat, this.capLight - 4));
      ctx.fillStyle = cGrad;
      ctx.fill();

      if (cg > 0.5) {
        for (const sp of this.spots) {
          ctx.beginPath();
          ctx.arc(sp.x * cw, -sh - ch * sp.y, sp.size * cg, 0, TAU);
          ctx.fillStyle = hsl(this.capHue, this.capSat - 18, this.capLight + 22, 0.5);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }
}

export class GroundCover extends Plant {
  constructor(x, y) {
    super(x, y);
    this.hue = randInt(92, 142);
    this.blades = Array.from({ length: randInt(3, 7) }, () => ({
      angle: randRange(-0.5, 0.5),
      height: randRange(8, 24),
      curve: randRange(-7, 7),
      width: randRange(0.5, 1.4),
      offset: randRange(-5, 5),
      light: randRange(20, 36),
    }));
  }

  draw(ctx, time) {
    if (this.growth < 0.08) return;
    const sway = Math.sin(time * 0.001 + this.swayPhase) * this.swayAmt;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.lineCap = 'round';
    for (const b of this.blades) {
      const bh = b.height * this.growth;
      const ts = sway * b.height;
      ctx.beginPath();
      ctx.moveTo(b.offset, 0);
      ctx.quadraticCurveTo(b.offset + b.curve + ts * 7, -bh * 0.55,
        b.offset + b.curve * 1.4 + ts * 14, -bh);
      ctx.strokeStyle = hsl(this.hue, 42, b.light);
      ctx.lineWidth = b.width;
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function createPlant(x, y) {
  const r = Math.random();
  if (r < 0.22) return new Fern(x, y);
  if (r < 0.42) return new Flower(x, y);
  if (r < 0.58) return new Mushroom(x, y);
  return new GroundCover(x, y);
}
