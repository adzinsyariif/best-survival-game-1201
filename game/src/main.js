// Boot: size the canvas, wire the input to the world, and run the fixed-step loop.
// With ?shot=<name>&seed=<n> the game instead stages one screenshot scene and
// draws a single frame, so the maker can capture real renders of the real rules.

import { VIEW, WORLD } from './config.js';
import { Game } from './game.js';
import { attachInput, makeInput } from './input.js';
import { clamp } from './random.js';
import { Renderer } from './render.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shot = params.get('shot');

const game = new Game(seed);
const renderer = new Renderer(canvas);
const status = document.getElementById('status');

/** The camera offset the renderer uses, shared with mouse aiming. */
function cameraOffset() {
  return {
    x: clamp(game.camera.x - VIEW.width / 2, 0, WORLD.width - VIEW.width),
    y: clamp(game.camera.y - VIEW.height / 2, 0, WORLD.height - VIEW.height),
  };
}

if (shot) {
  stageShot(shot, game);
  game.camera.x = game.player.x;
  game.camera.y = game.player.y;
  renderer.draw(game);
  document.title = `Duskbound — ${shot}`;
  window.__game = game; // for the maker's own play-tests and screenshot checks
  window.__shotReady = true;
} else {
  window.__game = game; // for the maker's own play-tests
  const input = makeInput();
  input.aimX = game.player.x + 40;
  input.aimY = game.player.y;
  const controls = attachInput(canvas, input, (sx, sy) => {
    const cam = cameraOffset();
    return { x: sx + cam.x, y: sy + cam.y };
  });

  let last = performance.now();
  let accumulator = 0;
  let lastScreen = '';

  function frame(now) {
    accumulator += Math.min(0.25, (now - last) / 1000);
    last = now;
    while (accumulator >= STEP) {
      game.inputAim = { x: input.aimX, y: input.aimY };
      game.step(STEP, input);
      controls.endFrame();
      accumulator -= STEP;
    }
    renderer.draw(game);
    if (game.screen !== lastScreen) {
      lastScreen = game.screen;
      status.textContent =
        game.screen === 'title'
          ? 'Duskbound title screen. Press Enter to begin.'
          : game.screen === 'over'
            ? `Game over. You survived ${game.clock.day - 1} dawns. Score ${game.score}.`
            : `Day ${game.clock.day}. Health ${Math.ceil(game.player.health)}, hunger ${Math.ceil(game.player.hunger)}.`;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
