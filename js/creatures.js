import { randRange, hsl, TAU, dist, angle, normalizeAngle, clamp } from './math.js';
import { CONFIG } from './config.js';

// ── Genome ──────────────────────────────────────────────────────
const GENES = {
  segments:   { min: 2,   max: 5,   i: 0 },
  bodyWidth:  { min: 0.6, max: 1.4, i: 1 },
  hue:        { min: 0,   max: 360, i: 2 },
  sat:        { min: 28,  max: 78,  i: 3 },
  light:      { min: 24,  max: 52,  i: 4 },
  speed:      { min: 0.3, max: 1.2, i: 5 },
  turnRate:   { min: 0.5, max: 2.0, i: 6 },
  vision:     { min: 30,  max: 105, i: 7 },
  diet:       { min: 0,   max: 1,   i: 8 },
  metabolism: { min: 0.5, max: 1.5, i: 9 },
  legPairs:   { min: 0,   max: 3,   i: 10 },
  legLength:  { min: 0.4, max: 1.2, i: 11 },
  antLen:     { min: 0.3, max: 1.0, i: 12 },
  reproThr:   { min: 0.6, max: 0.85, i: 13 },
  pattern:    { min: 0,   max: 1,   i: 14 },
};
const GENE_COUNT = Object.keys(GENES).length;

function geneVal(genes, name) {
  const g = GENES[name];
  return g.min + genes[g.i] * (g.max - g.min);
}

export class Genome {
  constructor(genes) {
    this.genes = genes || Genome.random();
  }
  static random() {
    const g = new Float32Array(GENE_COUNT);
    for (let i = 0; i < GENE_COUNT; i++) g[i] = Math.random();
    return g;
  }
  get(n) { return geneVal(this.genes, n); }
  getInt(n) { return Math.round(this.get(n)); }

  static crossover(a, b) {
    const g = new Float32Array(GENE_COUNT);
    for (let i = 0; i < GENE_COUNT; i++)
      g[i] = Math.random() < 0.5 ? a.genes[i] : b.genes[i];
    return new Genome(g);
  }
  static mutate(genome) {
    const g = new Float32Array(genome.genes);
    for (let i = 0; i < GENE_COUNT; i++) {
      if (Math.random() < CONFIG.MUTATION_RATE)
        g[i] = clamp(g[i] + (Math.random() - 0.5) * CONFIG.MUTATION_AMOUNT * 2, 0, 1);
    }
    return new Genome(g);
  }
}

// ── Creature ────────────────────────────────────────────────────
const WANDER = 0, SEEK_FOOD = 1, FLEE = 2, SEEK_MATE = 3;

export class Creature {
  constructor(x, y, genome) {
    this.x = x;
    this.y = y;
    this.genome = genome || new Genome();
    this.heading = randRange(0, TAU);
    this.energy = CONFIG.OFFSPRING_ENERGY;
    this.age = 0;
    this.state = WANDER;
    this.target = null;
    this.wanderAngle = this.heading;
    this.generation = 0;
    this.alive = true;
    this.isCreature = true;
    this.reproTimer = 0; // cooldown

    const gn = this.genome;
    this.traits = {
      segments: gn.getInt('segments'),
      bodyWidth: gn.get('bodyWidth'),
      hue: gn.get('hue'),
      sat: gn.get('sat'),
      light: gn.get('light'),
      speed: gn.get('speed'),
      turnRate: gn.get('turnRate'),
      vision: gn.get('vision'),
      diet: gn.get('diet'),
      metabolism: gn.get('metabolism'),
      legPairs: gn.getInt('legPairs'),
      legLength: gn.get('legLength'),
      antLen: gn.get('antLen'),
      reproThr: gn.get('reproThr'),
      pattern: gn.get('pattern'),
    };
    this.size = CONFIG.CREATURE_BASE_SIZE * this.traits.bodyWidth;

    // Segment chain — world-space positions for fluid bending
    const sp = this.size * 0.7;
    this.chain = [];
    for (let i = 0; i < this.traits.segments; i++) {
      this.chain.push({
        x: x - Math.cos(this.heading) * i * sp,
        y: y - Math.sin(this.heading) * i * sp,
      });
    }
  }

  get isHerbivore() { return this.traits.diet < 0.35; }
  get isCarnivore() { return this.traits.diet > 0.65; }

  // ── AI ──────────────────────────────────────────────────────
  update(dt, time, world) {
    this.age += dt;
    if (this.reproTimer > 0) this.reproTimer -= dt;

    // energy drain
    this.energy -= CONFIG.ENERGY_DRAIN * this.traits.metabolism * dt;
    this.energy -= CONFIG.ENERGY_DRAIN * this.traits.speed * 0.25 * dt;
    if (this.energy <= 0) { this.alive = false; return; }

    // decide every ~180ms
    if (Math.floor(this.age / 180) !== Math.floor((this.age - dt) / 180) || !this.target) {
      this.decide(world);
    }

    this.move(dt, world);
    this.tryEat(world);
    this.tryReproduce(world);
  }

  decide(world) {
    const { vision, diet } = this.traits;
    let foodTarget = null, foodDist = Infinity;
    let threat = null, threatDist = Infinity;
    let mate = null, mateDist = Infinity;

    for (const o of world.creatures) {
      if (o === this || !o.alive) continue;
      const d = dist(this.x, this.y, o.x, o.y);
      if (d > vision) continue;

      if (o.traits.diet > 0.35 && o.size > this.size * 0.85 && d < threatDist) {
        threat = o; threatDist = d;
      }
      if (diet > 0.3 && o.size < this.size * 0.8 && d < foodDist) {
        foodTarget = o; foodDist = d;
      }
      if (Math.abs(o.traits.diet - diet) < 0.3 &&
          this.energy > this.traits.reproThr && o.energy > o.traits.reproThr &&
          d < mateDist) {
        mate = o; mateDist = d;
      }
    }

    if (diet < 0.7 && this.energy < 0.65) {
      for (const p of world.plants) {
        if (!p.canBeEaten()) continue;
        const d = dist(this.x, this.y, p.x, p.y);
        if (d < foodDist && d < vision) { foodTarget = p; foodDist = d; }
      }
    }

    if (threat && threatDist < vision * 0.55) {
      this.state = FLEE; this.target = threat;
    } else if (this.energy < 0.45 && foodTarget) {
      this.state = SEEK_FOOD; this.target = foodTarget;
    } else if (mate && this.energy > this.traits.reproThr && this.reproTimer <= 0) {
      this.state = SEEK_MATE; this.target = mate;
    } else if (foodTarget && this.energy < 0.7) {
      this.state = SEEK_FOOD; this.target = foodTarget;
    } else {
      this.state = WANDER; this.target = null;
    }
  }

  move(dt, world) {
    const speed = this.traits.speed * CONFIG.CREATURE_SPEED_SCALE * dt;
    const turn = this.traits.turnRate * 0.03;
    let goal = this.heading;

    if (this.state === WANDER) {
      this.wanderAngle += (Math.random() - 0.5) * 0.25;
      goal = this.wanderAngle;
    } else if (this.state === FLEE && this.target) {
      goal = angle(this.x, this.y, this.target.x, this.target.y) + Math.PI;
    } else if (this.target) {
      goal = angle(this.x, this.y, this.target.x, this.target.y);
    }

    this.heading += normalizeAngle(goal - this.heading) * turn;
    this.x += Math.cos(this.heading) * speed;
    this.y += Math.sin(this.heading) * speed;

    // bounds
    const pad = 25;
    if (this.x < -pad) this.x = world.width + pad;
    if (this.x > world.width + pad) this.x = -pad;
    const minY = 20;
    const maxY = world.height - 6;
    if (this.y < minY) { this.y = minY; this.heading = Math.abs(this.heading); }
    if (this.y > maxY) { this.y = maxY; this.heading = -Math.abs(this.heading); }

    // Propagate segment chain — each segment follows the one ahead
    this.chain[0].x = this.x;
    this.chain[0].y = this.y;
    const spacing = this.size * 0.7;
    for (let i = 1; i < this.chain.length; i++) {
      const prev = this.chain[i - 1];
      const curr = this.chain[i];
      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const d = Math.hypot(dx, dy);
      if (d > spacing) {
        curr.x = prev.x + (dx / d) * spacing;
        curr.y = prev.y + (dy / d) * spacing;
      }
    }
  }

  tryEat(world) {
    if (this.state !== SEEK_FOOD || !this.target) return;
    const d = dist(this.x, this.y, this.target.x, this.target.y);
    if (d > CONFIG.EAT_DISTANCE) return;

    if (this.target.isCreature) {
      if (this.target.alive && this.target.size < this.size * 0.8) {
        this.energy = Math.min(1, this.energy + this.target.energy * CONFIG.PREY_ENERGY_RATIO);
        this.target.alive = false;
        this.target = null;
      }
    } else if (this.target.canBeEaten()) {
      const eff = 1 - this.traits.diet; // herbivore efficiency
      this.energy = Math.min(1, this.energy + this.target.energy * Math.max(0.15, eff));
      this.target.consume();
      this.target = null;
    }
  }

  tryReproduce(world) {
    if (this.energy < this.traits.reproThr || this.reproTimer > 0) return;
    if (world.creatures.length >= CONFIG.MAX_CREATURES) return;

    for (const o of world.creatures) {
      if (o === this || !o.alive || o.reproTimer > 0) continue;
      if (o.energy < o.traits.reproThr) continue;
      if (Math.abs(o.traits.diet - this.traits.diet) > 0.3) continue;
      if (dist(this.x, this.y, o.x, o.y) > CONFIG.MATE_DISTANCE) continue;

      const child = new Creature(
        (this.x + o.x) / 2 + randRange(-8, 8),
        (this.y + o.y) / 2 + randRange(-8, 8),
        Genome.mutate(Genome.crossover(this.genome, o.genome)),
      );
      child.generation = Math.max(this.generation, o.generation) + 1;
      this.energy -= CONFIG.REPRODUCTION_COST;
      o.energy -= CONFIG.REPRODUCTION_COST;
      this.reproTimer = 3000;
      o.reproTimer = 3000;
      world.addCreature(child);
      return;
    }
  }

  // ── Drawing ─────────────────────────────────────────────────
  draw(ctx, time) {
    const { segments, hue, sat, light, legPairs, legLength, antLen, pattern } = this.traits;
    const base = this.size;
    const t = time * 0.001;

    // Per-segment sizes and headings from the chain
    const sizes = [];
    const hdgs = [];
    for (let i = 0; i < segments; i++) {
      const frac = i / (segments - 1 || 1);
      sizes.push(base * (1 - frac * 0.35));
      if (i === 0) {
        hdgs.push(this.heading);
      } else {
        const prev = this.chain[i - 1], curr = this.chain[i];
        hdgs.push(Math.atan2(prev.y - curr.y, prev.x - curr.x));
      }
    }

    // Shadow under head
    ctx.beginPath();
    ctx.ellipse(this.x, this.y + base * 0.5, base * 1.1, base * 0.18, this.heading, 0, TAU);
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fill();

    // Legs — drawn behind body
    if (legPairs > 0) {
      ctx.strokeStyle = hsl(hue, sat - 5, light - 8);
      ctx.lineWidth = 1;
      ctx.lineCap = 'round';
      for (let p = 0; p < legPairs; p++) {
        const si = Math.min(segments - 1, Math.floor((p + 0.5) * segments / legPairs));
        const pos = this.chain[si];
        const h = hdgs[si];
        const ll = base * legLength * 1.8;
        const phase = Math.sin(t * this.traits.speed * 6 + p * Math.PI) * 0.3;
        for (const side of [-1, 1]) {
          const perpA = h + side * (Math.PI / 2.3) + phase * side * 0.4;
          const jx = pos.x + Math.cos(perpA) * ll * 0.46;
          const jy = pos.y + Math.sin(perpA) * ll * 0.46;
          const fa = perpA + side * 0.5;
          ctx.beginPath();
          ctx.moveTo(pos.x, pos.y);
          ctx.lineTo(jx, jy);
          ctx.lineTo(jx + Math.cos(fa) * ll * 0.42, jy + Math.sin(fa) * ll * 0.42);
          ctx.stroke();
        }
      }
    }

    // Body segments (tail → head so head draws on top)
    for (let i = segments - 1; i >= 0; i--) {
      const pos = this.chain[i];
      const r = sizes[i];

      const g = ctx.createRadialGradient(
        pos.x - r * 0.25, pos.y - r * 0.25, r * 0.08,
        pos.x, pos.y, r);
      g.addColorStop(0, hsl(hue, sat, light + 14));
      g.addColorStop(0.65, hsl(hue, sat, light));
      g.addColorStop(1, hsl(hue, sat - 5, light - 7));
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, TAU);
      ctx.fillStyle = g;
      ctx.fill();

      // Pattern
      if (pattern > 0.55 && i > 0) {
        const ph = (hue + 40) % 360;
        if (pattern > 0.78) {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, r * 0.28, 0, TAU);
          ctx.fillStyle = hsl(ph, sat, light - 8, 0.45);
          ctx.fill();
        } else {
          const perpX = Math.cos(hdgs[i] + Math.PI / 2);
          const perpY = Math.sin(hdgs[i] + Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(pos.x - perpX * r * 0.65, pos.y - perpY * r * 0.65);
          ctx.lineTo(pos.x + perpX * r * 0.65, pos.y + perpY * r * 0.65);
          ctx.strokeStyle = hsl(ph, sat, light - 8, 0.35);
          ctx.lineWidth = r * 0.28;
          ctx.stroke();
        }
      }
    }

    // Eyes on head
    const hp = this.chain[0];
    const hh = hdgs[0];
    const es = base * 0.2;
    const fwdX = Math.cos(hh), fwdY = Math.sin(hh);
    const sideX = Math.cos(hh + Math.PI / 2), sideY = Math.sin(hh + Math.PI / 2);
    for (const side of [-1, 1]) {
      const ex = hp.x + fwdX * base * 0.28 + sideX * side * base * 0.32;
      const ey = hp.y + fwdY * base * 0.28 + sideY * side * base * 0.32;
      ctx.beginPath(); ctx.arc(ex, ey, es, 0, TAU);
      ctx.fillStyle = '#eee'; ctx.fill();
      ctx.beginPath(); ctx.arc(ex + fwdX * es * 0.3, ey + fwdY * es * 0.3, es * 0.52, 0, TAU);
      ctx.fillStyle = '#111'; ctx.fill();
    }

    // Antennae
    const al = base * antLen * 3;
    ctx.strokeStyle = hsl(hue, sat - 5, light - 4);
    ctx.lineWidth = 0.65;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const sw = Math.sin(t * 1.8 + side) * 2.5;
      const ax = hp.x + fwdX * base * 0.45 + sideX * side * base * 0.18;
      const ay = hp.y + fwdY * base * 0.45 + sideY * side * base * 0.18;
      const tipDir = hh + side * 0.35;
      const tipPerpX = Math.cos(tipDir + Math.PI / 2);
      const tipPerpY = Math.sin(tipDir + Math.PI / 2);
      const tx = ax + Math.cos(tipDir) * al + tipPerpX * sw;
      const ty = ay + Math.sin(tipDir) * al + tipPerpY * sw;
      const cx = ax + Math.cos(tipDir) * al * 0.55 + tipPerpX * sw * 0.4;
      const cy = ay + Math.sin(tipDir) * al * 0.55 + tipPerpY * sw * 0.4;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(cx, cy, tx, ty);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(tx, ty, 1.1, 0, TAU);
      ctx.fillStyle = hsl(hue, sat + 8, light + 12);
      ctx.fill();
    }

    // Low-energy bar
    if (this.energy < 0.25) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(this.x - 7, this.y - this.size - 7, 14, 2);
      ctx.fillStyle = this.energy < 0.12 ? 'rgba(255,70,70,0.6)' : 'rgba(255,210,70,0.5)';
      ctx.fillRect(this.x - 7, this.y - this.size - 7, 14 * (this.energy / 0.25), 2);
    }
  }
}
