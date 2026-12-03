// One racing car: position, heading, velocity, and the arcade physics that
// make it feel like a race car. The same step runs the player's car (from
// keyboard input) and the AI cars (from a target point on the track), so every
// car on the grid obeys the same rules.
//
// Handling in one paragraph: the engine pushes along the heading, steering
// turns the heading faster at low speed, and grip pulls the velocity back
// toward the heading. Steer hard at speed and grip drops — the car drifts,
// slides wide and leaves skid marks. Grass drags the car down.

import { BOOST, CAR, RACE } from './config.js';

export function createCar(driver, pose) {
  return {
    driver,
    x: pose.x,
    y: pose.y,
    angle: pose.angle,
    vx: 0,
    vy: 0,
    speed: 0,
    drifting: false,
    boosting: 0,
    offRoad: false,
    // Race bookkeeping, filled in by race.js.
    progress: 0,
    sampleIndex: 0,
    lap: 1,
    finished: false,
    finishMs: 0,
    lapStartMs: 0,
    lastLapMs: 0,
    bestLapMs: 0,
    boostCooldown: 0,
  };
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/**
 * Advance one car one fixed step.
 * `control` is { throttle: -1..1, steer: -1..1 } where throttle 1 is full
 * acceleration, -1 is brake/reverse, and steer 1 is full lock one way.
 * `onRoad` says whether the car is on asphalt. Returns events for the caller:
 * { drifted, boosted }.
 */
export function stepCar(car, control, onRoad, dt) {
  const events = { drifted: false, boosted: false };

  // Steering: full lock turns the car, but less so the faster it goes.
  const speedAlong = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  const steerAuthority = CAR.steerRate * (1 - CAR.steerAtSpeed * clamp(Math.abs(speedAlong) / CAR.maxSpeed, 0, 1));
  car.angle += control.steer * steerAuthority * dt * (speedAlong >= 0 ? 1 : -1) * clamp(Math.abs(speedAlong) / 60, 0, 1);

  // Engine and brakes along the heading.
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  if (control.throttle > 0) {
    const push = CAR.accel * control.throttle * car.driver.topSpeed;
    car.vx += fx * push * dt;
    car.vy += fy * push * dt;
  } else if (control.throttle < 0) {
    if (speedAlong > 12) {
      car.vx -= fx * CAR.brake * dt;
      car.vy -= fy * CAR.brake * dt;
    } else {
      car.vx += fx * CAR.reverseAccel * dt;
      car.vy += fy * CAR.reverseAccel * dt;
    }
  }

  // Boost surge while the pad's timer runs.
  if (car.boosting > 0) {
    car.boosting -= dt;
    car.vx += fx * BOOST.power * dt;
    car.vy += fy * BOOST.power * dt;
    events.boosted = true;
  }

  // Grip: bleed off the sideways part of the velocity. Hard steering at
  // speed breaks grip and the car drifts.
  const forward = car.vx * fx + car.vy * fy;
  const sideways = -car.vx * fy + car.vy * fx;
  const hardSteer = Math.abs(control.steer) > 0.7 && Math.abs(forward) > CAR.driftSpeed;
  car.drifting = hardSteer;
  const grip = hardSteer ? CAR.driftGrip : CAR.grip;
  const newSideways = sideways * Math.exp(-grip * dt);
  car.vx = fx * forward - fy * newSideways;
  car.vy = fy * forward + fx * newSideways;
  if (hardSteer) events.drifted = true;

  // Grass drag, and a soft cap on speed.
  if (!onRoad) {
    car.vx *= Math.exp(-RACE.grassSlowdown * dt);
    car.vy *= Math.exp(-RACE.grassSlowdown * dt);
    car.offRoad = true;
  } else {
    car.offRoad = false;
  }
  const speed = Math.hypot(car.vx, car.vy);
  const cap = car.boosting > 0 ? CAR.maxSpeed * 1.35 : CAR.maxSpeed * car.driver.topSpeed;
  if (speed > cap) {
    car.vx *= cap / speed;
    car.vy *= cap / speed;
  }
  if (speedAlong < -CAR.maxReverse && forward < 0) {
    car.vx *= CAR.maxReverse / Math.abs(forward);
    car.vy *= CAR.maxReverse / Math.abs(forward);
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  // The outer fence stops the car dead: hitting it kills the velocity into
  // the wall instead of letting the car slide along it at full speed.
  if (car.x <= 24) { car.x = 24; car.vx = Math.max(0, car.vx); }
  if (car.x >= 1256) { car.x = 1256; car.vx = Math.min(0, car.vx); }
  if (car.y <= 24) { car.y = 24; car.vy = Math.max(0, car.vy); }
  if (car.y >= 776) { car.y = 776; car.vy = Math.min(0, car.vy); }
  car.speed = Math.hypot(car.vx, car.vy);
  if (car.boostCooldown > 0) car.boostCooldown -= dt;
  return events;
}

/** Steer an AI car toward `target` (a point on the road ahead of it). */
export function aiControl(car, target, cornerAhead) {
  const dx = target.x - car.x;
  const dy = target.y - car.y;
  const want = Math.atan2(dy, dx);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = clamp(diff * 2.2, -1, 1);
  // Brake early for a sharp corner: the cornering stat says how late.
  // The hairpin turns ~0.15 rad per sample, so the threshold must sit below
  // that or nobody ever brakes and the field runs wide into the grass.
  const brakeAt = 0.09 + car.driver.cornering * 0.05;
  const throttle = cornerAhead > brakeAt && car.speed > 140 ? -0.6 : 1;
  return { throttle, steer };
}
