// Every tuning number and colour in one place. The match is played on a fixed 1280x720
// logical field; the renderer scales it to the window, so no rule below depends on the
// screen size. Harbour Cup: Amber Foxes (home, attacking right) against Teal Sharks.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One period, in seconds: the clock runs out, the whistle goes, the match can end. */
export const MATCH_SECONDS = 180;

/** The pitch rectangle, inside the crowd ring and below the scoreboard bar. */
export const PITCH = { left: 48, right: 1232, top: 96, bottom: 688 };
export const PITCH_CENTRE_Y = (PITCH.top + PITCH.bottom) / 2;

/** A goal mouth is this wide, centred on the pitch's middle line; the net is this deep. */
export const GOAL = { halfWidth: 64, depth: 26, postRadius: 5 };

export const TEAMS = {
  home: { name: 'Amber Foxes', short: 'FOX', shirt: '#f5a623', trim: '#8a5200', keeper: '#e94f64', socks: '#7a4d00' },
  away: { name: 'Teal Sharks', short: 'SHK', shirt: '#17b8a6', trim: '#065f57', keeper: '#ffd23f', socks: '#065f57' },
};

/** Five a side: one keeper, two defenders, two forwards. Numbers are fixed per shirt. */
export const FORMATION = [
  { role: 'keeper', number: 1, fx: 0.04, fy: 0.5 },
  { role: 'defender', number: 2, fx: 0.24, fy: 0.26 },
  { role: 'defender', number: 3, fx: 0.24, fy: 0.74 },
  { role: 'forward', number: 4, fx: 0.46, fy: 0.34 },
  { role: 'forward', number: 5, fx: 0.46, fy: 0.66 },
];

export const PLAYER = {
  radius: 13,
  walkSpeed: 258,
  sprintSpeed: 352,
  tiredSpeed: 205,
  accel: 1500,
  dribbleSpeed: 0.92,
  tackleRange: 30,
  tackleGrace: 0.45,
  passCooldown: 0.35,
};

export const STAMINA = { max: 100, sprintDrain: 26, regen: 15, minToSprint: 12, tiredBelow: 15 };

export const BALL = {
  radius: 9,
  groundFriction: 0.85,
  airFriction: 0.12,
  gravity: 950,
  bounce: 0.45,
  passSpeed: 300,
  passSpeedPerDist: 0.45,
  passSpeedMax: 620,
  shotSpeed: 830,
  shotLift: 250,
  controlRadius: 27,
  controlSpeed: 340,
};

export const CROWD = { rows: 2, cols: 96, excitementDecay: 0.25 };

export const PALETTE = {
  backdrop: '#0e1a12',
  stand: '#16241a',
  grassA: '#3da33d',
  grassB: '#359636',
  line: 'rgba(255,255,255,0.92)',
  goalFrame: '#f4f6f8',
  net: 'rgba(255,255,255,0.5)',
  ball: '#f8f9fa',
  ballMark: '#20242a',
  bar: '#101820',
  barText: '#eef1f5',
  muted: '#9aa5b1',
  gold: '#f2c94c',
  banner: '#f2c94c',
  hint: '#c8d0d8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best home-goals tally is kept between visits (this browser only). */
export const BEST_KEY = 'harbour-cup.best-goals';
