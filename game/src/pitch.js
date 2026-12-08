// The pitch's geometry, with no drawing and no state in it: where the goals sit, where a
// formation stands, where a kickoff starts, and which goal a team attacks. A team's
// attack direction is +1 when it shoots at the right-hand goal, -1 at the left.
import { FORMATION, GOAL, PITCH, PITCH_CENTRE_Y } from './config.js';

export const GOAL_Y = PITCH_CENTRE_Y;

/** The x of the goal line a team defends: home defends the left line, away the right. */
export function ownGoalX(attackDir) {
  return attackDir > 0 ? PITCH.left : PITCH.right;
}

/** The x of the goal line a team attacks. */
export function attackGoalX(attackDir) {
  return attackDir > 0 ? PITCH.right : PITCH.left;
}

/** True when the ball's y is inside the goal mouth. */
export function insideMouth(y) {
  return y > GOAL_Y - GOAL.halfWidth && y < GOAL_Y + GOAL.halfWidth;
}

/** The two post positions of the goal on the given line. */
export function goalPosts(lineX) {
  return [
    { x: lineX, y: GOAL_Y - GOAL.halfWidth },
    { x: lineX, y: GOAL_Y + GOAL.halfWidth },
  ];
}

/**
 * Where a player stands in formation. `fx` runs from the team's own goal (0) to the
 * goal it attacks (1); `fy` runs down the pitch. The spot is mirrored for a team
 * attacking left.
 */
export function formationSpot(spot, attackDir) {
  const fx = attackDir > 0 ? spot.fx : 1 - spot.fx;
  return {
    x: PITCH.left + fx * (PITCH.right - PITCH.left),
    y: PITCH.top + spot.fy * (PITCH.bottom - PITCH.top),
  };
}

/** Every formation spot for a team, in shirt order. */
export function formationSpots(attackDir) {
  return FORMATION.map((spot) => formationSpot(spot, attackDir));
}

/**
 * Kickoff spots. The kicking-off side puts its forwards either side of the centre spot;
 * the other side waits outside the centre circle, on its own half.
 */
export function kickoffSpots(attackDir, kickingOff) {
  const spots = formationSpots(attackDir);
  if (kickingOff) {
    const centre = { x: (PITCH.left + PITCH.right) / 2, y: GOAL_Y };
    spots[3] = { x: centre.x - 26, y: centre.y - 14 };
    spots[4] = { x: centre.x + 26, y: centre.y + 14 };
  } else {
    for (const index of [3, 4]) {
      spots[index] = { x: spots[index].x - attackDir * 90, y: spots[index].y };
    }
  }
  return spots;
}
