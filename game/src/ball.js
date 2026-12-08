// The ball: a free ball with ground and air physics, and a carried ball glued to its
// owner's feet. The ball's height `z` is what makes a shot rise: it climbs on vz, falls
// under gravity, and its shadow stays on the grass so the height reads at speed.
import { BALL, GOAL, PITCH, PITCH_CENTRE_Y, PLAYER } from './config.js';
import { goalPosts, insideMouth } from './pitch.js';

export const BALL_FREE = 0;
export const BALL_CARRIED = 1;

export const BALL_GOAL_HOME = 1;
export const BALL_GOAL_AWAY = 2;
export const BALL_OUT = 4;

function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

export function createBall() {
  const state = {
    x: (PITCH.left + PITCH.right) / 2,
    y: PITCH_CENTRE_Y,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null,
    lastTouch: 'home',
    spin: 0,
    /** The player a pass was aimed at; they run onto it. Cleared when the ball is taken. */
    intended: null,
  };

  function resetTo(x, y) {
    state.x = x;
    state.y = y;
    state.z = 0;
    state.vx = 0;
    state.vy = 0;
    state.vz = 0;
    state.owner = null;
    state.intended = null;
  }

  /** Give the ball to a player: it rides just ahead of them until they pass or shoot. */
  function giveTo(player) {
    state.owner = player;
    state.z = 0;
    state.vx = 0;
    state.vy = 0;
    state.vz = 0;
    state.intended = null;
    state.lastTouch = player.team;
  }

  /** Kick the loose ball toward a point, with an optional lift that makes it rise. */
  function kickTo(targetX, targetY, speed, lift) {
    const dx = targetX - state.x;
    const dy = targetY - state.y;
    const dist = Math.hypot(dx, dy) || 1;
    state.vx = (dx / dist) * speed;
    state.vy = (dy / dist) * speed;
    state.vz = lift;
    state.owner = null;
  }

  /** Deflect the ball away from a point (a keeper's save, a tackle's poke). */
  function deflectFrom(x, y, speed, lift) {
    const dx = state.x - x;
    const dy = state.y - y;
    const dist = Math.hypot(dx, dy) || 1;
    state.vx = (dx / dist) * speed;
    state.vy = (dy / dist) * speed;
    state.vz = lift;
    state.owner = null;
  }

  function bounceOffPost(post) {
    const dx = state.x - post.x;
    const dy = state.y - post.y;
    const dist = Math.hypot(dx, dy);
    const min = BALL.radius + GOAL.postRadius;
    if (dist === 0 || dist >= min || state.z > 26) return;
    const nx = dx / dist;
    const ny = dy / dist;
    const into = state.vx * nx + state.vy * ny;
    if (into < 0) {
      state.vx -= 2 * into * nx;
      state.vy -= 2 * into * ny;
    }
    state.x = post.x + nx * min;
    state.y = post.y + ny * min;
  }

  /**
   * One fixed step of a free ball. Returns BALL_GOAL_HOME / BALL_GOAL_AWAY when it crosses
   * a line inside the mouth, BALL_OUT when it crosses a touchline low enough to be out.
   * Outside the mouth the goal lines are boards; the touchlines are real lines.
   */
  function stepFree(dt) {
    let events = 0;
    const friction = state.z > 0 ? BALL.airFriction : BALL.groundFriction;
    const damp = Math.exp(-friction * dt);
    state.vx *= damp;
    state.vy *= damp;
    state.x += state.vx * dt;
    state.y += state.vy * dt;
    state.spin += Math.hypot(state.vx, state.vy) * dt * 0.05;
    if (state.z > 0 || state.vz !== 0) {
      state.vz -= BALL.gravity * dt;
      state.z += state.vz * dt;
      if (state.z <= 0) {
        state.z = 0;
        state.vz = state.vz < -70 ? -state.vz * BALL.bounce : 0;
      }
    }

    if (state.x < PITCH.left) {
      if (insideMouth(state.y) && state.z < 40) return BALL_GOAL_AWAY;
      state.x = PITCH.left;
      state.vx = Math.abs(state.vx) * 0.55;
    } else if (state.x > PITCH.right) {
      if (insideMouth(state.y) && state.z < 40) return BALL_GOAL_HOME;
      state.x = PITCH.right;
      state.vx = -Math.abs(state.vx) * 0.55;
    }
    for (const post of goalPosts(PITCH.left)) bounceOffPost(post);
    for (const post of goalPosts(PITCH.right)) bounceOffPost(post);

    if ((state.y < PITCH.top || state.y > PITCH.bottom) && state.z < 24) {
      state.y = clamp(state.y, PITCH.top, PITCH.bottom);
      events |= BALL_OUT;
    }
    return events;
  }

  /** The carried ball rides ahead of its owner, in the direction they face, inside the pitch. */
  function followOwner() {
    const owner = state.owner;
    const ahead = PLAYER.radius + BALL.radius + 2;
    state.x = clamp(owner.x + owner.faceX * ahead, PITCH.left, PITCH.right);
    state.y = clamp(owner.y + owner.faceY * ahead, PITCH.top, PITCH.bottom);
    state.z = 0;
  }

  function step(dt) {
    if (state.owner) followOwner();
    else return stepFree(dt);
    return 0;
  }

  return { state, resetTo, giveTo, kickTo, deflectFrom, step };
}
