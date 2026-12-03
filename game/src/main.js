// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// countdown, racing, paused and finished.
//
// ?seed=N fixes the race's random seed. ?shot=start|play|battle|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createTrack } from './track.js';
import { createRace, PHASE_FINISHED, PHASE_RACING } from './race.js';
import { DRIVERS } from './config.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_RACING, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = createTrack();
const race = createRace(track, DRIVERS);
const renderer = createRenderer(canvas, track);
// Debug hook for play-testing (read-only): window.__emberRace.state / .cars.
window.__emberRace = race;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts one visit.
  }
}

function announce(text) {
  if (status) status.textContent = text;
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, readBest(), null, performance.now());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(window);
  input.attach();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.actions();
    const player = race.cars[0];

    if (screen === SCREEN_TITLE) {
      if (actions.confirm) {
        race.startCountdown();
        screen = SCREEN_COUNTDOWN;
        announce('Race starting. Three, two, one, go!');
      }
    } else if (screen === SCREEN_COUNTDOWN) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        race.step({ throttle: 0, steer: 0 });
        accumulator -= STEP;
      }
      if (race.state.phase === PHASE_RACING) {
        screen = SCREEN_RACING;
        announce('Go! Lap 1 of 3.');
      }
    } else if (screen === SCREEN_RACING) {
      if (actions.pause) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else {
        accumulator += elapsed;
        let events = null;
        while (accumulator >= STEP) {
          events = race.step(input.drive());
          accumulator -= STEP;
        }
        if (race.state.phase === PHASE_FINISHED) {
          screen = SCREEN_FINISHED;
          if (player.finishMs > 0 && (best === 0 || player.finishMs < best)) {
            best = player.finishMs;
            saveBest(best);
          }
          announce(`Finished ${race.playerPosition()} of 4 in ${race.formatTime(player.finishMs)}. Press R to race again.`);
        } else {
          renderer.draw(race, screen, best, events, now);
        }
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions.pause) {
        screen = SCREEN_RACING;
        last = performance.now();
        announce('Resumed.');
      } else if (actions.restart) {
        race.resetToGrid();
        screen = SCREEN_TITLE;
      }
    } else if (screen === SCREEN_FINISHED) {
      if (actions.restart || actions.confirm) {
        race.resetToGrid();
        screen = SCREEN_TITLE;
        announce('Ember Coast Grand Prix. Press Enter to race.');
      }
    }

    if (screen !== SCREEN_RACING || race.state.phase === PHASE_FINISHED) {
      renderer.draw(race, screen, best, null, now);
    }
    requestAnimationFrame(frame);
  }

  announce('Ember Coast Grand Prix. Press Enter to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
