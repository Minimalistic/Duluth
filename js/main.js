import { World } from './world.js';
import { Environment } from './environment.js';

const canvas = document.getElementById('terrarium');
const ctx = canvas.getContext('2d');
const statsEl = document.getElementById('stats');

let world, env;

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  if (env) env.resize(canvas.width, canvas.height);
  if (world) world.resize(canvas.width, canvas.height);
}

function init() {
  resize();
  env = new Environment(canvas.width, canvas.height);
  world = new World(canvas.width, canvas.height);

  canvas.addEventListener('click', e => {
    world.addSeed(e.clientX, e.clientY);
  });

  window.addEventListener('resize', resize);
  requestAnimationFrame(loop);
}

let last = -1;
let frames = 0, fpsAcc = 0, fps = 0;

function loop(time) {
  if (last < 0) last = time;
  const dt = Math.min(time - last, 50);
  last = time;

  frames++;
  fpsAcc += dt;
  if (fpsAcc > 1000) {
    fps = Math.round(frames * 1000 / fpsAcc);
    frames = 0;
    fpsAcc = 0;
  }

  world.update(dt, time);
  env.update(dt, time);

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  env.drawBackground(ctx);
  env.drawMidground(ctx, time);
  world.drawAll(ctx, time);
  env.drawForeground(ctx);

  // stats
  const herbs = world.creatures.filter(c => c.isHerbivore).length;
  const carns = world.creatures.filter(c => c.isCarnivore).length;
  const omni = world.creatures.length - herbs - carns;
  statsEl.textContent =
    `pop ${world.creatures.length}  ·  herb ${herbs}  omni ${omni}  carn ${carns}  ·  gen ${world.maxGeneration}  ·  plants ${world.plants.length}  ·  ${fps} fps`;

  requestAnimationFrame(loop);
}

init();
