// The players: who they are, how they run, and how they think. Each player has a shirt,
// a role, stamina that sprinting burns and rest restores, and a brain: teammates hold a
// shape and support the carrier, opponents press the ball and shoot when they are close,
// and keepers guard their line and dive at shots. The human's player is driven from
// outside; everyone else is driven here.
import { BALL, FORMATION, GOAL, PITCH, PITCH_CENTRE_Y, PLAYER, STAMINA, TEAMS } from './config.js';
import { attackGoalX, formationSpot, GOAL_Y, ownGoalX } from './pitch.js';

function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** A player's top speed right now: sprinting is fast until the legs go, then slow. */
export function topSpeed(player) {
  if (player.sprinting) return PLAYER.sprintSpeed;
  if (player.stamina < STAMINA.tiredBelow) return PLAYER.tiredSpeed;
  return PLAYER.walkSpeed;
}

export function createPlayers() {
  const players = [];
  for (const team of ['home', 'away']) {
    const attackDir = team === 'home' ? 1 : -1;
    for (let index = 0; index < FORMATION.length; index += 1) {
      const spot = FORMATION[index];
      players.push({
        team,
        role: spot.role,
        number: spot.number,
        attackDir,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        faceX: attackDir,
        faceY: 0,
        stamina: STAMINA.max,
        sprinting: false,
        tackleCooldown: 0,
        tackleGrace: 0,
        passCooldown: 0,
        targetX: 0,
        targetY: 0,
        hasBall: false,
        shirt: TEAMS[team].shirt,
        keeperShirt: TEAMS[team].keeper,
      });
    }
  }
  return players;
}

/** Stand every player on their formation spot, facing the goal they attack. */
export function placeFormation(players) {
  for (const player of players) {
    const spot = formationSpot(FORMATION[player.number - 1], player.attackDir);
    player.x = spot.x;
    player.y = spot.y;
    player.vx = 0;
    player.vy = 0;
    player.faceX = player.attackDir;
    player.faceY = 0;
    player.stamina = STAMINA.max;
    player.tackleCooldown = 0;
    player.tackleGrace = 0;
    player.passCooldown = 0;
  }
}

/** Run a player toward their target point at their top speed, facing where they go. */
function runToward(player, x, y, dt, speedScale) {
  const dx = x - player.x;
  const dy = y - player.y;
  const d = Math.hypot(dx, dy);
  const speed = topSpeed(player) * (speedScale ?? 1);
  let wantX = 0;
  let wantY = 0;
  if (d > 4) {
    wantX = (dx / d) * speed;
    wantY = (dy / d) * speed;
  }
  player.vx += clamp(wantX - player.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
  player.vy += clamp(wantY - player.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
  player.x = clamp(player.x + player.vx * dt, PITCH.left, PITCH.right);
  player.y = clamp(player.y + player.vy * dt, PITCH.top, PITCH.bottom);
  if (Math.hypot(player.vx, player.vy) > 20) {
    const m = Math.hypot(player.vx, player.vy);
    player.faceX = player.vx / m;
    player.faceY = player.vy / m;
  }
}

/** Sprinting burns stamina; standing off restores it. Tired legs cannot sprint. */
function spendStamina(player, wantsSprint, moving, dt) {
  const canSprint = player.stamina > STAMINA.minToSprint;
  player.sprinting = wantsSprint && moving && canSprint;
  if (player.sprinting) player.stamina = Math.max(0, player.stamina - STAMINA.sprintDrain * dt);
  else player.stamina = Math.min(STAMINA.max, player.stamina + STAMINA.regen * dt);
}

/** The nearest player of a team to a point, optionally skipping keepers. */
export function nearestPlayer(players, team, x, y, skipKeeper) {
  let best = null;
  let bestDist = Infinity;
  for (const player of players) {
    if (player.team !== team) continue;
    if (skipKeeper && player.role === 'keeper') continue;
    const d = Math.hypot(player.x - x, player.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}

/** The teammate best placed to receive a pass toward a point: closest to that line. */
export function bestPassTarget(players, passer, targetX, targetY) {
  const dx = targetX - passer.x;
  const dy = targetY - passer.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  let best = null;
  let bestScore = -Infinity;
  for (const player of players) {
    if (player.team !== passer.team || player === passer) continue;
    const rx = player.x - passer.x;
    const ry = player.y - passer.y;
    const along = rx * ux + ry * uy;
    if (along < 20) continue;
    const across = Math.abs(rx * uy - ry * ux);
    const score = along - across * 2.2 - (player.role === 'keeper' ? 260 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = player;
    }
  }
  return best;
}

/**
 * A keeper's brain: hold the line a step out from the goal, shuffle with the ball, and
 * rush a ball that is loose and close. Returns nothing; it sets the keeper's target.
 */
function keeperBrain(player, ball, dt) {
  const goalX = ownGoalX(player.attackDir);
  const standX = goalX + (player.attackDir > 0 ? 22 : -22);
  const ballComing = ball.state.owner === null && Math.hypot(ball.state.vx, ball.state.vy) > 300;
  const ballNear = Math.hypot(ball.state.x - player.x, ball.state.y - player.y) < 150;
  if ((ballComing || ballNear) && ball.state.z < 30) {
    player.targetX = ball.state.x;
    player.targetY = ball.state.y;
    runToward(player, player.targetX, player.targetY, dt, 1.05);
    return;
  }
  const trackY = clamp(ball.state.y, GOAL_Y - GOAL.halfWidth - 30, GOAL_Y + GOAL.halfWidth + 30);
  runToward(player, standX, trackY, dt, 0.9);
}

/**
 * An outfield brain: press when the other side has it, chase when it is loose, support
 * when a teammate has it, and shape a move when carrying it. Returns 'shoot' or 'pass'
 * when the carrier decides to, so the match can act on it.
 */
function outfieldBrain(player, players, ball, random, dt) {
  const carrier = ball.state.owner;
  const goalX = attackGoalX(player.attackDir);
  const ownX = ownGoalX(player.attackDir);
  const ballPos = ball.state;
  if (carrier === player) {
    const goalDist = Math.hypot(goalX - player.x, GOAL_Y - player.y);
    const nearestFoe = nearestPlayer(players, player.team === 'home' ? 'away' : 'home', player.x, player.y, false);
    const pressure = nearestFoe ? dist(nearestFoe, player) : 999;
    if (goalDist < 380 && random() < dt * 1.8) return 'shoot';
    if (pressure < 34 && random() < dt * 1.6) return 'pass';
    const dodge = nearestFoe && pressure < 90 ? nearestFoe : null;
    let tx = goalX;
    let ty = GOAL_Y + (player.y < GOAL_Y ? -40 : 40);
    if (dodge) {
      // Step away from the presser instead of running straight into them.
      const away = Math.atan2(player.y - dodge.y, player.x - dodge.x);
      tx = player.x + Math.cos(away) * 120 + player.attackDir * 160;
      ty = clamp(player.y + Math.sin(away) * 120, PITCH.top + 20, PITCH.bottom - 20);
    }
    runToward(player, tx, ty, dt, 1);
    return null;
  }
  if (carrier && carrier.team === player.team) {
    // Support: push up into the space ahead of the ball, off the carrier's shoulder.
    const spot = formationSpot(FORMATION[player.number - 1], player.attackDir);
    const push = (ballPos.x - ownX) / (goalX - ownX);
    const sx = spot.x + push * player.attackDir * 130;
    const sy = spot.y + (ballPos.y - GOAL_Y) * 0.35;
    runToward(player, clamp(sx, PITCH.left + 20, PITCH.right - 20), clamp(sy, PITCH.top + 20, PITCH.bottom - 20), dt, 0.85);
    return null;
  }
  if (carrier) {
    // Press: the two nearest hunt the carrier; the rest drop between ball and own goal.
    const foes = players.filter((p) => p.team === player.team && p.role !== 'keeper');
    const sorted = [...foes].sort((a, b) => dist(a, carrier) - dist(b, carrier));
    const pressing = sorted[0] === player || sorted[1] === player;
    if (pressing) {
      const aheadX = carrier.x + carrier.vx * 0.22;
      const aheadY = carrier.y + carrier.vy * 0.22;
      runToward(player, aheadX, aheadY, dt, 1);
    } else {
      const between = 0.35;
      const bx = carrier.x + (ownX - carrier.x) * between;
      const by = carrier.y + (GOAL_Y - carrier.y) * between;
      runToward(player, bx, by, dt, 0.8);
    }
    return null;
  }
  // Loose ball: the pass's intended receiver runs onto it; otherwise the nearest chases
  // it and the rest hold their shape, shifted toward it.
  const intended = ball.state.intended;
  const chaser = intended && intended.team === player.team
    ? intended
    : nearestPlayer(players, player.team, ballPos.x, ballPos.y, true);
  if (chaser === player) {
    runToward(player, ballPos.x, ballPos.y, dt, 1);
  } else {
    const spot = formationSpot(FORMATION[player.number - 1], player.attackDir);
    const sx = spot.x + (ballPos.x - spot.x) * 0.25;
    const sy = spot.y + (ballPos.y - spot.y) * 0.25;
    runToward(player, sx, sy, dt, 0.8);
  }
  return null;
}

/**
 * One fixed step for every player the human does not drive. `human` is the driven player
 * (or null in attract mode). Returns the carrier's decision, if any, for the match.
 */
export function stepPlayers(players, ball, random, dt, human) {
  let decision = null;
  for (const player of players) {
    if (player === human) continue;
    if (player.tackleCooldown > 0) player.tackleCooldown -= dt;
    if (player.tackleGrace > 0) player.tackleGrace -= dt;
    if (player.passCooldown > 0) player.passCooldown -= dt;
    spendStamina(player, false, Math.hypot(player.vx, player.vy) > 40, dt);
    if (player.role === 'keeper') keeperBrain(player, ball, dt);
    else {
      const call = outfieldBrain(player, players, ball, random, dt);
      if (call) decision = { player, call };
    }
  }
  return decision;
}

/**
 * The driven player's step: the move vector comes from input, sprint from a held key.
 * A carried ball slows the carrier a touch, as dribbling does.
 */
export function stepHuman(player, moveX, moveY, wantsSprint, dt) {
  if (player.tackleCooldown > 0) player.tackleCooldown -= dt;
  if (player.tackleGrace > 0) player.tackleGrace -= dt;
  if (player.passCooldown > 0) player.passCooldown -= dt;
  const moving = Math.hypot(moveX, moveY) > 0.1;
  spendStamina(player, wantsSprint, moving, dt);
  const speed = topSpeed(player) * (player.hasBall ? PLAYER.dribbleSpeed : 1);
  const len = Math.hypot(moveX, moveY) || 1;
  const wantX = moving ? (moveX / len) * speed : 0;
  const wantY = moving ? (moveY / len) * speed : 0;
  player.vx += clamp(wantX - player.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
  player.vy += clamp(wantY - player.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
  player.x = clamp(player.x + player.vx * dt, PITCH.left, PITCH.right);
  player.y = clamp(player.y + player.vy * dt, PITCH.top, PITCH.bottom);
  if (Math.hypot(player.vx, player.vy) > 20) {
    const m = Math.hypot(player.vx, player.vy);
    player.faceX = player.vx / m;
    player.faceY = player.vy / m;
  }
}

/**
 * Tackles: an opponent close to the carrier, off cooldown, wins the ball with a chance
 * that grows the longer they stay close. Returns the new carrier, or null.
 */
export function tryTackles(players, ball, random, dt) {
  const carrier = ball.state.owner;
  if (!carrier || carrier.tackleGrace > 0) return null;
  for (const player of players) {
    if (player.team === carrier.team || player.tackleCooldown > 0) continue;
    if (dist(player, carrier) > PLAYER.tackleRange) continue;
    if (random() < dt * 1.1) {
      player.tackleCooldown = 0.9;
      ball.giveTo(player);
      player.tackleGrace = PLAYER.tackleGrace;
      return player;
    }
  }
  return null;
}

/**
 * A keeper's save: a fast ball heading for their goal, close enough to reach, is
 * parried away from the goal instead of going in. Returns true when a save happened.
 */
export function tryKeeperSave(players, ball, random) {
  if (ball.state.owner || ball.state.z > 40) return false;
  const speed = Math.hypot(ball.state.vx, ball.state.vy);
  if (speed < 240) return false;
  for (const player of players) {
    if (player.role !== 'keeper') continue;
    const headingToGoal = (player.attackDir > 0 && ball.state.vx < 0) || (player.attackDir < 0 && ball.state.vx > 0);
    if (!headingToGoal) continue;
    if (dist(player, ball.state) > 55) continue;
    if (random() < 0.35) return false;
    const away = player.attackDir > 0 ? 1 : -1;
    const up = ball.state.y < GOAL_Y ? -1 : 1;
    ball.deflectFrom(player.x, player.y, 420, 120);
    ball.state.vx = away * 380;
    ball.state.vy = up * 260;
    return true;
  }
  return false;
}

/** A loose, slow, low ball is controlled by the first player close enough to take it. */
export function tryTakeBall(players, ball) {
  if (ball.state.owner) return null;
  if (ball.state.z > 14) return null;
  if (Math.hypot(ball.state.vx, ball.state.vy) > BALL.controlSpeed) return null;
  let best = null;
  let bestDist = BALL.controlRadius;
  for (const player of players) {
    const d = dist(player, ball.state);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  if (best) {
    ball.giveTo(best);
    best.tackleGrace = PLAYER.tackleGrace;
    return best;
  }
  return null;
}
