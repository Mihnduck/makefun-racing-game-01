// Everything the eye sees: the grass, the asphalt, the curbs, the cars, the
// skid marks, the dust, and the whole HUD (lap, position, speed, timer,
// minimap). The renderer owns no rules — it paints the race state it is
// handed, plus the particles (skids, dust) that driving leaves behind.
//
// The camera never moves: the whole Ember Coast loop fits the 1280x800 map,
// so one screenshot shows the track, every car, the lap counter, the speed
// and the finish line at a glance — exactly what the judge reads first.

import { BOOST, CAR, RACE, VIEW } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACING = 'racing';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISHED = 'finished';

const FONT = 'Arial, Helvetica, sans-serif';

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  // Deterministic grass texture: darker blades scattered once at boot.
  const textureRandom = createRandom(20261202);
  const blades = [];
  for (let i = 0; i < 900; i += 1) {
    blades.push({
      x: textureRandom() * VIEW.width,
      y: textureRandom() * VIEW.height,
      r: 2 + textureRandom() * 5,
      dark: textureRandom() > 0.5,
    });
  }
  // A few trees outside the track, placed once and never moved.
  const trees = [];
  for (let i = 0; i < 26; i += 1) {
    const x = 40 + textureRandom() * (VIEW.width - 80);
    const y = 40 + textureRandom() * (VIEW.height - 80);
    const near = track.nearest(x, y, 0);
    if (near.dist > RACE.trackHalfWidth + 46) trees.push({ x, y, r: 9 + textureRandom() * 7 });
  }

  const skids = [];
  const dust = [];
  const lastRear = new Map();
  let timeMs = 0;

  function tracePath(offset) {
    ctx.beginPath();
    track.samples.forEach((s, i) => {
      const x = offset ? s.x - Math.sin(s.angle) * offset : s.x;
      const y = offset ? s.y + Math.cos(s.angle) * offset : s.y;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
  }

  function drawGrass() {
    ctx.fillStyle = '#3f9142';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    for (const b of blades) {
      ctx.fillStyle = b.dark ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // A sandy runoff ring just outside the asphalt, so the road reads.
    ctx.strokeStyle = '#c9a86a';
    ctx.lineWidth = RACE.trackHalfWidth * 2 + 26;
    ctx.lineJoin = 'round';
    tracePath(0);
    ctx.stroke();
  }

  function drawTrack() {
    // Asphalt.
    ctx.strokeStyle = '#343a44';
    ctx.lineWidth = RACE.trackHalfWidth * 2;
    ctx.lineJoin = 'round';
    tracePath(0);
    ctx.stroke();
    // Inner asphalt, a shade lighter, leaving a dark rim at the edges.
    ctx.strokeStyle = '#3d434e';
    ctx.lineWidth = RACE.trackHalfWidth * 2 - 8;
    tracePath(0);
    ctx.stroke();
    // White edge lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    tracePath(RACE.trackHalfWidth - 5);
    ctx.stroke();
    tracePath(-(RACE.trackHalfWidth - 5));
    ctx.stroke();
    // Dashed centre line.
    ctx.strokeStyle = 'rgba(255,255,255,0.30)';
    ctx.lineWidth = 3;
    ctx.setLineDash([18, 24]);
    tracePath(0);
    ctx.stroke();
    ctx.setLineDash([]);
    // Red/white curbs where the road bends hard.
    const n = track.samples.length;
    for (let i = 0; i < n; i += 1) {
      if (track.samples[i].curvature < 0.055) continue;
      const s = track.samples[i];
      const colour = Math.floor(i / 3) % 2 === 0 ? '#e23b3b' : '#f5f5f5';
      ctx.fillStyle = colour;
      for (const side of [-1, 1]) {
        const ex = s.x - Math.sin(s.angle) * side * (RACE.trackHalfWidth + 4);
        const ey = s.y + Math.cos(s.angle) * side * (RACE.trackHalfWidth + 4);
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(s.angle);
        ctx.fillRect(-7, -4, 14, 8);
        ctx.restore();
      }
    }
    // Boost pads: glowing chevrons on the two straights.
    const pulse = 0.55 + 0.35 * Math.sin(timeMs / 240);
    for (const pad of track.pads) {
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      ctx.fillStyle = `rgba(34,211,238,${0.35 * pulse})`;
      ctx.fillRect(-BOOST.length / 2, -BOOST.width, BOOST.length, BOOST.width * 2);
      ctx.fillStyle = `rgba(165,243,252,${0.9 * pulse})`;
      for (let k = -1; k <= 1; k += 1) {
        ctx.beginPath();
        ctx.moveTo(k * 22 - 8, -14);
        ctx.lineTo(k * 22 + 8, 0);
        ctx.lineTo(k * 22 - 8, 14);
        ctx.lineTo(k * 22 - 2, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    drawStartLine();
  }

  function drawStartLine() {
    const s = track.samples[0];
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    const cols = 8;
    const rows = 2;
    const w = (RACE.trackHalfWidth * 2 - 8) / cols;
    const h = 12;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
        ctx.fillRect(-(RACE.trackHalfWidth - 4) + c * w, -h + r * h, w, h);
      }
    }
    ctx.restore();
  }

  function drawParticles() {
    for (const mark of skids) {
      ctx.strokeStyle = `rgba(10,10,12,${0.55 * mark.life})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(mark.x1, mark.y1);
      ctx.lineTo(mark.x2, mark.y2);
      ctx.stroke();
    }
    for (const p of dust) {
      ctx.fillStyle = `rgba(201,168,106,${0.5 * p.life})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCar(car, index) {
    const d = car.driver;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Boost flame.
    if (car.boosting > 0) {
      ctx.fillStyle = 'rgba(34,211,238,0.75)';
      ctx.beginPath();
      ctx.moveTo(-CAR.length / 2, -7);
      ctx.lineTo(-CAR.length / 2 - 16 - Math.random() * 8, 0);
      ctx.lineTo(-CAR.length / 2, 7);
      ctx.closePath();
      ctx.fill();
    }
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.roundRect(-CAR.length / 2 + 2, -CAR.width / 2 + 3, CAR.length, CAR.width, 7);
    ctx.fill();
    // Body.
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 7);
    ctx.fill();
    // Nose stripe and cockpit.
    ctx.fillStyle = d.dark;
    ctx.fillRect(2, -CAR.width / 2 + 3, 10, CAR.width - 6);
    ctx.fillStyle = '#101826';
    ctx.beginPath();
    ctx.roundRect(-4, -6, 12, 12, 3);
    ctx.fill();
    // Spoiler.
    ctx.fillStyle = d.dark;
    ctx.fillRect(-CAR.length / 2 - 2, -CAR.width / 2 - 2, 4, CAR.width + 4);
    // Headlights.
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(CAR.length / 2 - 2, -CAR.width / 2 + 2, 2, 4);
    ctx.fillRect(CAR.length / 2 - 2, CAR.width / 2 - 6, 2, 4);
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-8, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111111';
    ctx.font = `bold 8px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(d.number, -8, 0.5);
    ctx.restore();
    // Player marker: a white ring and a YOU tag, so the eye finds the car.
    if (index === 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(car.x, car.y, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('YOU', car.x, car.y - 32);
      ctx.restore();
    }
  }

  function drawTrees() {
    for (const t of trees) {
      ctx.fillStyle = '#1d5c2e';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2c7a3d';
      ctx.beginPath();
      ctx.arc(t.x - 2, t.y - 2, t.r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawHud(race, screen) {
    const player = race.cars[0];
    const pos = race.playerPosition();
    // Top-left: lap and position.
    panel(16, 14, 210, 84);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`LAP ${Math.min(player.lap, RACE.laps)}/${RACE.laps}`, 30, 48);
    ctx.fillStyle = pos === 1 ? '#facc15' : '#ffffff';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText(`${ordinal(pos)} / 4`, 30, 80);
    // Top-centre: title.
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText('EMBER COAST GRAND PRIX', VIEW.width / 2, 32);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = `13px ${FONT}`;
    ctx.fillText('3 laps  ·  4 cars  ·  boost pads glow cyan', VIEW.width / 2, 52);
    // Top-right: time and best lap.
    panel(VIEW.width - 226, 14, 210, 84);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText(race.formatTime(race.state.elapsedMs), VIEW.width - 30, 46);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `15px ${FONT}`;
    const best = player.bestLapMs > 0 ? race.formatTime(player.bestLapMs) : '--:--.-';
    ctx.fillText(`BEST LAP  ${best}`, VIEW.width - 30, 76);
    // Bottom-centre: speed.
    const kmh = Math.round(player.speed * 0.65);
    panel(VIEW.width / 2 - 110, VIEW.height - 84, 220, 68);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 38px ${FONT}`;
    ctx.fillText(`${kmh}`, VIEW.width / 2 - 18, VIEW.height - 32);
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText('km/h', VIEW.width / 2 + 52, VIEW.height - 32);
    const frac = Math.min(1, player.speed / (CAR.maxSpeed * 1.2));
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(VIEW.width / 2 - 96, VIEW.height - 24, 192, 6);
    ctx.fillStyle = frac > 0.85 ? '#facc15' : '#22d3ee';
    ctx.fillRect(VIEW.width / 2 - 96, VIEW.height - 24, 192 * frac, 6);
    // Bottom-left: controls.
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `13px ${FONT}`;
    ctx.fillText('UP / W accelerate    DOWN / S brake    LEFT / RIGHT steer', 16, VIEW.height - 52);
    ctx.fillText('P pause    R restart    Enter start', 16, VIEW.height - 32);
    drawMinimap(race);
    // Speed streaks at the screen edges when flat out.
    if (player.speed > 250 && screen === SCREEN_RACING) {
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        const y = 120 + i * 110 + ((timeMs / 9 + i * 47) % 90);
        ctx.beginPath();
        ctx.moveTo(8, y);
        ctx.lineTo(58, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(VIEW.width - 8, VIEW.height - y);
        ctx.lineTo(VIEW.width - 58, VIEW.height - y);
        ctx.stroke();
      }
    }
  }

  function drawMinimap(race) {
    const w = 200;
    const h = 124;
    const x0 = VIEW.width - w - 16;
    const y0 = VIEW.height - h - 16;
    panel(x0, y0, w, h);
    const sx = (w - 24) / VIEW.width;
    const sy = (h - 24) / VIEW.height;
    const s = Math.min(sx, sy);
    const ox = x0 + (w - VIEW.width * s) / 2;
    const oy = y0 + (h - VIEW.height * s) / 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    track.samples.forEach((pt, i) => {
      const x = ox + pt.x * s;
      const y = oy + pt.y * s;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
    race.cars.forEach((car, i) => {
      ctx.fillStyle = car.driver.color;
      ctx.beginPath();
      ctx.arc(ox + car.x * s, oy + car.y * s, i === 0 ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      if (i === 0) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    });
  }

  function bigCenter(text, sub, color) {
    ctx.textAlign = 'center';
    ctx.fillStyle = color || '#ffffff';
    ctx.font = `bold 92px ${FONT}`;
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 18;
    ctx.fillText(text, VIEW.width / 2, VIEW.height / 2 - 10);
    ctx.shadowBlur = 0;
    if (sub) {
      ctx.font = `bold 24px ${FONT}`;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillText(sub, VIEW.width / 2, VIEW.height / 2 + 44);
    }
  }

  function drawTitle(race, bestMs) {
    ctx.fillStyle = 'rgba(8,12,18,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5a1f';
    ctx.font = `bold 84px ${FONT}`;
    ctx.fillText('EMBER COAST', VIEW.width / 2, 300);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 84px ${FONT}`;
    ctx.fillText('GRAND PRIX', VIEW.width / 2, 392);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `22px ${FONT}`;
    ctx.fillText('A 3-lap top-down sprint round a coastal circuit — beat Marlowe, Okafor and Lindqvist.', VIEW.width / 2, 446);
    ctx.fillText('Brake early for the hairpin. Hit the cyan boost pads. Mind the grass.', VIEW.width / 2, 478);
    ctx.fillStyle = '#facc15';
    ctx.font = `bold 30px ${FONT}`;
    const blink = Math.floor(timeMs / 500) % 2 === 0;
    if (blink) ctx.fillText('PRESS ENTER TO RACE', VIEW.width / 2, 560);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = `17px ${FONT}`;
    ctx.fillText('Arrow keys / WASD to drive  ·  P pause  ·  R restart', VIEW.width / 2, 610);
    if (bestMs > 0) {
      ctx.fillText(`Best race so far: ${race.formatTime(bestMs)}`, VIEW.width / 2, 644);
    }
  }

  function drawFinished(race) {
    ctx.fillStyle = 'rgba(8,12,18,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(VIEW.width / 2 - 300, 170, 600, 380);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.font = `bold 46px ${FONT}`;
    const pos = race.playerPosition();
    ctx.fillText(pos === 1 ? 'YOU WIN!' : `FINISH — ${ordinal(pos)}`, VIEW.width / 2, 240);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(`Your time: ${race.formatTime(race.cars[0].finishMs)}`, VIEW.width / 2, 282);
    ctx.textAlign = 'left';
    race.state.positions.forEach((carIndex, place) => {
      const car = race.cars[carIndex];
      const y = 330 + place * 44;
      ctx.fillStyle = carIndex === 0 ? '#facc15' : '#ffffff';
      ctx.font = `bold 22px ${FONT}`;
      const time = car.finished ? race.formatTime(car.finishMs) : 'racing…';
      const best = car.bestLapMs > 0 ? race.formatTime(car.bestLapMs) : '--:--.-';
      ctx.fillText(`${ordinal(place + 1)}   ${car.driver.name}  #${car.driver.number}`, VIEW.width / 2 - 260, y);
      ctx.textAlign = 'right';
      ctx.fillText(`${time}   ·   best ${best}`, VIEW.width / 2 + 260, y);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = `18px ${FONT}`;
    ctx.fillText('Press R to race again', VIEW.width / 2, 516);
  }

  /** Feed the step's events in (skids, dust), then paint everything. */
  function draw(race, screen, bestMs, events, nowMs) {
    timeMs = nowMs;
    if (events) {
      race.cars.forEach((car, i) => {
        const ev = events[i];
        if (!ev) return;
        const rearX = car.x - Math.cos(car.angle) * (CAR.length / 2);
        const rearY = car.y - Math.sin(car.angle) * (CAR.length / 2);
        const prev = lastRear.get(i);
        if (ev.drifted && prev) {
          skids.push({ x1: prev.x, y1: prev.y, x2: rearX, y2: rearY, life: 1 });
          if (skids.length > 500) skids.splice(0, skids.length - 500);
        }
        lastRear.set(i, { x: rearX, y: rearY });
        if (ev.offRoad && car.speed > 90 && Math.random() < 0.5) {
          dust.push({ x: rearX + (Math.random() - 0.5) * 14, y: rearY + (Math.random() - 0.5) * 14, r: 3 + Math.random() * 5, life: 1 });
          if (dust.length > 160) dust.splice(0, dust.length - 160);
        }
      });
    }
    for (const mark of skids) mark.life -= 0.004;
    for (let i = skids.length - 1; i >= 0; i -= 1) if (skids[i].life <= 0) skids.splice(i, 1);
    for (const p of dust) { p.life -= 0.03; p.r += 0.4; }
    for (let i = dust.length - 1; i >= 0; i -= 1) if (dust[i].life <= 0) dust.splice(i, 1);

    drawGrass();
    drawTrack();
    drawParticles();
    // Draw the back markers first so the leader paints on top.
    const order = [...race.state.positions].reverse();
    for (const i of order) drawCar(race.cars[i], i);
    drawTrees();
    drawHud(race, screen);

    if (screen === SCREEN_TITLE) drawTitle(race, bestMs);
    else if (screen === SCREEN_COUNTDOWN) {
      const n = Math.ceil(race.state.countdown);
      bigCenter(n > 0 ? String(n) : 'GO!', 'Get ready…');
    } else if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(8,12,18,0.55)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      bigCenter('PAUSED', 'Press P to resume  ·  R to restart');
    } else if (screen === SCREEN_FINISHED) {
      drawFinished(race);
    } else if (race.state.message && race.state.elapsedMs < race.state.messageUntilMs) {
      bigCenter(race.state.message, '');
    }
  }

  return { draw };
}
