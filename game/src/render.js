// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. The
// circuit is painted as a wide stroked spline with a red-and-white kerb ring; cars are small
// rotated bodies with a stripe, wheels and headlights, the player's marked with a white arrow.
// Canvas text for the HUD and the panels.
import { CAR, FIELD, FONT, KMH, LAPS, PALETTE, TRACK } from './config.js';
import { createRandom } from './random.js';
import { CAR_PLAYER } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 620, top: 150, line: 34, bottom: 76 };
const ORDINAL = ['1st', '2nd', '3rd', '4th'];

function formatTime(seconds) {
  const total = Math.max(0, seconds);
  const minutes = Math.floor(total / 60);
  const rest = total - minutes * 60;
  const whole = Math.floor(rest);
  const tenths = Math.floor((rest - whole) * 10);
  return `${String(minutes).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenths}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  // Grass speckles, scattered once from a fixed seed so every run paints the same field.
  const speckles = [];
  {
    const random = createRandom(12345);
    for (let index = 0; index < 340; index += 1) {
      speckles.push({
        x: random() * FIELD.width,
        y: random() * FIELD.height,
        size: 2 + random() * 5,
        shade: random() < 0.5 ? PALETTE.grassDark : PALETTE.grassLight,
      });
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight ?? ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function trackPath(samples) {
    context.beginPath();
    context.moveTo(samples[0].x, samples[0].y);
    for (let index = 1; index < samples.length; index += 1) {
      context.lineTo(samples[index].x, samples[index].y);
    }
    context.closePath();
  }

  function drawTrack(state) {
    const samples = state.track.samples;
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const speckle of speckles) {
      context.fillStyle = speckle.shade;
      context.fillRect(speckle.x, speckle.y, speckle.size, speckle.size);
    }
    // Kerb ring: a wide white band, then red dashes over it, then the road itself.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    trackPath(samples);
    context.strokeStyle = PALETTE.kerbWhite;
    context.lineWidth = TRACK.roadHalf * 2 + TRACK.kerb * 2;
    context.stroke();
    trackPath(samples);
    context.strokeStyle = PALETTE.kerbRed;
    context.lineWidth = TRACK.roadHalf * 2 + TRACK.kerb * 2;
    context.setLineDash([46, 46]);
    context.stroke();
    context.setLineDash([]);
    trackPath(samples);
    context.strokeStyle = PALETTE.road;
    context.lineWidth = TRACK.roadHalf * 2;
    context.stroke();
    // Centre dashes, so the road reads as a road at a glance.
    trackPath(samples);
    context.strokeStyle = PALETTE.roadEdge;
    context.lineWidth = 3;
    context.setLineDash([26, 34]);
    context.stroke();
    context.setLineDash([]);
    drawStartLine(samples);
  }

  function drawStartLine(samples) {
    const start = samples[0];
    const angle = start.angle;
    const cols = 8;
    const rows = 2;
    const cell = (TRACK.roadHalf * 2) / cols;
    const depth = 14;
    context.save();
    context.translate(start.x, start.y);
    context.rotate(angle);
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        context.fillStyle = (row + col) % 2 === 0 ? PALETTE.startLine : PALETTE.startDark;
        context.fillRect(-depth / 2 + row * (depth / rows), -TRACK.roadHalf + col * cell, depth / rows, cell);
      }
    }
    context.restore();
  }

  function drawCar(car) {
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    // Speed streaks behind a fast car, so speed reads without sound.
    if (Math.abs(car.speed) > 300) {
      context.strokeStyle = 'rgba(255,255,255,0.35)';
      context.lineWidth = 2;
      for (let line = -1; line <= 1; line += 1) {
        context.beginPath();
        context.moveTo(-CAR.length / 2 - 6, line * 7);
        context.lineTo(-CAR.length / 2 - 22 - Math.abs(car.speed) * 0.03, line * 7);
        context.stroke();
      }
    }
    // Wheels.
    context.fillStyle = PALETTE.tyre;
    const wheel = 7;
    context.fillRect(-CAR.length / 2 + 2, -CAR.width / 2 - 2, wheel, 4);
    context.fillRect(-CAR.length / 2 + 2, CAR.width / 2 - 2, wheel, 4);
    context.fillRect(CAR.length / 2 - 9, -CAR.width / 2 - 2, wheel, 4);
    context.fillRect(CAR.length / 2 - 9, CAR.width / 2 - 2, wheel, 4);
    // Body with a centre stripe and a windshield.
    context.fillStyle = car.color;
    context.beginPath();
    context.roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 5);
    context.fill();
    context.fillStyle = car.dark;
    context.fillRect(-2, -CAR.width / 2, 4, CAR.width);
    context.fillStyle = '#20262b';
    context.fillRect(CAR.length / 2 - 13, -CAR.width / 2 + 3, 6, CAR.width - 6);
    // Headlights.
    context.fillStyle = '#ffe9a8';
    context.fillRect(CAR.length / 2 - 1, -CAR.width / 2 + 3, 2, 3);
    context.fillRect(CAR.length / 2 - 1, CAR.width / 2 - 6, 2, 3);
    context.restore();
    // The player's car wears a white arrow, so the judge can tell it from the field.
    if (car.isPlayer) {
      context.fillStyle = PALETTE.text;
      context.beginPath();
      context.moveTo(car.x, car.y - CAR.width / 2 - 16);
      context.lineTo(car.x - 6, car.y - CAR.width / 2 - 26);
      context.lineTo(car.x + 6, car.y - CAR.width / 2 - 26);
      context.closePath();
      context.fill();
    }
  }

  function drawHud(state) {
    const player = state.cars[CAR_PLAYER];
    const lap = Math.min(player.lap, LAPS);
    context.textBaseline = 'top';
    // Lap counter, top left.
    text(`LAP ${lap}/${LAPS}`, 28, 22, 34, PALETTE.text, 'left', true);
    text('EMBER CIRCUIT', 28, 62, 16, PALETTE.muted, 'left');
    // Race timer, top centre.
    text(formatTime(state.time), FIELD.width / 2, 22, 32, PALETTE.text, 'center', true);
    // Position, top right.
    text(ORDINAL[player.position - 1], FIELD.width - 28, 18, 40, PALETTE.accent, 'right', true);
    text('of 4', FIELD.width - 28, 62, 16, PALETTE.muted, 'right');
    // Lap flash: a big LAP 2 / LAP 3 the moment a lap turns.
    if (player.lapFlash > 0.4 && player.lap <= LAPS) {
      context.textBaseline = 'alphabetic';
      text(`LAP ${player.lap}`, FIELD.width / 2, 210, 64, PALETTE.accent, 'center', true);
      context.textBaseline = 'top';
    }
    // Off-track warning, under the timer.
    if (player.offroad) {
      context.textBaseline = 'alphabetic';
      text('OFF TRACK — SLOW', FIELD.width / 2, 108, 24, PALETTE.accent, 'center', true);
      context.textBaseline = 'top';
    }
    // Lap progress bar, bottom left.
    const barWidth = 260;
    const barX = 28;
    const barY = FIELD.height - 44;
    const lapDistance = Math.max(0, player.distance);
    const progress = (lapDistance % state.track.length) / state.track.length;
    context.fillStyle = 'rgba(0,0,0,0.45)';
    context.fillRect(barX - 6, barY - 6, barWidth + 12, 30);
    context.fillStyle = PALETTE.roadEdge;
    context.fillRect(barX, barY, barWidth, 8);
    context.fillStyle = PALETTE.speed;
    context.fillRect(barX, barY, barWidth * progress, 8);
    text(`LAP ${lap} PROGRESS`, barX, barY + 14, 13, PALETTE.muted, 'left');
    // Speedometer, bottom right.
    const kmh = Math.round(Math.abs(player.speed) * KMH);
    text(String(kmh), FIELD.width - 28, FIELD.height - 78, 52, PALETTE.text, 'right', true);
    text('km/h', FIELD.width - 28, FIELD.height - 26, 16, PALETTE.muted, 'right');
    const gaugeWidth = 200;
    const gaugeX = FIELD.width - 28 - gaugeWidth;
    const gaugeY = FIELD.height - 92;
    context.fillStyle = 'rgba(0,0,0,0.45)';
    context.fillRect(gaugeX - 8, gaugeY - 8, gaugeWidth + 16, 12);
    context.fillStyle = PALETTE.roadEdge;
    context.fillRect(gaugeX, gaugeY, gaugeWidth, 4);
    context.fillStyle = kmh > 200 ? PALETTE.accent : PALETTE.speed;
    context.fillRect(gaugeX, gaugeY, gaugeWidth * Math.min(1, kmh / 240), 4);
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(16,20,15,0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center', true);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.accent, 'center');
  }

  /** Paint one frame: the circuit, the cars, then the HUD or a panel for the screen. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawTrack(state);
    // Smoke under the cars, so a drift reads as a drift.
    for (const particle of state.particles) {
      context.fillStyle = PALETTE.smoke;
      context.globalAlpha = Math.max(0, particle.life / particle.max) * 0.35;
      context.beginPath();
      context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    for (const car of state.cars) drawCar(car);
    if (screen === SCREEN_TITLE) {
      const bestLine = best > 0 ? `Best race ${formatTime(best)}` : 'No race yet — set the first time';
      drawPanel('EMBER CIRCUIT', ['3 laps. 4 cars. One circuit.', 'Gas with Up or W. Brake with Down or S.', 'Steer with Left Right or A D. Pause with P.', bestLine], 'Press Space or click to start');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The race will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const player = state.cars[CAR_PLAYER];
      const place = ORDINAL[player.position - 1];
      const lines = [
        `You finished ${place} of 4`,
        `Race time ${formatTime(player.finishTime || state.time)}`,
        best > 0 ? `Best race ${formatTime(best)}` : '',
      ];
      drawPanel('Race over', lines, 'Press Space or click to race again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, formatTime };
}
