// The match itself: the clock, the score, kickoffs, goals, throw-ins and the final
// whistle, with no drawing and no browser in it. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react — cheer, whistle, announce
// — without the match knowing about screens or sound. Particles and crowd excitement
// live here because they are world state the renderer only paints.
import { BALL, GOAL, MATCH_SECONDS, PITCH, PITCH_CENTRE_Y, PLAYER, STEP } from './config.js';
import { BALL_GOAL_AWAY, BALL_GOAL_HOME, BALL_OUT, createBall } from './ball.js';
import { attackGoalX, kickoffSpots } from './pitch.js';
import {
  bestPassTarget,
  createPlayers,
  nearestPlayer,
  placeFormation,
  stepHuman,
  stepPlayers,
  tryKeeperSave,
  tryTakeBall,
  tryTackles,
} from './players.js';

export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_OUT = 4;
export const EVENT_FULLTIME = 8;
export const EVENT_KICK = 16;
export const EVENT_SAVE = 32;
export const EVENT_TACKLE = 64;

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_OUT = 'out';
export const PHASE_FULLTIME = 'fulltime';

function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

export function createMatch(random) {
  const players = createPlayers();
  const ball = createBall();
  const state = {
    players,
    ball: ball.state,
    scoreHome: 0,
    scoreAway: 0,
    clock: MATCH_SECONDS,
    phase: PHASE_KICKOFF,
    phaseTimer: 0.9,
    kickoffTeam: 'home',
    controlled: null,
    goalMessage: '',
    outMessage: '',
    excitement: 0,
    particles: [],
    switchTimer: 0,
    attract: false,
  };

  function spawnConfetti(x, y, count, colour) {
    for (let i = 0; i < count; i += 1) {
      state.particles.push({
        x,
        y,
        vx: (random() - 0.5) * 320,
        vy: -random() * 320 - 60,
        life: 1.4 + random() * 0.8,
        age: 0,
        size: 3 + random() * 4,
        colour: colour ?? (random() < 0.5 ? '#f2c94c' : '#ffffff'),
      });
    }
  }

  function spawnDust(x, y) {
    for (let i = 0; i < 6; i += 1) {
      state.particles.push({
        x,
        y,
        vx: (random() - 0.5) * 90,
        vy: (random() - 0.5) * 90,
        life: 0.35,
        age: 0,
        size: 2 + random() * 2,
        colour: '#d8e2c8',
      });
    }
  }

  function stepParticles(dt) {
    const list = state.particles;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const p = list[i];
      p.age += dt;
      if (p.age >= p.life) {
        list.splice(i, 1);
        continue;
      }
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    if (state.excitement > 0) state.excitement = Math.max(0, state.excitement - 0.25 * dt);
  }

  /** Set the match to a kickoff: formation, ball at the centre, one forward in possession. */
  function kickoff(team) {
    state.kickoffTeam = team;
    placeFormation(players);
    // Each side stands on its own half; only the kicking-off side crowds the centre spot.
    const awaySpots = kickoffSpots(-1, team === 'away');
    const homeSpots = kickoffSpots(1, team === 'home');
    for (const player of players) {
      const spot = (player.team === 'home' ? homeSpots : awaySpots)[player.number - 1];
      player.x = spot.x;
      player.y = spot.y;
      player.faceX = player.attackDir;
      player.faceY = 0;
    }
    const taker = players.find((p) => p.team === team && p.number === 4);
    ball.resetTo((PITCH.left + PITCH.right) / 2, PITCH_CENTRE_Y);
    ball.giveTo(taker);
    state.controlled = team === 'home' ? taker : nearestPlayer(players, 'home', ball.state.x, ball.state.y, true);
    state.phase = PHASE_KICKOFF;
    state.phaseTimer = 0.9;
  }

  function reset() {
    state.scoreHome = 0;
    state.scoreAway = 0;
    state.clock = MATCH_SECONDS;
    state.goalMessage = '';
    state.outMessage = '';
    state.excitement = 0;
    state.particles.length = 0;
    kickoff('home');
  }

  /** The pass: pick the teammate best placed toward the target point and lead them. */
  function passBall(from, targetX, targetY) {
    if (from.passCooldown > 0) return false;
    const target = bestPassTarget(players, from, targetX, targetY);
    if (!target) return false;
    const leadX = target.x + target.vx * 0.2;
    const leadY = target.y + target.vy * 0.2;
    const distTo = Math.hypot(leadX - from.x, leadY - from.y);
    const speed = Math.min(BALL.passSpeedMax, BALL.passSpeed + distTo * BALL.passSpeedPerDist);
    ball.kickTo(leadX, leadY, speed, 46);
    ball.state.intended = target;
    from.passCooldown = PLAYER.passCooldown;
    from.tackleGrace = 0;
    spawnDust(from.x, from.y);
    return true;
  }

  /** The shot: hard and rising, aimed at the goal mouth where the aim point says. */
  function shootBall(from, aimY) {
    if (from.passCooldown > 0) return false;
    const goalX = attackGoalX(from.attackDir);
    const mouthY = clamp(aimY, PITCH_CENTRE_Y - GOAL.halfWidth + 12, PITCH_CENTRE_Y + GOAL.halfWidth - 12);
    const wobble = (random() - 0.5) * 26;
    ball.kickTo(goalX, mouthY + wobble, BALL.shotSpeed, BALL.shotLift);
    from.passCooldown = PLAYER.passCooldown;
    from.tackleGrace = 0;
    spawnDust(from.x, from.y);
    return true;
  }

  /** Who the human drives: the carrier when we have it, else the nearest outfielder. */
  function refreshControlled() {
    const carrier = ball.state.owner;
    if (carrier && carrier.team === 'home') {
      state.controlled = carrier;
      return;
    }
    if (!ball.state.owner) {
      state.controlled = nearestPlayer(players, 'home', ball.state.x, ball.state.y, true);
      return;
    }
    if (state.controlled && state.controlled.team === 'home') return;
    state.controlled = nearestPlayer(players, 'home', ball.state.x, ball.state.y, true);
  }

  /** Cycle the driven player to the next nearest outfielder to the ball. */
  function switchControlled() {
    const outfield = players
      .filter((p) => p.team === 'home' && p.role !== 'keeper')
      .sort((a, b) => Math.hypot(a.x - ball.state.x, a.y - ball.state.y) - Math.hypot(b.x - ball.state.x, b.y - ball.state.y));
    if (outfield.length === 0) return;
    const index = outfield.indexOf(state.controlled);
    state.controlled = outfield[(index + 1) % outfield.length];
  }

  function goalScored(side) {
    if (side === 'home') {
      state.scoreHome += 1;
      state.goalMessage = 'GOAL! Amber Foxes score!';
    } else {
      state.scoreAway += 1;
      state.goalMessage = 'GOAL! Teal Sharks score!';
    }
    state.excitement = 1;
    const gx = side === 'home' ? PITCH.right : PITCH.left;
    spawnConfetti(gx, PITCH_CENTRE_Y, 90);
    spawnConfetti((PITCH.left + PITCH.right) / 2, PITCH_CENTRE_Y, 60);
    state.phase = PHASE_GOAL;
    state.phaseTimer = 2.4;
  }

  function throwIn() {
    const outTeam = ball.state.lastTouch;
    const inTeam = outTeam === 'home' ? 'away' : 'home';
    const x = clamp(ball.state.x, PITCH.left + 30, PITCH.right - 30);
    const y = ball.state.y < PITCH_CENTRE_Y ? PITCH.top + 16 : PITCH.bottom - 16;
    const taker = nearestPlayer(players, inTeam, x, y, false);
    ball.resetTo(x, y);
    ball.giveTo(taker);
    state.outMessage = inTeam === 'home' ? 'Throw-in: Amber Foxes' : 'Throw-in: Teal Sharks';
    state.phase = PHASE_OUT;
    state.phaseTimer = 0.9;
    state.controlled = inTeam === 'home' ? taker : nearestPlayer(players, 'home', x, y, true);
  }

  /**
   * One fixed step. `control` drives the human's player: { moveX, moveY, sprint, shoot,
   * passTo, switch }. With `attract` set the human's side is AI-driven too and the clock
   * never runs, for the title screen's backdrop. Returns EVENT_* flags.
   */
  function step(dt, control) {
    let events = 0;
    stepParticles(dt);

    if (state.phase === PHASE_FULLTIME) {
      stepPlayers(players, ball, random, dt, null);
      return events;
    }

    if (state.phase === PHASE_GOAL || state.phase === PHASE_OUT || state.phase === PHASE_KICKOFF) {
      state.phaseTimer -= dt;
      // Players hold still for the whistle moment, the ball sits where it was left.
      if (state.phaseTimer <= 0) {
        // The team that conceded kicks off: the scorer touched the ball last.
        if (state.phase === PHASE_GOAL) kickoff(ball.state.lastTouch === 'home' ? 'away' : 'home');
        else if (state.phase === PHASE_OUT) state.phase = PHASE_PLAY;
        else state.phase = PHASE_PLAY;
      }
      return events;
    }

    // PHASE_PLAY
    if (!state.attract) {
      state.clock -= dt;
      if (state.clock <= 0) {
        state.clock = 0;
        state.phase = PHASE_FULLTIME;
        return events | EVENT_FULLTIME;
      }
    }

    const human = state.attract ? null : state.controlled;
    if (human) {
      stepHuman(human, control.moveX, control.moveY, control.sprint, dt);
      if (control.switch) {
        switchControlled();
        control.switch = false;
      }
      if (human.hasBall || ball.state.owner === human) {
        if (control.shoot) {
          if (shootBall(human, control.aimY)) events |= EVENT_KICK;
          control.shoot = false;
        } else if (control.passTo) {
          if (passBall(human, control.passTo.x, control.passTo.y)) events |= EVENT_KICK;
          control.passTo = null;
        }
      }
    }

    const decision = stepPlayers(players, ball, random, dt, human);
    if (decision) {
      if (decision.call === 'shoot') {
        if (shootBall(decision.player, PITCH_CENTRE_Y + (random() - 0.5) * 70)) events |= EVENT_KICK;
      } else if (decision.call === 'pass') {
        const mates = players.filter((p) => p.team === decision.player.team && p !== decision.player);
        const mate = mates[Math.floor(random() * mates.length)];
        if (mate && passBall(decision.player, mate.x, mate.y)) events |= EVENT_KICK;
      }
    }

    const tackler = tryTackles(players, ball, random, dt);
    if (tackler) {
      events |= EVENT_TACKLE;
      if (tackler.team === 'home') state.controlled = tackler;
    }
    if (tryKeeperSave(players, ball, random)) events |= EVENT_SAVE;
    const taker = tryTakeBall(players, ball);
    if (taker && taker.team === 'home') state.controlled = taker;

    const ballEvents = ball.step(dt);
    if (ballEvents & BALL_GOAL_HOME) {
      goalScored('home');
      events |= EVENT_GOAL_HOME;
    } else if (ballEvents & BALL_GOAL_AWAY) {
      goalScored('away');
      events |= EVENT_GOAL_AWAY;
    } else if (ballEvents & BALL_OUT) {
      throwIn();
      events |= EVENT_OUT;
    }

    for (const player of players) player.hasBall = ball.state.owner === player;

    state.switchTimer -= dt;
    if (state.switchTimer <= 0) {
      state.switchTimer = 0.25;
      refreshControlled();
    }
    return events;
  }

  reset();
  return { state, reset, kickoff, step, passBall, shootBall, switchControlled, refreshControlled };
}
