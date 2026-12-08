// Boot and the one loop: input is read every frame, the match advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time. On the
// title screen the match plays itself behind the panel, so the game is visible at once.
//
// ?seed=N fixes the match. ?shot=start|play|end (with &seed=N) stages that scene instead
// of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_FULLTIME,
  EVENT_GOAL_AWAY,
  EVENT_GOAL_HOME,
  EVENT_KICK,
  EVENT_SAVE,
  EVENT_TACKLE,
  createMatch,
} from './match.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, ACTION_SWITCH, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const match = createMatch(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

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
    // Storage can be off (private windows): the best tally then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, match);
  let painted = 0;
  function paint() {
    renderer.draw(match.state, scene.screen, scene.best, { x: 640, y: 392 }, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  match.state.attract = true;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    match.reset();
    match.state.attract = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.whistle(false);
    announce('Kick off. Amber Foxes against Teal Sharks, three minutes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (match.state.scoreHome > best) {
      best = match.state.scoreHome;
      saveBest(best);
    }
    const home = match.state.scoreHome;
    const away = match.state.scoreAway;
    announce(`Full time. Amber Foxes ${home}, Teal Sharks ${away}. Best ${best}.`);
  }

  /** Build this frame's control for the driven player from the held keys and one-shot presses. */
  function buildControl(actions) {
    const move = input.move();
    const mouse = input.mouse();
    return {
      moveX: move.x,
      moveY: move.y,
      sprint: input.sprint(),
      shoot: (actions & ACTION_SHOOT) !== 0,
      passTo: (actions & ACTION_PASS) !== 0 ? input.takePassPoint() : null,
      switch: (actions & ACTION_SWITCH) !== 0,
      aimY: mouse.y,
    };
  }

  function handleActions(actions) {
    if ((actions & (ACTION_CONFIRM | ACTION_SHOOT)) !== 0 && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
    } else if ((actions & ACTION_PAUSE) !== 0 && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if ((actions & (ACTION_PAUSE | ACTION_CONFIRM)) !== 0 && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function react(events) {
    if (events & EVENT_GOAL_HOME) {
      audio.cheer();
      announce(`Goal! Amber Foxes ${match.state.scoreHome}, Teal Sharks ${match.state.scoreAway}.`);
    } else if (events & EVENT_GOAL_AWAY) {
      audio.cheer();
      announce(`Goal for Teal Sharks. Foxes ${match.state.scoreHome}, Sharks ${match.state.scoreAway}.`);
    }
    if (events & EVENT_KICK) audio.kick();
    if (events & EVENT_SAVE) audio.click();
    if (events & EVENT_TACKLE) audio.click();
    if (events & EVENT_FULLTIME) {
      audio.whistle(true);
      endGame();
    }
  }

  function step(control) {
    if (screen === SCREEN_TITLE) {
      match.step(STEP, { moveX: 0, moveY: 0, sprint: false, shoot: false, passTo: null, switch: false, aimY: 392 });
      return;
    }
    react(match.step(STEP, control));
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      const control = buildControl(actions);
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(control);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(match.state, screen, best, input.mouse(), now / 1000);
  }

  // Leaving the tab pauses a running game rather than letting the match run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Harbour Cup. Amber Foxes against Teal Sharks. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
