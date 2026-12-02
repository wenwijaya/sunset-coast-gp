// Everything the player sees: the coastal circuit from above, the four cars in their
// own silhouettes, dust and skid smoke, and a HUD that stays off the road — lap,
// position, speed, times and a minimap — plus the title, countdown, pause and
// results screens. The camera follows the player's car.
import { CAR, FONT, LAPS, PALETTE, ROAD_HALF, WORLD } from './config.js';
import { PHASE_COUNTDOWN, PHASE_DONE, PHASE_RACE } from './world.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

/** Logical canvas size the layout is drawn for; the canvas scales to the window. */
const VIEW_W = 1280;
const VIEW_H = 720;
const CAMERA_SCALE = 0.62;

const ORDINALS = ['1st', '2nd', '3rd', '4th'];

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function kmh(speed) {
  return Math.round(Math.abs(speed) * 0.42);
}

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  const grassDots = [];
  {
    // Deterministic scenery: a seeded scatter of grass tufts and sand patches so the
    // land reads as coast, not flat colour. Fixed at boot, not per frame.
    let seed = 1234567;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 900; i += 1) {
      grassDots.push({ x: rnd() * WORLD.width, y: rnd() * WORLD.height, r: 2 + rnd() * 5, dark: rnd() < 0.5 });
    }
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  function drawTrack(camX, camY) {
    const pts = track.points;
    const n = track.count;
    // Sea along the top edge and a sandy shore, so the circuit reads as a coast.
    ctx.fillStyle = PALETTE.sea;
    ctx.fillRect(camX - 40, camY - 40, WORLD.width + 80, 260);
    ctx.fillStyle = PALETTE.seaDeep;
    for (let i = 0; i < 26; i += 1) {
      const wx = ((i * 197) % WORLD.width) + 60;
      const wy = 40 + ((i * 89) % 150);
      ctx.beginPath();
      ctx.ellipse(wx, wy, 60 + (i % 3) * 22, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(camX - 40, 230, WORLD.width + 80, 34);
    // Grass.
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(camX - 40, camY - 40, WORLD.width + 80, WORLD.height + 80);
    for (const dot of grassDots) {
      ctx.fillStyle = dot.dark ? PALETTE.grassDark : 'rgba(255,255,255,0.05)';
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Asphalt: a wide dark stroke under a narrower road stroke, then the centre line.
    const trace = (width, style) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i <= n; i += 1) ctx.lineTo(pts[i % n].x, pts[i % n].y);
      ctx.closePath();
      ctx.stroke();
    };
    trace(ROAD_HALF * 2 + 14, PALETTE.asphaltEdge);
    trace(ROAD_HALF * 2, PALETTE.asphalt);
    // Red/white curbs on the outside of the sharpest corners.
    for (let i = 0; i < n; i += 8) {
      const curve = Math.abs(track.curvatureAhead(i, 10));
      if (curve < 0.35) continue;
      const a = track.angle[i];
      const nx = -Math.sin(a);
      const ny = Math.cos(a);
      const side = track.curvatureAhead(i, 10) > 0 ? -1 : 1;
      const p = pts[i];
      ctx.fillStyle = Math.floor(i / 8) % 2 === 0 ? PALETTE.curbRed : PALETTE.curbWhite;
      ctx.fillRect(p.x + nx * side * (ROAD_HALF + 2) - 7, p.y + ny * side * (ROAD_HALF + 2) - 7, 14, 14);
    }
    // Dashed centre line.
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 30]);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i <= n; i += 1) ctx.lineTo(pts[i % n].x, pts[i % n].y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    // Start/finish: a checkered band across the road at sample 0.
    const p0 = pts[0];
    const a0 = track.angle[0];
    const nx0 = -Math.sin(a0);
    const ny0 = Math.cos(a0);
    const cell = 12;
    for (let row = -2; row < 2; row += 1) {
      for (let col = 0; col < Math.ceil((ROAD_HALF * 2) / cell); col += 1) {
        const dark = (row + col) % 2 === 0;
        ctx.fillStyle = dark ? '#111111' : '#f5f3ea';
        const cx = p0.x + Math.cos(a0) * row * cell + nx0 * (-ROAD_HALF + col * cell);
        const cy = p0.y + Math.sin(a0) * row * cell + ny0 * (-ROAD_HALF + col * cell);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a0);
        ctx.fillRect(0, 0, cell, cell);
        ctx.restore();
      }
    }
  }

  /** One car, top-down, in its own silhouette: formula, hatch, pickup or coupe. */
  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    const l = CAR.length;
    const w = CAR.width;
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.roundRect(-l / 2 + 3, -w / 2 + 4, l, w, 8);
    ctx.fill();
    // Wheels.
    ctx.fillStyle = '#14161a';
    const wheel = (x, y) => ctx.fillRect(x, y, 10, 5);
    wheel(-l / 2 + 6, -w / 2 - 2);
    wheel(-l / 2 + 6, w / 2 - 3);
    wheel(l / 2 - 16, -w / 2 - 2);
    wheel(l / 2 - 16, w / 2 - 3);
    // Body by shape.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    if (car.shape === 'formula') {
      ctx.moveTo(l / 2, 0);
      ctx.lineTo(l / 2 - 10, -w / 2 + 4);
      ctx.lineTo(-l / 2 + 8, -w / 2 + 2);
      ctx.lineTo(-l / 2, -w / 2 + 6);
      ctx.lineTo(-l / 2, w / 2 - 6);
      ctx.lineTo(-l / 2 + 8, w / 2 - 2);
      ctx.lineTo(l / 2 - 10, w / 2 - 4);
      ctx.closePath();
    } else if (car.shape === 'pickup') {
      ctx.roundRect(-l / 2, -w / 2, l, w, 4);
    } else {
      ctx.roundRect(-l / 2, -w / 2, l, w, 9);
    }
    ctx.fill();
    // Cabin / cockpit.
    ctx.fillStyle = car.dark;
    if (car.shape === 'formula') {
      ctx.beginPath();
      ctx.ellipse(-2, 0, 11, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#101418';
      ctx.beginPath();
      ctx.ellipse(2, 0, 6, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Rear wing.
      ctx.fillStyle = car.dark;
      ctx.fillRect(-l / 2 - 2, -w / 2 - 2, 5, w + 4);
    } else if (car.shape === 'pickup') {
      ctx.fillRect(-l / 2 + 8, -w / 2 + 4, 12, w - 8);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(l / 2 - 18, -w / 2 + 4, 14, w - 8);
    } else {
      ctx.beginPath();
      ctx.roundRect(-8, -w / 2 + 4, 20, w - 8, 5);
      ctx.fill();
      ctx.fillStyle = '#101418';
      ctx.beginPath();
      ctx.roundRect(4, -w / 2 + 6, 8, w - 12, 3);
      ctx.fill();
    }
    // Headlight dots at the nose.
    ctx.fillStyle = '#fff8c9';
    ctx.fillRect(l / 2 - 3, -w / 2 + 5, 3, 4);
    ctx.fillRect(l / 2 - 3, w / 2 - 9, 3, 4);
    ctx.restore();
  }

  function drawParticles(particles) {
    for (const p of particles) {
      const alpha = Math.max(0, p.life / p.maxLife) * 0.6;
      ctx.fillStyle = p.color.replace(/[\d.]+\)$/, `${alpha})`);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - p.life / p.maxLife), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** The minimap: the whole loop with four dots, bottom-right. */
  function drawMinimap(state) {
    const mw = 220;
    const mh = 144;
    const mx = VIEW_W - mw - 18;
    const my = VIEW_H - mh - 18;
    const scale = Math.min(mw / WORLD.width, mh / WORLD.height);
    const ox = mx + (mw - WORLD.width * scale) / 2;
    const oy = my + (mh - WORLD.height * scale) / 2;
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 10);
    ctx.fill();
    ctx.strokeStyle = '#8b93a3';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.points.forEach((p, i) => {
      const x = ox + p.x * scale;
      const y = oy + p.y * scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of state.cars) {
      ctx.fillStyle = car === state.player ? '#ffffff' : car.color;
      ctx.beginPath();
      ctx.arc(ox + car.x * scale, oy + car.y * scale, car === state.player ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
  }

  function drawHUD(state) {
    const player = state.player;
    // Lap + position, top-left.
    panel(16, 14, 250, 86);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 30px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 30, 50);
    ctx.font = `700 26px ${FONT}`;
    ctx.fillStyle = state.position === 1 ? PALETTE.gold : PALETTE.text;
    ctx.fillText(ORDINALS[state.position - 1], 180, 50);
    ctx.font = `400 15px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Time ${formatTime(state.time)}`, 30, 76);
    ctx.fillText(`Best ${formatTime(state.bestLap)}`, 150, 76);
    // Speed, top-right.
    panel(VIEW_W - 196, 14, 180, 86);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 40px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(kmh(player.speed)), VIEW_W - 66, 58);
    ctx.font = `400 15px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('km/h', VIEW_W - 30, 58);
    ctx.textAlign = 'left';
    ctx.fillText(player.offRoad ? 'OFF TRACK' : player.drift > 0.3 ? 'DRIFT!' : 'ON TRACK', VIEW_W - 182, 76);
    // Last lap, bottom-left.
    panel(16, VIEW_H - 64, 250, 48);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 15px ${FONT}`;
    ctx.fillText(`Last lap  ${formatTime(state.lastLap)}`, 30, VIEW_H - 34);
    drawMinimap(state);
    // Banner (GO!, LAP 2, FINAL LAP, FINISH!).
    if (state.bannerTime > 0 && state.banner) {
      ctx.font = `800 54px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillText(state.banner, VIEW_W / 2 + 3, 133);
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText(state.banner, VIEW_W / 2, 130);
      ctx.textAlign = 'left';
    }
  }

  function drawTitle(state, bestLap) {
    ctx.fillStyle = 'rgba(10, 16, 24, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `800 64px ${FONT}`;
    ctx.fillText('SUNSET COAST GP', VIEW_W / 2, 180);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `400 24px ${FONT}`;
    ctx.fillText('Three laps around the coast. Beat Mira, Danu and Sari.', VIEW_W / 2, 226);
    ctx.font = `400 19px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Arrow keys / WASD to drive  •  Space to drift  •  P to pause  •  R to restart', VIEW_W / 2, 268);
    if (bestLap > 0) {
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(`Best lap ${formatTime(bestLap)}`, VIEW_W / 2, 300);
    }
    // Start button.
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.roundRect(VIEW_W / 2 - 130, 330, 260, 62, 12);
    ctx.fill();
    ctx.fillStyle = '#1a1a1a';
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText('START RACE', VIEW_W / 2, 370);
    ctx.textAlign = 'left';
    state.startButton = { x: (VIEW_W / 2 - 130) / VIEW_W, y: 330 / VIEW_H, w: 260 / VIEW_W, h: 62 / VIEW_H };
  }

  function drawCountdown(state) {
    const n = Math.ceil(state.countdown);
    ctx.textAlign = 'center';
    ctx.font = `800 110px ${FONT}`;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(String(n), VIEW_W / 2 + 4, 304);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(String(n), VIEW_W / 2, 300);
    ctx.font = `400 22px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Get ready…', VIEW_W / 2, 350);
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 16, 24, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 52px ${FONT}`;
    ctx.fillText('PAUSED', VIEW_W / 2, 330);
    ctx.font = `400 20px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('P to resume  •  R to restart', VIEW_W / 2, 372);
    ctx.textAlign = 'left';
  }

  function drawResults(state) {
    ctx.fillStyle = 'rgba(10, 16, 24, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `800 46px ${FONT}`;
    ctx.fillText(state.position === 1 ? 'YOU WIN!' : `FINISHED ${ORDINALS[state.position - 1].toUpperCase()}`, VIEW_W / 2, 150);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `400 20px ${FONT}`;
    ctx.fillText(`Total time ${formatTime(state.player.finishTime)}  •  Best lap ${formatTime(state.bestLap)}`, VIEW_W / 2, 192);
    // Standings table.
    const rows = [...state.finishedOrder].sort((a, b) => a.finishTime - b.finishTime);
    const tableX = VIEW_W / 2 - 240;
    let y = 240;
    ctx.font = `400 21px ${FONT}`;
    rows.forEach((car, i) => {
      const isPlayer = car === state.player;
      ctx.fillStyle = isPlayer ? PALETTE.gold : PALETTE.text;
      ctx.textAlign = 'left';
      ctx.fillText(`${i + 1}.  ${car.name}`, tableX, y);
      ctx.textAlign = 'right';
      ctx.fillText(formatTime(car.finishTime), tableX + 480, y);
      y += 36;
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 19px ${FONT}`;
    ctx.fillText('Press Enter or click to race again', VIEW_W / 2, y + 30);
    ctx.textAlign = 'left';
    state.againButton = { x: 0, y: 0, w: 1, h: 1 };
  }

  /**
   * Draw one frame. `screen` is one of SCREEN_TITLE / PLAY / PAUSED / OVER, `state`
   * the world state, `bestLap` the stored best lap for the title screen.
   */
  function draw(state, screen, bestLap) {
    const scaleX = canvas.width / VIEW_W;
    const scaleY = canvas.height / VIEW_H;
    const scale = Math.min(scaleX, scaleY);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    // Letterbox: keep the 1280x720 layout centred on any window.
    const offsetX = (canvas.width / scale - VIEW_W) / 2;
    const offsetY = (canvas.height / scale - VIEW_H) / 2;
    ctx.translate(offsetX, offsetY);
    ctx.clearRect(-offsetX, -offsetY, VIEW_W + offsetX * 2, VIEW_H + offsetY * 2);

    // Camera follows the player, clamped to the world.
    const player = state.player;
    const viewWorldW = VIEW_W / CAMERA_SCALE;
    const viewWorldH = VIEW_H / CAMERA_SCALE;
    let camX = player.x - viewWorldW / 2;
    let camY = player.y - viewWorldH / 2;
    camX = Math.max(-80, Math.min(WORLD.width - viewWorldW + 80, camX));
    camY = Math.max(-80, Math.min(WORLD.height - viewWorldH + 80, camY));

    ctx.save();
    // World space: translate so the camera's top-left lands at the view's top-left.
    ctx.scale(CAMERA_SCALE, CAMERA_SCALE);
    ctx.translate(-camX, -camY);
    drawTrack(camX, camY);
    drawParticles(state.particles);
    // Draw the back markers first so the leaders paint on top.
    const sorted = [...state.cars].sort((a, b) => a.totalProgress - b.totalProgress);
    for (const car of sorted) drawCar(car);
    ctx.restore();

    // Screen-space overlays.
    if (screen === SCREEN_TITLE) {
      drawHUD(state);
      drawTitle(state, bestLap);
    } else if (screen === SCREEN_PAUSED) {
      drawHUD(state);
      drawPaused();
    } else if (screen === SCREEN_OVER) {
      drawResults(state);
    } else {
      drawHUD(state);
      if (state.phase === PHASE_COUNTDOWN) drawCountdown(state);
    }
  }

  return { draw, viewSize: { w: VIEW_W, h: VIEW_H } };
}
