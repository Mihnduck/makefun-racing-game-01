// Ember Coast Grand Prix — tuning constants. One place for every number that
// shapes how the race feels: track size, car handling, race length, HUD.
// Nothing here touches the DOM or the canvas; the other modules read it.

export const VIEW = { width: 1280, height: 800 };

export const RACE = {
  laps: 3,
  countdownSeconds: 3,
  // World units are pixels on the 1280x800 track map.
  trackHalfWidth: 46,
  // How far off the asphalt a car may stray before the grass drags it.
  grassSlowdown: 0.55,
};

export const CAR = {
  length: 34,
  width: 18,
  // px/s^2 along the heading.
  accel: 340,
  brake: 520,
  reverseAccel: 180,
  maxSpeed: 430,
  maxReverse: 140,
  // Steering: radians per second at full lock, scaled down as speed rises.
  steerRate: 3.4,
  steerAtSpeed: 0.45,
  // Lateral grip: 1 = glued to the heading, 0 = ice. Drifting lowers it.
  grip: 7.5,
  driftGrip: 2.6,
  // Speed above which hard steering starts a drift (with skid marks).
  driftSpeed: 250,
};

// The four cars on the grid. The player is Ember (orange); the three rivals
// each drive differently: one fast on straights, one brave in corners, one
// steady everywhere, so the field stays close for a whole race.
export const DRIVERS = [
  { name: 'YOU', color: '#ff5a1f', dark: '#c73e08', number: '7', topSpeed: 1.0, cornering: 1.0, aggression: 0.5, lateral: -10 },
  { name: 'MARLOWE', color: '#19b8a6', dark: '#0d7d71', number: '12', topSpeed: 1.04, cornering: 0.92, aggression: 0.75, lateral: 12 },
  { name: 'OKAFOR', color: '#8b5cf6', dark: '#5f34c7', number: '23', topSpeed: 0.97, cornering: 1.08, aggression: 0.6, lateral: -16 },
  { name: 'LINDQVIST', color: '#a3e635', dark: '#65a30d', number: '41', topSpeed: 1.0, cornering: 1.0, aggression: 0.45, lateral: 18 },
];

// Boost pads: two strips of glowing tarmac on the straights. A car whose
// centre crosses one picks up a surge of speed.
export const BOOST = { length: 70, width: 30, power: 420, duration: 0.55 };

export const BEST_KEY = 'ember-coast-best-ms';
export const STEP = 1 / 60;
