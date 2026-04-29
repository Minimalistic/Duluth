import { CONFIG } from './config.js';
import { Creature } from './creatures.js';
import { createPlant } from './plants.js';
import { randRange } from './math.js';

export class World {
  constructor(w, h) {
    this.width = w;
    this.height = h;
    this.creatures = [];
    this.plants = [];
    this.maxGeneration = 0;
    this.born = 0;
    this.died = 0;
    this.groundY = h * CONFIG.GROUND_LEVEL;
    this.init();
  }

  init() {
    for (let i = 0; i < CONFIG.INITIAL_PLANTS; i++) {
      const p = createPlant(
        randRange(15, this.width - 15),
        randRange(this.groundY - 12, this.height - 8),
      );
      p.growth = randRange(0.25, 1); // some already grown
      this.plants.push(p);
    }

    for (let i = 0; i < CONFIG.INITIAL_CREATURES; i++) {
      const c = new Creature(
        randRange(40, this.width - 40),
        randRange(40, this.height - 20),
      );
      c.energy = randRange(0.4, 0.8);
      this.creatures.push(c);
      this.born++;
    }
  }

  resize(w, h) {
    this.width = w;
    this.height = h;
    this.groundY = h * CONFIG.GROUND_LEVEL;
  }

  addCreature(c) {
    this.creatures.push(c);
    this.born++;
    if (c.generation > this.maxGeneration) this.maxGeneration = c.generation;
  }

  addSeed(x, y) {
    if (this.plants.length < CONFIG.MAX_PLANTS) {
      this.plants.push(createPlant(x, y));
    }
  }

  update(dt, time) {
    // plants grow
    for (const p of this.plants) p.update(dt);

    // plant spreading
    if (this.plants.length < CONFIG.MAX_PLANTS && Math.random() < CONFIG.PLANT_SPREAD_CHANCE * dt) {
      const src = this.plants[Math.floor(Math.random() * this.plants.length)];
      if (src && src.growth > 0.65) {
        const nx = src.x + randRange(-55, 55);
        const ny = src.y + randRange(-12, 12);
        if (nx > 8 && nx < this.width - 8 && ny > this.groundY - 18 && ny < this.height - 4) {
          this.plants.push(createPlant(nx, ny));
        }
      }
    }

    // creatures
    for (const c of this.creatures) c.update(dt, time, this);

    // cleanup
    this.creatures = this.creatures.filter(c => {
      if (!c.alive) { this.died++; return false; }
      return true;
    });
    // plants regrow — no removal needed

    // population rescue — trickle in new creatures if near extinction
    if (this.creatures.length < 4 && Math.random() < 0.003 * dt) {
      const c = new Creature(
        randRange(40, this.width - 40),
        randRange(40, this.height - 20),
      );
      this.addCreature(c);
    }
  }

  drawAll(ctx, time) {
    // interleave plants + creatures, sorted by y for depth
    const all = [];
    for (const p of this.plants) all.push(p);
    for (const c of this.creatures) all.push(c);
    all.sort((a, b) => a.y - b.y);
    for (const e of all) e.draw(ctx, time);
  }
}
