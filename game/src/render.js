// Everything Duskbound looks like: the valley drawn once into a ground canvas,
// then each frame the nodes, camp, wanderer and hounds over it, the night laid
// on top with firelight cut through it, and a parchment HUD in the same hand.

import { BUILDABLES } from './building.js';
import { FONT, PALETTE, PLAYER, VIEW, WORLD } from './config.js';
import { SCREEN_OVER, SCREEN_TITLE } from './game.js';
import { isSwinging, swingProgress } from './player.js';
import { clamp, lerp } from './random.js';
import { darkness, phaseLabel, POND } from './world.js';

const INK = PALETTE.ink;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ground = null;
    this.groundSeed = null;
    this.lightCanvas = document.createElement('canvas');
    this.lightCanvas.width = VIEW.width;
    this.lightCanvas.height = VIEW.height;
    this.clouds = [];
    for (let i = 0; i < 9; i += 1) {
      this.clouds.push({ x: (i * 317) % WORLD.width, y: (i * 211) % WORLD.height, w: 150 + (i % 4) * 60, speed: 4 + (i % 3) * 2 });
    }
  }

  /** Draw one frame of the game. `view` is {width, height} in canvas pixels. */
  draw(game) {
    const ctx = this.ctx;
    if (this.groundSeed !== game.seed) {
      this.ground = paintGround(game.world);
      this.groundSeed = game.seed;
    }
    const camX = clamp(game.camera.x - VIEW.width / 2, 0, WORLD.width - VIEW.width);
    const camY = clamp(game.camera.y - VIEW.height / 2, 0, WORLD.height - VIEW.height);

    ctx.save();
    ctx.translate(-camX, -camY);
    ctx.drawImage(this.ground, 0, 0);
    this.drawNodes(game);
    this.drawStructures(game);
    this.drawHounds(game);
    this.drawPlayer(game);
    this.drawClouds(game);
    ctx.restore();

    this.drawNight(game, camX, camY);
    this.drawHoundEyes(game, camX, camY);
    if (game.weather === 'rain' && game.screen !== SCREEN_TITLE) this.drawRain(game);
    this.drawFloaters(game, camX, camY);
    if (game.screen === SCREEN_TITLE) this.drawTitle(game);
    else {
      this.drawHud(game);
      if (game.buildMenuOpen) this.drawBuildMenu(game);
      if (game.screen === SCREEN_OVER) this.drawGameOver(game);
    }
  }

  // ---- the world ----------------------------------------------------------

  drawNodes(game) {
    const ctx = this.ctx;
    const t = game.elapsed;
    // Far things first so canopies overlap trunks the right way.
    const sorted = [...game.world.nodes].sort((a, b) => a.y - b.y);
    for (const node of sorted) {
      const shakeX = node.shake > 0 ? Math.sin(t * 40) * node.shake * 2 : 0;
      const x = node.x + shakeX;
      const y = node.y;
      shadow(ctx, x, y + node.radius * 0.55, node.radius * 0.9);
      if (node.kind === 'tree') drawTree(ctx, x, y, node, t);
      else if (node.kind === 'rock') drawRock(ctx, x, y, node);
      else if (node.kind === 'bush') drawBush(ctx, x, y, node);
      else drawTuft(ctx, x, y, node);
    }
  }

  drawStructures(game) {
    const ctx = this.ctx;
    const t = game.elapsed;
    for (const s of game.structures) {
      shadow(ctx, s.x, s.y + 12, s.kind === 'leanto' ? 40 : 22);
      if (s.kind === 'campfire') drawCampfire(ctx, s.x, s.y, t + s.flicker);
      else if (s.kind === 'torch') drawTorch(ctx, s.x, s.y, t + s.flicker);
      else if (s.kind === 'wall') drawWall(ctx, s);
      else if (s.kind === 'leanto') drawLeanTo(ctx, s.x, s.y);
    }
    // The ghost of the thing being placed, under the mouse.
    if (game.placing && game.screen === 'play') {
      const spec = BUILDABLES.find((b) => b.id === game.placing);
      const gx = game.inputAim.x;
      const gy = game.inputAim.y;
      ctx.save();
      ctx.globalAlpha = 0.8;
      if (spec.id === 'campfire') drawCampfire(ctx, gx, gy, t);
      else if (spec.id === 'torch') drawTorch(ctx, gx, gy, t);
      else if (spec.id === 'leanto') drawLeanTo(ctx, gx, gy);
      else drawWall(ctx, { x: gx, y: gy, angle: game.player.facing + Math.PI / 2 });
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = 'rgba(246,179,82,0.95)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(gx, gy, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawHounds(game) {
    const ctx = this.ctx;
    for (const hound of game.hounds) {
      const fade = hound.dead ? clamp(1 - (game.elapsed - hound.deathAt) / 2.5, 0, 1) : 1;
      ctx.save();
      ctx.globalAlpha = fade;
      shadow(ctx, hound.x, hound.y + 10, 18);
      drawHound(ctx, hound, game.elapsed);
      ctx.restore();
    }
  }

  // Eyes in the dark: the night overlay dims everything outside the firelight,
  // so repaint just the hounds' eyes (and their glow) on top of it. Amber eyes
  // pacing the rim are the first thing you should see — and the last thing
  // you want to.
  drawHoundEyes(game, camX, camY) {
    const dark = darkness(game.clock);
    if (dark <= 0.01) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(-camX, -camY);
    for (const hound of game.hounds) {
      if (hound.dead) continue;
      ctx.save();
      ctx.translate(hound.x, hound.y);
      ctx.rotate(hound.facing);
      ctx.scale(1.3, 1.3);
      ctx.globalAlpha = 0.55 + 0.45 * dark;
      ctx.fillStyle = 'rgba(255,176,58,0.5)';
      ctx.beginPath();
      ctx.arc(19, -2.6, 5.6, 0, Math.PI * 2);
      ctx.arc(19, 2.6, 5.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.houndEye;
      ctx.beginPath();
      ctx.arc(19, -2.6, 2.2, 0, Math.PI * 2);
      ctx.arc(19, 2.6, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  drawPlayer(game) {
    const ctx = this.ctx;
    const p = game.player;
    const bob = Math.abs(Math.sin(p.walkCycle)) * 2.5;
    shadow(ctx, p.x, p.y + 13, 15);
    ctx.save();
    ctx.translate(p.x, p.y - bob);
    ctx.scale(1.14, 1.14);
    const hurt = game.elapsed - p.hurtAt < 0.25;
    // Cloak: a plum bell with a darker hem.
    ctx.fillStyle = hurt ? '#a04a4a' : PALETTE.cloak;
    ctx.beginPath();
    ctx.moveTo(-11, 12);
    ctx.quadraticCurveTo(-13, -6, -6, -12);
    ctx.lineTo(6, -12);
    ctx.quadraticCurveTo(13, -6, 11, 12);
    ctx.quadraticCurveTo(0, 16, -11, 12);
    ctx.fill();
    ctx.fillStyle = PALETTE.cloakDark;
    ctx.beginPath();
    ctx.moveTo(-11, 12);
    ctx.quadraticCurveTo(0, 16, 11, 12);
    ctx.quadraticCurveTo(0, 9, -11, 12);
    ctx.fill();
    // Scarf.
    ctx.fillStyle = PALETTE.scarf;
    ctx.fillRect(-6, -11, 12, 4);
    // Head and hood.
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.arc(0, -15, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.cloakDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -15, 7.5, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    // The tool arm, swinging when the wanderer works.
    const swing = isSwinging(p, game.elapsed) ? Math.sin(swingProgress(p, game.elapsed) * Math.PI) * 1.5 * p.swingSide : 0;
    const armAngle = p.facing + swing;
    const handX = Math.cos(armAngle) * 13;
    const handY = Math.sin(armAngle) * 13 - 4;
    ctx.strokeStyle = PALETTE.skin;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(p.facing) * 5, -4);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    // Hatchet: handle and head.
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(armAngle + 0.5);
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(11, 0);
    ctx.stroke();
    ctx.fillStyle = PALETTE.stone;
    ctx.beginPath();
    ctx.moveTo(9, -4);
    ctx.lineTo(15, -2);
    ctx.lineTo(15, 3);
    ctx.lineTo(9, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  drawClouds(game) {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    for (const cloud of this.clouds) {
      const x = (cloud.x + game.elapsed * cloud.speed) % (WORLD.width + 300) - 150;
      blob(ctx, x, cloud.y, cloud.w, cloud.w * 0.32);
    }
    ctx.restore();
  }

  // ---- light and weather ----------------------------------------------------

  drawNight(game, camX, camY) {
    const dark = darkness(game.clock);
    if (dark <= 0.01) return;
    const lctx = this.lightCanvas.getContext('2d');
    lctx.clearRect(0, 0, VIEW.width, VIEW.height);
    lctx.fillStyle = `rgba(18, 24, 54, ${0.76 * dark})`;
    lctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Cut the firelight back out of the dark.
    lctx.globalCompositeOperation = 'destination-out';
    const cut = (x, y, radius, strength) => {
      const g = lctx.createRadialGradient(x, y, radius * 0.25, x, y, radius);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(x, y, radius, 0, Math.PI * 2);
      lctx.fill();
    };
    for (const s of game.structures) {
      const spec = BUILDABLES.find((b) => b.id === s.kind);
      if (spec && spec.lightRadius > 0) {
        const flick = 1 + Math.sin(game.elapsed * 7 + s.flicker) * 0.05;
        cut(s.x - camX, s.y - camY, spec.lightRadius * flick, 0.95);
      }
    }
    // A small pool of sight around the wanderer, so night is never a blindfold.
    cut(game.player.x - camX, game.player.y - camY, 105, 0.55);
    lctx.globalCompositeOperation = 'source-over';
    this.ctx.drawImage(this.lightCanvas, 0, 0);
    // Warmth: a soft amber wash where the fires are.
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of game.structures) {
      const spec = BUILDABLES.find((b) => b.id === s.kind);
      if (!spec || spec.lightRadius <= 0) continue;
      const g = ctx.createRadialGradient(s.x - camX, s.y - camY, 8, s.x - camX, s.y - camY, spec.lightRadius * 0.8);
      g.addColorStop(0, `rgba(232, 132, 60, ${0.16 * dark})`);
      g.addColorStop(1, 'rgba(232, 132, 60, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x - camX, s.y - camY, spec.lightRadius * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawRain(game) {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = 'rgba(190, 210, 235, 0.4)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    const t = game.elapsed;
    for (let i = 0; i < 90; i += 1) {
      const x = (i * 173 + t * 260) % VIEW.width;
      const y = (i * 311 + t * 620) % VIEW.height;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 15);
    }
    ctx.stroke();
    ctx.restore();
  }

  drawFloaters(game, camX, camY) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = `600 14px ${FONT.hud}`;
    ctx.textAlign = 'center';
    for (const f of game.floaters) {
      const age = game.elapsed - f.at;
      ctx.globalAlpha = clamp(1 - age / 1.4, 0, 1);
      ctx.fillStyle = f.color;
      ctx.strokeStyle = 'rgba(20,16,10,0.65)';
      ctx.lineWidth = 3;
      const y = f.y - camY - age * 26;
      ctx.strokeText(f.text, f.x - camX, y);
      ctx.fillText(f.text, f.x - camX, y);
    }
    ctx.restore();
  }

  // ---- HUD ------------------------------------------------------------------

  drawHud(game) {
    const ctx = this.ctx;
    const p = game.player;
    // Vitals panel, top-left.
    panel(ctx, 16, 16, 252, 86);
    drawHeart(ctx, 40, 42);
    bar(ctx, 56, 32, 188, 16, p.health / PLAYER.maxHealth, PALETTE.health);
    ctx.fillStyle = INK;
    ctx.font = `700 13px ${FONT.hud}`;
    ctx.textAlign = 'left';
    ctx.fillText(`Health ${Math.ceil(p.health)}`, 56, 62);
    drawBerryIcon(ctx, 40, 78);
    bar(ctx, 56, 68, 188, 16, p.hunger / PLAYER.maxHunger, PALETTE.hunger);
    ctx.fillText(`Hunger ${Math.ceil(p.hunger)}`, 56, 98);

    // The day dial, top-centre.
    drawDayDial(ctx, VIEW.width / 2, 52, game.clock);

    // Score, top-right.
    panel(ctx, VIEW.width - 196, 16, 180, 56);
    ctx.fillStyle = INK;
    ctx.font = `700 15px ${FONT.hud}`;
    ctx.textAlign = 'right';
    ctx.fillText(`Score ${game.score}`, VIEW.width - 30, 40);
    ctx.font = `12px ${FONT.hud}`;
    ctx.fillText(`Pelts ${game.pelts} · Gathered ${p.gathered}`, VIEW.width - 30, 60);

    // The pack, bottom-centre.
    drawHotbar(ctx, game);

    // Controls, bottom-left.
    ctx.save();
    ctx.font = `12px ${FONT.hud}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(242,230,207,0.85)';
    ctx.strokeStyle = 'rgba(20,16,10,0.55)';
    ctx.lineWidth = 3;
    const lines = ['WASD move · Mouse aim · Click / Space swing', 'E cook or sleep · Q eat · B build menu · 1–4 pick a build'];
    lines.forEach((line, i) => {
      ctx.strokeText(line, 16, VIEW.height - 34 + i * 18);
      ctx.fillText(line, 16, VIEW.height - 34 + i * 18);
    });
    ctx.restore();

    // The wanderer's own notes, above the pack.
    const messageAge = game.elapsed - game.messageAt;
    if (game.message && messageAge < 6) {
      ctx.save();
      ctx.globalAlpha = clamp(1 - (messageAge - 4.5) / 1.5, 0, 1);
      ctx.font = `italic 600 16px ${FONT.title}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.parchment;
      ctx.strokeStyle = 'rgba(20,16,10,0.6)';
      ctx.lineWidth = 4;
      ctx.strokeText(game.message, VIEW.width / 2, VIEW.height - 108);
      ctx.fillText(game.message, VIEW.width / 2, VIEW.height - 108);
      ctx.restore();
    }
  }

  drawBuildMenu(game) {
    const ctx = this.ctx;
    const x = VIEW.width - 330;
    const y = 96;
    panel(ctx, x, y, 314, 316);
    ctx.fillStyle = INK;
    ctx.font = `700 17px ${FONT.title}`;
    ctx.textAlign = 'left';
    ctx.fillText('Build', x + 18, y + 32);
    ctx.font = `12px ${FONT.hud}`;
    ctx.fillText('Press 1–4, then click the ground to place.', x + 18, y + 52);
    BUILDABLES.forEach((spec, i) => {
      const rowY = y + 70 + i * 62;
      const affordable = Object.entries(spec.cost).every(([r, n]) => game.player.pack[r] >= n);
      const selected = game.placing === spec.id;
      ctx.save();
      ctx.fillStyle = selected ? 'rgba(232,132,60,0.28)' : 'rgba(43,33,24,0.06)';
      roundRect(ctx, x + 12, rowY - 18, 290, 56, 8);
      ctx.fill();
      ctx.fillStyle = affordable ? INK : 'rgba(43,33,24,0.45)';
      ctx.font = `700 14px ${FONT.hud}`;
      ctx.fillText(`${spec.key}  ${spec.name}`, x + 22, rowY + 2);
      ctx.font = `12px ${FONT.hud}`;
      const costText = Object.entries(spec.cost).map(([r, n]) => `${n} ${r}`).join(' · ');
      ctx.fillText(costText, x + 22, rowY + 20);
      ctx.font = `italic 11px ${FONT.hud}`;
      ctx.fillStyle = 'rgba(43,33,24,0.62)';
      wrapText(ctx, spec.blurb, x + 22, rowY + 35, 272, 12, 2);
      ctx.restore();
    });
  }

  drawTitle(game) {
    const ctx = this.ctx;
    ctx.save();
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    g.addColorStop(0, 'rgba(20,26,38,0.25)');
    g.addColorStop(0.55, 'rgba(20,26,38,0.05)');
    g.addColorStop(1, 'rgba(20,26,38,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.parchment;
    ctx.strokeStyle = 'rgba(20,16,10,0.7)';
    ctx.lineWidth = 8;
    ctx.font = `700 92px ${FONT.title}`;
    ctx.strokeText('DUSKBOUND', VIEW.width / 2, 238);
    ctx.fillText('DUSKBOUND', VIEW.width / 2, 238);
    ctx.font = `italic 24px ${FONT.title}`;
    ctx.lineWidth = 5;
    const sub = 'Gather by day. Build by dusk. Hold the firelight by night.';
    ctx.strokeText(sub, VIEW.width / 2, 286);
    ctx.fillText(sub, VIEW.width / 2, 286);
    const pulse = 0.72 + Math.sin(game.elapsed * 2.4) * 0.28;
    ctx.globalAlpha = pulse;
    ctx.font = `600 20px ${FONT.hud}`;
    ctx.fillText('Press Enter or click to begin', VIEW.width / 2, 470);
    ctx.globalAlpha = 1;
    ctx.font = `14px ${FONT.hud}`;
    ctx.fillStyle = 'rgba(242,230,207,0.9)';
    ctx.fillText('WASD move · mouse aim · click to swing · E cook / sleep · Q eat · B build', VIEW.width / 2, 520);
    ctx.fillText('Survive as many dawns as you can. The Gloomhounds fear the light.', VIEW.width / 2, 546);
    ctx.restore();
  }

  drawGameOver(game) {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(14,12,22,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = `700 54px ${FONT.title}`;
    ctx.fillText('The valley keeps you', VIEW.width / 2, 250);
    ctx.font = `italic 21px ${FONT.title}`;
    ctx.fillText(`You saw ${game.clock.day - 1} dawn${game.clock.day - 1 === 1 ? '' : 's'} and fell on day ${game.clock.day}.`, VIEW.width / 2, 300);
    ctx.font = `600 20px ${FONT.hud}`;
    ctx.fillText(`Score ${game.score} · Pelts ${game.pelts} · Gathered ${game.player.gathered}`, VIEW.width / 2, 356);
    if (game.bestDays > 0) ctx.fillText(`Best: ${game.bestDays} dawns`, VIEW.width / 2, 386);
    ctx.font = `16px ${FONT.hud}`;
    ctx.fillText('Press R to walk the valley again', VIEW.width / 2, 450);
    ctx.restore();
  }
}

// ---- ground, painted once ---------------------------------------------------

function paintGround(world) {
  const ground = document.createElement('canvas');
  ground.width = WORLD.width;
  ground.height = WORLD.height;
  const ctx = ground.getContext('2d');
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  // Broad meadow patches in two neighbouring greens.
  const patch = (x, y, r, color) => {
    const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (let i = 0; i < 46; i += 1) {
    const x = (i * 389) % WORLD.width;
    const y = (i * 271) % WORLD.height;
    patch(x, y, 140 + (i % 5) * 40, i % 2 ? 'rgba(71,117,79,0.5)' : 'rgba(103,154,107,0.45)');
  }
  // A worn dirt path wandering from the clearing down to the pond.
  ctx.strokeStyle = 'rgba(138,107,74,0.5)';
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 3; pass += 1) {
    ctx.lineWidth = 26 - pass * 7;
    ctx.beginPath();
    ctx.moveTo(world.spawn.x, world.spawn.y);
    ctx.bezierCurveTo(world.spawn.x + 260, world.spawn.y + 120, POND.x - 420, POND.y - 260, POND.x - 180, POND.y - 60);
    ctx.stroke();
  }
  // The spawn clearing: worn dirt where every run begins.
  const clearing = ctx.createRadialGradient(world.spawn.x, world.spawn.y, 20, world.spawn.x, world.spawn.y, 150);
  clearing.addColorStop(0, 'rgba(138,107,74,0.85)');
  clearing.addColorStop(1, 'rgba(138,107,74,0)');
  ctx.fillStyle = clearing;
  ctx.beginPath();
  ctx.arc(world.spawn.x, world.spawn.y, 150, 0, Math.PI * 2);
  ctx.fill();
  // The pond and its sandy shore.
  ctx.fillStyle = '#c9b48a';
  ctx.beginPath();
  ctx.ellipse(POND.x, POND.y, POND.rx + 16, POND.ry + 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.pond;
  ctx.beginPath();
  ctx.ellipse(POND.x, POND.y, POND.rx, POND.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.pondDeep;
  ctx.beginPath();
  ctx.ellipse(POND.x - 40, POND.y - 20, POND.rx * 0.55, POND.ry * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i += 1) {
    ctx.beginPath();
    ctx.ellipse(POND.x - 120 + i * 55, POND.y + 30 - i * 14, 34, 7, 0, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
  // Grass blades and little flowers.
  for (const d of world.deco) {
    if (d.kind === 'blade') {
      ctx.strokeStyle = 'rgba(46,93,58,0.7)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.quadraticCurveTo(d.x + d.lean * 4, d.y - d.size * 0.6, d.x + d.lean * 7, d.y - d.size);
      ctx.stroke();
    } else if (d.kind === 'flower') {
      ctx.fillStyle = ['#e8d06a', '#e8a2b8', '#f2e6cf'][d.hue];
      for (let petal = 0; petal < 5; petal += 1) {
        const a = (petal / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(d.x + Math.cos(a) * 3, d.y + Math.sin(a) * 3, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#d98a3d';
      ctx.beginPath();
      ctx.arc(d.x, d.y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'shroom') {
      ctx.fillStyle = '#e8ddc8';
      ctx.fillRect(d.x - 1.6, d.y - 2, 3.2, 5);
      ctx.fillStyle = '#b8543f';
      ctx.beginPath();
      ctx.ellipse(d.x, d.y - 2.5, 5.5, 3.6, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(242,230,207,0.85)';
      ctx.beginPath();
      ctx.arc(d.x - 2, d.y - 4.5, 1.1, 0, Math.PI * 2);
      ctx.arc(d.x + 2.2, d.y - 3.8, 0.9, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(138,143,152,0.75)';
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.size * 0.5, d.size * 0.32, d.lean, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // A soft vignette of darker grass at the valley's rim.
  const rim = ctx.createRadialGradient(WORLD.width / 2, WORLD.height / 2, WORLD.height * 0.32, WORLD.width / 2, WORLD.height / 2, WORLD.width * 0.62);
  rim.addColorStop(0, 'rgba(0,0,0,0)');
  rim.addColorStop(1, 'rgba(24,40,28,0.5)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  return ground;
}

// ---- sprites, drawn with paths ------------------------------------------------

function shadow(ctx, x, y, r) {
  ctx.save();
  ctx.fillStyle = 'rgba(20,30,20,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function blob(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
  ctx.ellipse(x - w * 0.28, y + h * 0.12, w * 0.3, h * 0.36, 0, 0, Math.PI * 2);
  ctx.ellipse(x + w * 0.3, y + h * 0.1, w * 0.32, h * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawTree(ctx, x, y, node, t) {
  const s = node.size;
  const sway = Math.sin(t * 0.9 + node.sway) * 1.6;
  const bare = node.yieldLeft <= 0;
  ctx.fillStyle = PALETTE.trunk;
  ctx.beginPath();
  ctx.moveTo(x - 4 * s, y + 14 * s);
  ctx.lineTo(x - 2.5 * s, y - 8 * s);
  ctx.lineTo(x + 2.5 * s, y - 8 * s);
  ctx.lineTo(x + 4 * s, y + 14 * s);
  ctx.closePath();
  ctx.fill();
  if (bare) {
    ctx.strokeStyle = PALETTE.trunk;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, y - 8 * s);
    ctx.lineTo(x - 9 * s, y - 20 * s);
    ctx.moveTo(x, y - 8 * s);
    ctx.lineTo(x + 8 * s, y - 22 * s);
    ctx.stroke();
    return;
  }
  const canopy = (cx, cy, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  canopy(x + sway, y - 22 * s, 17 * s, PALETTE.canopy);
  canopy(x - 11 * s + sway, y - 14 * s, 12 * s, PALETTE.canopy);
  canopy(x + 11 * s + sway, y - 15 * s, 13 * s, PALETTE.canopy);
  canopy(x - 4 * s + sway, y - 26 * s, 10 * s, PALETTE.canopyLight);
  canopy(x + 6 * s + sway, y - 19 * s, 8 * s, PALETTE.canopyLight);
}

function drawRock(ctx, x, y, node) {
  const s = node.size;
  const spent = node.yieldLeft <= 0;
  ctx.fillStyle = spent ? '#7a7e86' : PALETTE.stone;
  ctx.beginPath();
  ctx.moveTo(x - 16 * s, y + 9 * s);
  ctx.lineTo(x - 11 * s, y - 6 * s);
  ctx.lineTo(x - 2 * s, y - 13 * s);
  ctx.lineTo(x + 9 * s, y - 10 * s);
  ctx.lineTo(x + 16 * s, y + 2 * s);
  ctx.lineTo(x + 12 * s, y + 10 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = PALETTE.stoneDark;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - 2 * s, y - 13 * s);
  ctx.lineTo(x + 1 * s, y + 2 * s);
  ctx.lineTo(x + 12 * s, y + 10 * s);
  ctx.stroke();
  if (spent) {
    ctx.strokeStyle = 'rgba(60,62,68,0.8)';
    ctx.beginPath();
    ctx.moveTo(x - 8 * s, y - 4 * s);
    ctx.lineTo(x + 4 * s, y + 6 * s);
    ctx.stroke();
  }
}

function drawBush(ctx, x, y, node) {
  const s = node.size;
  ctx.fillStyle = '#35603f';
  ctx.beginPath();
  ctx.arc(x, y - 4 * s, 13 * s, 0, Math.PI * 2);
  ctx.arc(x - 10 * s, y + 1 * s, 9 * s, 0, Math.PI * 2);
  ctx.arc(x + 10 * s, y + 1 * s, 9 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#47754f';
  ctx.beginPath();
  ctx.arc(x - 4 * s, y - 8 * s, 7 * s, 0, Math.PI * 2);
  ctx.fill();
  if (node.yieldLeft > 0) {
    ctx.fillStyle = PALETTE.berry;
    const spots = [[-8, -6], [2, -11], [8, -3], [-3, -2], [5, 3], [-11, 1]];
    for (const [dx, dy] of spots) {
      ctx.beginPath();
      ctx.arc(x + dx * s, y + dy * s, 2.6 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTuft(ctx, x, y, node) {
  const s = node.size;
  const spent = node.yieldLeft <= 0;
  ctx.strokeStyle = spent ? 'rgba(140,150,90,0.55)' : PALETTE.fiber;
  ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x + i * 3 * s, y + 6 * s);
    ctx.quadraticCurveTo(x + i * 4.5 * s, y - 4 * s, x + i * 6 * s, y - (spent ? 6 : 13) * s);
    ctx.stroke();
  }
}

function drawCampfire(ctx, x, y, t) {
  // A warm pool of light on the ground, so the fire reads even at noon.
  const glow = ctx.createRadialGradient(x, y, 4, x, y, 46);
  glow.addColorStop(0, 'rgba(246,179,82,0.4)');
  glow.addColorStop(1, 'rgba(246,179,82,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 46, 0, Math.PI * 2);
  ctx.fill();
  // Stone ring.
  ctx.fillStyle = PALETTE.stoneDark;
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 15, y + Math.sin(a) * 9, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Logs.
  ctx.strokeStyle = PALETTE.woodDark;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 11, y + 6);
  ctx.lineTo(x + 11, y - 2);
  ctx.moveTo(x + 11, y + 6);
  ctx.lineTo(x - 11, y - 2);
  ctx.stroke();
  drawFlame(ctx, x, y - 2, 1.35, t);
}

function drawTorch(ctx, x, y, t) {
  ctx.strokeStyle = PALETTE.woodDark;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y + 14);
  ctx.lineTo(x, y - 12);
  ctx.stroke();
  ctx.fillStyle = '#3a2c1c';
  ctx.fillRect(x - 4, y - 17, 8, 7);
  drawFlame(ctx, x, y - 18, 0.62, t);
}

function drawFlame(ctx, x, y, scale, t) {
  const flick = Math.sin(t * 9) * 0.12 + Math.sin(t * 23) * 0.06;
  const h = 22 * scale * (1 + flick);
  const w = 9 * scale;
  const flame = (height, width, color, lean) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - width, y);
    ctx.quadraticCurveTo(x - width * 0.7, y - height * 0.55, x + lean, y - height);
    ctx.quadraticCurveTo(x + width * 0.7, y - height * 0.55, x + width, y);
    ctx.quadraticCurveTo(x, y + 3 * scale, x - width, y);
    ctx.fill();
  };
  flame(h, w, PALETTE.ember, Math.sin(t * 5) * 2);
  flame(h * 0.66, w * 0.62, PALETTE.emberBright, Math.sin(t * 7 + 1) * 1.4);
  flame(h * 0.36, w * 0.34, '#f9dc8a', 0);
  // Rising embers.
  ctx.fillStyle = 'rgba(246,179,82,0.85)';
  for (let i = 0; i < 3; i += 1) {
    const rise = ((t * 14 + i * 9) % 26) * scale;
    ctx.beginPath();
    ctx.arc(x + Math.sin(t * 3 + i * 2) * 4 * scale, y - 8 * scale - rise, 1.4 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWall(ctx, s) {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  // Five upright planks with gaps, braced by a crossbar — a fence, not a log.
  for (let i = 0; i < 5; i += 1) {
    const px = -26 + i * 11;
    ctx.fillStyle = i % 2 ? PALETTE.wood : '#96683c';
    ctx.fillRect(px, -11, 9, 22);
    ctx.fillStyle = 'rgba(70,45,25,0.35)';
    ctx.fillRect(px, -11, 9, 3);
  }
  ctx.fillStyle = PALETTE.woodDark;
  ctx.fillRect(-28, -3, 56, 5);
  ctx.restore();
}

function drawLeanTo(ctx, x, y) {
  // A thatch tent seen from above: two roof slopes meeting at a ridge,
  // a dark opening at the front, and a bedroll peeking out.
  ctx.fillStyle = '#8a6b3a';
  ctx.beginPath();
  ctx.moveTo(x - 32, y + 18);
  ctx.lineTo(x, y - 22);
  ctx.lineTo(x + 32, y + 18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a8874f';
  ctx.beginPath();
  ctx.moveTo(x, y - 22);
  ctx.lineTo(x + 32, y + 18);
  ctx.lineTo(x, y + 18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(110,82,40,0.75)';
  ctx.lineWidth = 1.4;
  for (let i = 1; i < 4; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x - 32 + i * 8, y + 18 - i * 10);
    ctx.lineTo(x + i * 8, y + 18);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 32 - i * 8, y + 18 - i * 10);
    ctx.lineTo(x + 32 - i * 8 - 8, y + 18);
    ctx.stroke();
  }
  // The opening and the bedroll.
  ctx.fillStyle = '#241a12';
  ctx.beginPath();
  ctx.moveTo(x - 9, y + 18);
  ctx.lineTo(x, y + 2);
  ctx.lineTo(x + 9, y + 18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7a4a63';
  roundRect(ctx, x - 7, y + 13, 14, 6, 3);
  ctx.fill();
  // Ridge pole.
  ctx.strokeStyle = PALETTE.woodDark;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y - 24);
  ctx.lineTo(x, y + 4);
  ctx.stroke();
}

function drawHound(ctx, hound, t) {
  ctx.save();
  ctx.translate(hound.x, hound.y);
  ctx.rotate(hound.facing);
  ctx.scale(1.3, 1.3);
  const hurt = t - hound.hurtAt < 0.2;
  const body = hurt ? '#7a5a76' : '#5b5480';
  const legSwing = hound.dead ? 0 : Math.sin(hound.walkCycle) * 4;
  ctx.strokeStyle = body;
  ctx.lineWidth = 3.4;
  // Legs.
  ctx.beginPath();
  ctx.moveTo(-9, 5);
  ctx.lineTo(-9 + legSwing, 12);
  ctx.moveTo(8, 5);
  ctx.lineTo(8 - legSwing, 12);
  ctx.moveTo(-9, -5);
  ctx.lineTo(-9 - legSwing, -12);
  ctx.moveTo(8, -5);
  ctx.lineTo(8 + legSwing, -12);
  ctx.stroke();
  // Body.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tail.
  ctx.strokeStyle = body;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-15, 0);
  ctx.quadraticCurveTo(-23, -3 + Math.sin(hound.walkCycle * 0.7) * 2, -26, 2);
  ctx.stroke();
  // Head, ears, snout.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(16, 0, 8, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(20, -3);
  ctx.lineTo(27, 0);
  ctx.lineTo(20, 3);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(11, -5);
  ctx.lineTo(13, -11);
  ctx.lineTo(16, -5);
  ctx.closePath();
  ctx.moveTo(11, 5);
  ctx.lineTo(13, 11);
  ctx.lineTo(16, 5);
  ctx.closePath();
  ctx.fill();
  // A moonlit rim along the back, so the silhouette reads against the dark.
  ctx.strokeStyle = 'rgba(150,165,210,0.8)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, -1, 15, 7.5, 0, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  // A warm rim on the snout side — firelight catching the head as it paces.
  ctx.strokeStyle = 'rgba(246,179,82,0.55)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(16, 0, 7.6, 5.6, 0, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.stroke();
  // Glowing eyes — the thing you see first in the dark.
  if (!hound.dead) {
    ctx.fillStyle = 'rgba(255,176,58,0.45)';
    ctx.beginPath();
    ctx.arc(19, -2.6, 5.2, 0, Math.PI * 2);
    ctx.arc(19, 2.6, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.houndEye;
    ctx.beginPath();
    ctx.arc(19, -2.6, 2.2, 0, Math.PI * 2);
    ctx.arc(19, 2.6, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---- HUD pieces ---------------------------------------------------------------

function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(242,230,207,0.94)';
  ctx.strokeStyle = PALETTE.parchmentEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, fraction, color) {
  ctx.save();
  ctx.fillStyle = 'rgba(43,33,24,0.18)';
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = color;
  const filled = Math.max(h, w * clamp(fraction, 0, 1));
  if (fraction > 0) {
    roundRect(ctx, x, y, filled, h, h / 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHeart(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = PALETTE.health;
  ctx.beginPath();
  ctx.moveTo(x, y + 7);
  ctx.bezierCurveTo(x - 11, y - 2, x - 6, y - 10, x, y - 4);
  ctx.bezierCurveTo(x + 6, y - 10, x + 11, y - 2, x, y + 7);
  ctx.fill();
  ctx.restore();
}

function drawBerryIcon(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = PALETTE.berry;
  ctx.beginPath();
  ctx.arc(x - 3, y + 1, 4.6, 0, Math.PI * 2);
  ctx.arc(x + 4, y + 2, 4.2, 0, Math.PI * 2);
  ctx.arc(x, y - 3, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#47754f';
  ctx.beginPath();
  ctx.ellipse(x + 2, y - 8, 4.5, 2.2, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDayDial(ctx, cx, cy, clock) {
  ctx.save();
  ctx.fillStyle = 'rgba(242,230,207,0.94)';
  ctx.strokeStyle = PALETTE.parchmentEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // The sun rides the top half by day; the moon the bottom by night.
  const angle = Math.PI * (0.08 + clock.phase * 0.84);
  const orbX = cx + Math.cos(angle) * 20;
  const orbY = cy - Math.sin(angle) * 14;
  const night = phaseLabel(clock) === 'Night';
  if (night) {
    ctx.fillStyle = '#8d9bc4';
    ctx.beginPath();
    ctx.arc(orbX, orbY + 16, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(242,230,207,0.94)';
    ctx.beginPath();
    ctx.arc(orbX + 3, orbY + 14, 5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = PALETTE.emberBright;
    ctx.beginPath();
    ctx.arc(orbX, orbY, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.ember;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(orbX + Math.cos(a) * 8.5, orbY + Math.sin(a) * 8.5);
      ctx.lineTo(orbX + Math.cos(a) * 11, orbY + Math.sin(a) * 11);
      ctx.stroke();
    }
  }
  ctx.fillStyle = INK;
  ctx.font = `700 12px ${FONT.hud}`;
  ctx.textAlign = 'center';
  ctx.fillText(`Day ${clock.day}`, cx, cy + 22);
  ctx.font = `11px ${FONT.hud}`;
  ctx.fillText(phaseLabel(clock), cx, cy + 48);
  ctx.restore();
}

const SLOT_DEFS = [
  { resource: 'wood', label: 'Wood' },
  { resource: 'stone', label: 'Stone' },
  { resource: 'berry', label: 'Berries' },
  { resource: 'fiber', label: 'Fiber' },
  { resource: 'stew', label: 'Stew' },
  { resource: 'pelt', label: 'Pelts' },
];

function drawHotbar(ctx, game) {
  const slot = 60;
  const gap = 8;
  const total = SLOT_DEFS.length * slot + (SLOT_DEFS.length - 1) * gap;
  const x0 = (VIEW.width - total) / 2;
  const y0 = VIEW.height - slot - 14;
  SLOT_DEFS.forEach((def, i) => {
    const x = x0 + i * (slot + gap);
    panel(ctx, x, y0, slot, slot);
    drawResourceIcon(ctx, def.resource, x + slot / 2, y0 + 20);
    ctx.save();
    ctx.fillStyle = INK;
    ctx.font = `700 14px ${FONT.hud}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(game.player.pack[def.resource]), x + slot / 2, y0 + 42);
    ctx.font = `9px ${FONT.hud}`;
    ctx.fillStyle = 'rgba(43,33,24,0.65)';
    ctx.fillText(def.label, x + slot / 2, y0 + slot - 5);
    ctx.restore();
  });
}

function drawResourceIcon(ctx, resource, x, y) {
  ctx.save();
  if (resource === 'wood') {
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 9, y + 5);
    ctx.lineTo(x + 9, y - 5);
    ctx.stroke();
    ctx.fillStyle = '#c9a06a';
    ctx.beginPath();
    ctx.arc(x + 9, y - 5, 3.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (resource === 'stone') {
    ctx.fillStyle = PALETTE.stone;
    ctx.beginPath();
    ctx.moveTo(x - 9, y + 6);
    ctx.lineTo(x - 5, y - 5);
    ctx.lineTo(x + 3, y - 8);
    ctx.lineTo(x + 9, y - 1);
    ctx.lineTo(x + 6, y + 6);
    ctx.closePath();
    ctx.fill();
  } else if (resource === 'berry') {
    drawBerryIcon(ctx, x, y);
  } else if (resource === 'fiber') {
    ctx.strokeStyle = PALETTE.fiber;
    ctx.lineWidth = 2.2;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + i * 4, y + 8);
      ctx.quadraticCurveTo(x + i * 6, y, x + i * 8, y - 8);
      ctx.stroke();
    }
  } else if (resource === 'stew') {
    ctx.fillStyle = '#5d4a36';
    ctx.beginPath();
    ctx.ellipse(x, y + 1, 11, 6, 0, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = PALETTE.ember;
    ctx.beginPath();
    ctx.ellipse(x, y + 1, 11, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 4);
    ctx.quadraticCurveTo(x - 6, y - 8, x - 4, y - 11);
    ctx.moveTo(x + 3, y - 4);
    ctx.quadraticCurveTo(x + 1, y - 8, x + 3, y - 11);
    ctx.stroke();
  } else if (resource === 'pelt') {
    ctx.fillStyle = PALETTE.hound;
    ctx.beginPath();
    ctx.ellipse(x, y, 10, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.houndEye;
    ctx.beginPath();
    ctx.arc(x + 6, y - 1.5, 1.3, 0, Math.PI * 2);
    ctx.arc(x + 6, y + 1.5, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines += 1;
      if (lines >= maxLines) return;
      line = word;
    } else {
      line = trial;
    }
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}
