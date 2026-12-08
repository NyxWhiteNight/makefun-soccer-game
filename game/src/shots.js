// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh match for a fixed stretch, steered by a simple autopilot (chase
// the ball, dribble at the goal, shoot when close, pass when pressed), so the frame is
// what a real match looks like and the same seed always gives the same frame.
import { GOAL, PITCH, PITCH_CENTRE_Y, STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, PHASE_FULLTIME } from './match.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_LIMIT_SECONDS = 45;
const END_LIMIT_SECONDS = 360;

/** The autopilot's control for one step: chase, dribble, shoot, or pass when pressed. */
function autopilotControl(match) {
  const state = match.state;
  const me = state.controlled;
  const idle = { moveX: 0, moveY: 0, sprint: false, shoot: false, passTo: null, switch: false, aimY: PITCH_CENTRE_Y };
  if (!me) return idle;
  const ball = state.ball;
  const goalX = PITCH.right;
  if (ball.owner === me) {
    const goalDist = Math.hypot(goalX - me.x, PITCH_CENTRE_Y - me.y);
    if (goalDist < 320) {
      return { ...idle, shoot: true, aimY: PITCH_CENTRE_Y + (me.y < PITCH_CENTRE_Y ? -30 : 30) };
    }
    const nearestFoe = state.players
      .filter((p) => p.team === 'away')
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    if (nearestFoe && Math.hypot(nearestFoe.x - me.x, nearestFoe.y - me.y) < 42) {
      const mate = state.players
        .filter((p) => p.team === 'home' && p !== me && p.role !== 'keeper')
        .sort((a, b) => a.x - b.x)
        .pop();
      if (mate) return { ...idle, passTo: { x: mate.x, y: mate.y } };
    }
    const dx = goalX - me.x;
    const dy = PITCH_CENTRE_Y - me.y;
    const len = Math.hypot(dx, dy) || 1;
    return { ...idle, moveX: dx / len, moveY: dy / len, sprint: true };
  }
  const dx = ball.x - me.x;
  const dy = ball.y - me.y;
  const len = Math.hypot(dx, dy);
  if (len < 10) return idle;
  return { ...idle, moveX: dx / len, moveY: dy / len, sprint: len > 130 };
}

/** Run the match forward with the autopilot until `stop` says so, or the step cap hits. */
function runUntil(match, stop, maxSeconds) {
  const maxSteps = Math.floor(maxSeconds / STEP);
  for (let index = 0; index < maxSteps; index += 1) {
    const events = match.step(STEP, autopilotControl(match));
    if (stop(events)) return events;
  }
  return 0;
}

/**
 * Set `match` to the named scene (start, play or end; any other name is start) and return
 * the screen to draw over it and the best Foxes-goals tally to show.
 */
export function stageShot(name, match) {
  match.reset();
  if (name !== 'play' && name !== 'end') {
    match.state.attract = true;
    runUntil(match, () => false, START_SECONDS);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  match.state.attract = false;
  if (name === 'play') {
    // Play until the first goal, then two seconds more, so the frame catches the game
    // alive: a goal, a celebration, or a move building toward one.
    runUntil(match, (events) => (events & (EVENT_GOAL_HOME | EVENT_GOAL_AWAY)) !== 0, PLAY_LIMIT_SECONDS);
    runUntil(match, () => false, 2);
    return { screen: SCREEN_PLAY, best: match.state.scoreHome };
  }
  runUntil(match, (events) => (events & EVENT_FULLTIME) !== 0 || match.state.phase === PHASE_FULLTIME, END_LIMIT_SECONDS);
  return { screen: SCREEN_OVER, best: match.state.scoreHome };
}
