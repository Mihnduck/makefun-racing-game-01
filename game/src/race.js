// The race itself: the grid, the laps, the positions, the clock. No drawing
// and no input here — race.js only advances the rules and reports what
// happened, so the renderer and the screenshot stager can both use it.
//
// Laps are counted from unwrapped progress along the centreline: a car's
// nearest sample index only ever moves forward while it drives the right way
// round, so crossing the line backwards can never steal a lap. The field is
// ranked by total progress, which is also how the live position is computed.

import { BOOST, RACE, STEP } from './config.js';
import { aiControl, createCar, stepCar } from './car.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

export function createRace(track, drivers) {
  const cars = drivers.map((driver, i) => createCar(driver, track.gridPose(i)));
  const state = {
    track,
    cars,
    phase: PHASE_TITLE,
    countdown: RACE.countdownSeconds,
    elapsedMs: 0,
    positions: drivers.map((_, i) => i),
    results: [],
    message: '',
    messageUntilMs: 0,
  };

  function startCountdown() {
    for (const car of cars) {
      car.progress = 0;
      car.lap = 1;
      car.finished = false;
      car.finishMs = 0;
      car.lapStartMs = 0;
      car.lastLapMs = 0;
      car.bestLapMs = 0;
      car.vx = 0;
      car.vy = 0;
      car.speed = 0;
    }
    state.phase = PHASE_COUNTDOWN;
    state.countdown = RACE.countdownSeconds;
    state.elapsedMs = 0;
    state.results = [];
    state.message = '';
  }

  function resetToGrid() {
    cars.forEach((car, i) => {
      const pose = track.gridPose(i);
      car.x = pose.x;
      car.y = pose.y;
      car.angle = pose.angle;
      car.vx = 0;
      car.vy = 0;
      car.speed = 0;
      car.sampleIndex = 0;
    });
    state.phase = PHASE_TITLE;
    state.results = [];
  }

  /** Progress bookkeeping for one car after it moved. */
  function updateProgress(car) {
    const near = track.nearest(car.x, car.y, car.sampleIndex);
    let delta = near.index - car.sampleIndex;
    if (delta > track.count / 2) delta -= track.count;
    if (delta < -track.count / 2) delta += track.count;
    // A car that spun far off the road snaps back to its nearest sample; its
    // progress only moves with real driving, never with the snap.
    if (Math.abs(delta) < track.count / 4) car.progress += delta;
    car.sampleIndex = near.index;
    const lap = Math.floor(car.progress / track.count) + 1;
    if (lap > car.lap && lap <= RACE.laps) {
      car.lastLapMs = state.elapsedMs - car.lapStartMs;
      if (car.bestLapMs === 0 || car.lastLapMs < car.bestLapMs) car.bestLapMs = car.lastLapMs;
      car.lapStartMs = state.elapsedMs;
      car.lap = lap;
      if (car === cars[0]) {
        state.message = lap > RACE.laps ? '' : `LAP ${lap}/${RACE.laps}`;
        state.messageUntilMs = state.elapsedMs + 1600;
      }
    }
    if (lap > RACE.laps && !car.finished) {
      car.finished = true;
      car.finishMs = state.elapsedMs;
      state.results.push(car);
      if (car === cars[0]) {
        state.message = 'FINISH!';
        state.messageUntilMs = state.elapsedMs + 3000;
      }
    }
    // Boost pads: a short surge, with a cooldown so one pad cannot retrigger.
    if (car.boostCooldown <= 0) {
      for (const pad of track.pads) {
        if (track.onBoostPad(pad, car.x, car.y)) {
          car.boosting = BOOST.duration;
          car.boostCooldown = 2;
          break;
        }
      }
    }
    return near;
  }

  function rankCars() {
    const order = [...cars].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishMs - b.finishMs;
      return b.progress - a.progress;
    });
    state.positions = order.map((car) => cars.indexOf(car));
  }

  /**
   * One fixed step. `playerControl` is { throttle, steer } while racing.
   * Returns per-car events ({ drifted, boosted, offRoad }) for the renderer.
   */
  function step(playerControl) {
    const events = [];
    if (state.phase === PHASE_COUNTDOWN) {
      state.countdown -= STEP;
      if (state.countdown <= 0) {
        state.phase = PHASE_RACING;
        for (const car of cars) car.lapStartMs = 0;
        state.message = 'GO!';
        state.messageUntilMs = 900;
      }
      return cars.map(() => ({ drifted: false, boosted: false, offRoad: false }));
    }
    if (state.phase !== PHASE_RACING) {
      return cars.map(() => ({ drifted: false, boosted: false, offRoad: false }));
    }
    state.elapsedMs += STEP * 1000;
    cars.forEach((car, i) => {
      let control;
      if (i === 0) {
        control = playerControl;
      } else {
        const ahead = 10 + Math.floor(car.speed / 22);
        const target = track.pointAhead(car.sampleIndex, ahead, car.driver.lateral);
        const corner = track.maxCurvatureAhead(car.sampleIndex, 26);
        control = aiControl(car, target, corner);
      }
      const near = track.nearest(car.x, car.y, car.sampleIndex);
      const ev = stepCar(car, control, near.onRoad, STEP);
      const after = updateProgress(car);
      events.push({ drifted: ev.drifted, boosted: ev.boosted, offRoad: !after.onRoad });
    });
    rankCars();
    if (cars[0].finished && state.phase === PHASE_RACING) {
      // The player's race is over; the results panel takes over.
      state.phase = PHASE_FINISHED;
    }
    return events;
  }

  function playerPosition() {
    return state.positions.indexOf(0) + 1;
  }

  function formatTime(ms) {
    const total = Math.max(0, Math.floor(ms));
    const minutes = Math.floor(total / 60000);
    const seconds = Math.floor((total % 60000) / 1000);
    const tenths = Math.floor((total % 1000) / 100);
    return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths}`;
  }

  return { state, cars, startCountdown, resetToGrid, step, playerPosition, formatTime };
}
