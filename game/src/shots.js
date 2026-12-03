// The screenshot scenes behind ?shot=start|play|battle|end. Each one plays
// the real rules forward from a fresh race for a fixed number of steps,
// steered by a simple autopilot (the same target-following steering the AI
// cars use, aimed at the centreline ahead), so the frame is what a real race
// looks like and the same seed always gives the same frame.
//
//   start  — the GO! moment: all four cars bunched at the line, LAP 1/3.
//   play   — mid-race, lap 2: the field spread round the circuit.
//   battle — lap 3: the player dicing with Marlowe for the lead.
//   end    — the finish: the player crosses the line, results on screen.
//
// After staging, the scene paints twice and sets window.__shotReady, so a
// screenshot tool can wait for a settled frame.

import { STEP } from './config.js';
import { aiControl } from './car.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING } from './race.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_RACING } from './render.js';

const SCENES = {
  start: { seconds: 2.0, screen: SCREEN_RACING },
  play: { seconds: 17, screen: SCREEN_RACING },
  battle: { seconds: 28, screen: SCREEN_RACING },
  end: { seconds: 240, screen: SCREEN_FINISHED },
};

/** Drive the player's car like an AI car (centreline ahead, brake for corners). */
function autopilot(race, car) {
  const ahead = 12 + Math.floor(car.speed / 20);
  const target = race.state.track.pointAhead(car.sampleIndex, ahead, 0);
  const corner = race.state.track.maxCurvatureAhead(car.sampleIndex, 26);
  return aiControl(car, target, corner);
}

/**
 * Run the scene: countdown, then racing with the autopilot on the player's
 * car, until `seconds` of racing have passed or the player finishes. Returns
 * the screen to paint.
 */
export function stageShot(name, race) {
  const scene = SCENES[name] || SCENES.play;
  race.startCountdown();
  // Countdown ticks with no input.
  while (race.state.phase === PHASE_COUNTDOWN) race.step({ throttle: 0, steer: 0 });
  const steps = Math.floor(scene.seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (race.state.phase === PHASE_FINISHED) break;
    race.step(autopilot(race, race.cars[0]));
  }
  // The end scene keeps stepping until the player actually finishes (or the
  // step budget runs out), so the results panel is real.
  if (name === 'end') {
    let guard = 0;
    while (race.state.phase !== PHASE_FINISHED && guard < 60 * 120) {
      race.step(autopilot(race, race.cars[0]));
      guard += 1;
    }
  }
  return { screen: race.state.phase === PHASE_FINISHED ? SCREEN_FINISHED : scene.screen };
}

export function sceneNames() {
  return Object.keys(SCENES);
}
