// The race rules and state, with no drawing and no browser in it: four cars on the circuit,
// their physics, the AI drivers, lap counting, positions, bumps and the smoke and speed lines
// the renderer paints. step() advances one fixed step and returns what happened as bit flags.
import { AI, CAR, FIELD, LAPS, STEP, TRACK } from './config.js';
import { createTrack } from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_BUMP = 4;

export const CAR_PLAYER = 0;

function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

function makeCar(color, dark, isPlayer) {
  return {
    color,
    dark,
    isPlayer,
    x: 0,
    y: 0,
    angle: 0,
    speed: 0,
    lap: 1,
    index: 0,
    distance: 0,
    progress: 0,
    position: 1,
    finished: false,
    finishTime: 0,
    offroad: false,
    drifting: false,
    lapFlash: 0,
  };
}

export function createWorld(random) {
  const track = createTrack();
  const cars = [
    makeCar('#ff5a2a', '#c73a12', true),
    makeCar('#2f7fe0', '#1d5cb0', false),
    makeCar('#37b24d', '#238a35', false),
    makeCar('#f2c233', '#c79a12', false),
  ];
  const particles = [];
  const state = {
    cars,
    track,
    time: 0,
    raceOver: false,
    winner: -1,
    particles,
  };

  /** Line the four cars up on the grid behind the start line, two by two. */
  function placeOnGrid() {
    const start = track.samples[0];
    const angle = start.angle;
    const nx = Math.cos(angle + Math.PI / 2);
    const ny = Math.sin(angle + Math.PI / 2);
    const bx = Math.cos(angle);
    const by = Math.sin(angle);
    for (let index = 0; index < cars.length; index += 1) {
      const car = cars[index];
      const row = Math.floor(index / 2);
      const side = index % 2 === 0 ? -1 : 1;
      car.x = start.x - bx * (row + 1) * 52 + nx * side * 26;
      car.y = start.y - by * (row + 1) * 52 + ny * side * 26;
      car.angle = angle;
      car.speed = 0;
      car.lap = 1;
      car.index = 0;
      // Distance along the track, in px: the grid sits behind the line, so it starts negative
      // and crosses zero at the start. A lap is one whole track length of it.
      car.distance = -((row + 1) * 52);
      car.progress = car.distance;
      car.position = index + 1;
      car.finished = false;
      car.finishTime = 0;
      car.offroad = false;
      car.drifting = false;
      car.lapFlash = 0;
    }
    state.time = 0;
    state.raceOver = false;
    state.winner = -1;
    particles.length = 0;
  }

  function reset() {
    placeOnGrid();
  }

  function addSmoke(car) {
    if (particles.length > 120) return;
    particles.push({
      x: car.x - Math.cos(car.angle) * 14 + (random() - 0.5) * 8,
      y: car.y - Math.sin(car.angle) * 14 + (random() - 0.5) * 8,
      vx: (random() - 0.5) * 18,
      vy: (random() - 0.5) * 18,
      life: 0.45,
      max: 0.45,
      size: 4 + random() * 4,
    });
  }

  function stepCar(car, dt, throttle, steer) {
    const near = track.nearest(car.x, car.y, car.index);
    car.index = near.index;
    car.offroad = near.dist > TRACK.roadHalf + 4;
    const top = car.offroad ? CAR.offroadMax : CAR.maxSpeed;
    const pull = car.offroad ? CAR.offroadAccel : 1;

    if (throttle > 0) car.speed += CAR.accel * pull * dt;
    else if (throttle < 0) {
      if (car.speed > 8) car.speed -= CAR.brake * dt;
      else car.speed -= CAR.reverseAccel * pull * dt;
    } else {
      // Rolling drag, stronger off the road.
      car.speed -= car.speed * (car.offroad ? 0.9 : 0.25) * dt;
    }
    if (car.speed > top) car.speed = top;
    if (car.speed < -CAR.maxReverse) car.speed = -CAR.maxReverse;
    if (Math.abs(car.speed) < 2 && throttle === 0) car.speed = 0;

    // Steering bites less at a standstill and at very high speed; a hard turn at speed
    // scrubs speed off, which is what makes braking early for a corner pay.
    const grip = Math.min(1, Math.abs(car.speed) / 60);
    const turn = steer * CAR.steerRate * grip * (1 - Math.min(0.45, Math.abs(car.speed) / (CAR.maxSpeed * 2.2))) * dt;
    car.angle = wrapAngle(car.angle + turn * Math.sign(car.speed || 1));
    car.drifting = Math.abs(steer) > 0.6 && Math.abs(car.speed) > 240;
    if (car.drifting) {
      car.speed -= car.speed * CAR.turnDrag * dt;
      addSmoke(car);
    }

    car.x += Math.cos(car.angle) * car.speed * dt;
    car.y += Math.sin(car.angle) * car.speed * dt;
    // The field edge only holds the car on screen: it never takes speed away, so a car
    // that slides along it can always steer back onto the road.
    if (car.x < 20) car.x = 20;
    if (car.x > FIELD.width - 20) car.x = FIELD.width - 20;
    if (car.y < 20) car.y = 20;
    if (car.y > FIELD.height - 20) car.y = FIELD.height - 20;
    if (car.lapFlash > 0) car.lapFlash -= dt;
  }

  /** Steer an AI car toward a point ahead on the centreline, on its own lane. The steering
   *  is proportional to the heading error, so the car holds a smooth line instead of
   *  sawing the wheel and scrubbing speed off in a drift every few frames. */
  function aiDrive(car, slot) {
    const target = track.ahead(car.index, AI.lookahead[slot], AI.lane[slot]);
    const want = Math.atan2(target.y - car.y, target.x - car.x);
    const diff = wrapAngle(want - car.angle);
    const steer = Math.max(-1, Math.min(1, diff * 2.5));
    // Rubber-band: a car far behind the player gets a little extra top speed.
    const behind = cars[CAR_PLAYER].progress - car.progress;
    let topShare = AI.speedShare[slot];
    if (behind > 260) topShare += AI.catchup;
    if (behind < -420) topShare -= 0.04;
    const throttle = car.speed < CAR.maxSpeed * topShare ? 1 : 0;
    return { throttle, steer };
  }

  function resolveBumps() {
    let bumped = false;
    for (let a = 0; a < cars.length; a += 1) {
      for (let b = a + 1; b < cars.length; b += 1) {
        const first = cars[a];
        const second = cars[b];
        const dx = second.x - first.x;
        const dy = second.y - first.y;
        const dist = Math.hypot(dx, dy);
        const min = CAR.radius * 2;
        if (dist > 0.01 && dist < min) {
          const push = (min - dist) / 2;
          const nx = dx / dist;
          const ny = dy / dist;
          first.x -= nx * push;
          first.y -= ny * push;
          second.x += nx * push;
          second.y += ny * push;
          const exchange = (first.speed - second.speed) * 0.25;
          first.speed -= exchange;
          second.speed += exchange;
          bumped = true;
        }
      }
    }
    return bumped;
  }

  /**
   * Laps and positions from the cars' distance along the track. Each step moves the nearest
   * sample by only a few places, so the wrapped index difference is the distance the car
   * really travelled — crossing the start line adds a little, it never jumps a whole lap.
   * Returns the running order and whether the player's lap turned this step.
   */
  function updateProgress(prevIndex) {
    let lapEvent = false;
    const spacing = track.length / track.count;
    for (let slot = 0; slot < cars.length; slot += 1) {
      const car = cars[slot];
      const near = track.nearest(car.x, car.y, car.index);
      let delta = near.index - prevIndex[slot];
      if (delta > track.count / 2) delta -= track.count;
      if (delta < -track.count / 2) delta += track.count;
      car.index = near.index;
      car.distance += delta * spacing;
      const newLap = Math.max(1, Math.floor(car.distance / track.length) + 1);
      if (newLap > car.lap) {
        car.lap = newLap;
        car.lapFlash = 1.2;
        if (car.isPlayer) lapEvent = true;
        if (newLap > LAPS && !car.finished) {
          car.finished = true;
          car.finishTime = state.time;
        }
      }
      // A finished car ranks by when it finished (earlier is better); a racing car
      // ranks by how far along the track it is.
      car.progress = car.finished
        ? (LAPS + 1) * track.length - car.finishTime
        : car.distance;
    }
    const order = [...cars].sort((a, b) => b.progress - a.progress);
    order.forEach((car, index) => {
      car.position = index + 1;
    });
    return { order, lapEvent };
  }

  /** One fixed step. `drive` is the player's throttle and steer; the AI drive themselves. */
  function step(dt, drive) {
    let events = 0;
    state.time += dt;
    const prevIndex = cars.map((car) => car.index);
    stepCar(cars[CAR_PLAYER], dt, drive.throttle, drive.steer);
    for (let slot = 0; slot < 3; slot += 1) {
      const car = cars[slot + 1];
      if (car.finished) {
        stepCar(car, dt, 0, 0);
        continue;
      }
      const command = aiDrive(car, slot);
      stepCar(car, dt, command.throttle, command.steer);
    }
    if (resolveBumps()) events |= EVENT_BUMP;
    const { order, lapEvent } = updateProgress(prevIndex);
    const player = cars[CAR_PLAYER];
    if (lapEvent && player.lap <= LAPS) events |= EVENT_LAP;
    if (player.finished && !state.raceOver) {
      state.raceOver = true;
      state.winner = order[0].isPlayer ? CAR_PLAYER : -1;
      events |= EVENT_FINISH;
    }
    // Smoke fades on its own clock, never on the wall clock.
    for (let index = particles.length - 1; index >= 0; index -= 1) {
      const particle = particles[index];
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      if (particle.life <= 0) particles.splice(index, 1);
    }
    return events;
  }

  placeOnGrid();
  return { state, reset, step };
}
