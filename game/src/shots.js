// The screenshot scenes behind ?shot=cover|race|overtake|finish. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot (aim at
// a point ahead on the centreline, lift off before a sharp corner), so the frame is what a real
// race looks like and the same seed always gives the same frame.
import { CAR, STEP } from './config.js';
import { CAR_PLAYER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const LIMIT_SECONDS = 240;
const LOOKAHEAD = 130;

/** Steer toward a point ahead on the centreline; lift off when the road bends hard ahead. */
function autopilot(state) {
  const player = state.cars[CAR_PLAYER];
  const track = state.track;
  const target = track.ahead(player.index, LOOKAHEAD, 0);
  const want = Math.atan2(target.y - player.y, target.x - player.x);
  let diff = want - player.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.5));
  const near = track.samples[(player.index + 26) % track.count];
  const far = track.samples[(player.index + 58) % track.count];
  let bend = far.angle - near.angle;
  while (bend > Math.PI) bend -= Math.PI * 2;
  while (bend < -Math.PI) bend += Math.PI * 2;
  const throttle = Math.abs(bend) > 0.45 && player.speed > 260 ? 0 : 1;
  return { throttle, steer };
}

function driveFor(world, seconds, stopWhen) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const events = world.step(STEP, autopilot(world.state));
    if (stopWhen && stopWhen(world.state, events)) return true;
    if (world.state.raceOver) return true;
  }
  return false;
}

/** Distance to the nearest AI car ahead of the player, in px; Infinity when none is close. */
function nearestAiAhead(state) {
  const player = state.cars[CAR_PLAYER];
  let best = Infinity;
  for (let slot = 1; slot < state.cars.length; slot += 1) {
    const car = state.cars[slot];
    const dist = Math.hypot(car.x - player.x, car.y - player.y);
    if (dist < best) best = dist;
  }
  return best;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best time to
 * show. Unknown names stage the cover.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'cover') {
    // The launch: just past the start line, the field still bunched, speed already up.
    driveFor(world, 1.2);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'race') {
    // Lap 2, in the right-hand curves, at speed.
    driveFor(world, LIMIT_SECONDS, (state) => state.cars[CAR_PLAYER].lap >= 2 && state.cars[CAR_PLAYER].index >= 100 && state.cars[CAR_PLAYER].index <= 170);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'overtake') {
    // Lap 2 on the top straight, a rival close ahead to pass.
    driveFor(world, LIMIT_SECONDS, (state) => {
      const player = state.cars[CAR_PLAYER];
      return player.lap >= 2 && player.index >= 5 && player.index <= 55 && nearestAiAhead(state) < 170;
    });
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'finish') {
    // The chequered flag: the player completes the third lap and the results panel shows.
    driveFor(world, LIMIT_SECONDS, (state) => state.raceOver);
    return { screen: SCREEN_OVER, best: world.state.cars[CAR_PLAYER].finishTime || 0 };
  }
  driveFor(world, 1.2);
  return { screen: SCREEN_PLAY, best: 0 };
}
