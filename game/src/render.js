// Drawing only: the match's state and the current screen in, pixels out. The 1280x720
// field is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The pitch is striped and marked, the crowd bounces when a goal goes in, the
// ball's shadow stays on the grass while a shot rises above it, and the scoreboard bar
// always shows both teams, the score and the clock.
import { FONT, GOAL, PALETTE, PITCH, PITCH_CENTRE_Y, TEAMS, VIEW } from './config.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_KICKOFF, PHASE_OUT } from './match.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };
const STRIPES = 10;

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${rest < 10 ? '0' : ''}${rest}`;
}

/** A stable 0..1 hash for a crowd dot, so the stands never flicker between frames. */
function dotHash(index) {
  const x = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${weight ?? ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawCrowd(state, time) {
    const excitement = state.excitement;
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 64, VIEW.width, PITCH.top - 64);
    context.fillRect(0, PITCH.bottom, VIEW.width, VIEW.height - PITCH.bottom);
    context.fillRect(0, PITCH.top, PITCH.left, PITCH.bottom - PITCH.top);
    context.fillRect(PITCH.right, PITCH.top, VIEW.width - PITCH.right, PITCH.bottom - PITCH.top);
    const dots = [];
    for (let x = 6; x < VIEW.width; x += 11) {
      dots.push([x, 74], [x, 86], [x, PITCH.bottom + 10], [x, PITCH.bottom + 22]);
    }
    for (let y = PITCH.top + 12; y < PITCH.bottom; y += 11) {
      dots.push([14, y], [26, y], [VIEW.width - 14, y], [VIEW.width - 26, y]);
    }
    for (let i = 0; i < dots.length; i += 1) {
      const [x, y] = dots[i];
      const h = dotHash(i);
      const bounce = Math.sin(time * 5 + h * 9) * 1.2 + excitement * Math.abs(Math.sin(time * 9 + h * 12)) * 6;
      context.fillStyle = h < 0.25 ? '#e8b4b8' : h < 0.5 ? '#b8c8e8' : h < 0.75 ? '#f2e2b8' : '#c8e8c8';
      context.beginPath();
      context.arc(x, y - bounce, 3.1, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawGoalNet(lineX, side) {
    const x0 = side < 0 ? lineX - GOAL.depth : lineX;
    context.strokeStyle = PALETTE.net;
    context.lineWidth = 1;
    for (let x = x0; x <= x0 + GOAL.depth; x += 6) {
      context.beginPath();
      context.moveTo(x, PITCH_CENTRE_Y - GOAL.halfWidth);
      context.lineTo(x, PITCH_CENTRE_Y + GOAL.halfWidth);
      context.stroke();
    }
    for (let y = PITCH_CENTRE_Y - GOAL.halfWidth; y <= PITCH_CENTRE_Y + GOAL.halfWidth; y += 6) {
      context.beginPath();
      context.moveTo(x0, y);
      context.lineTo(x0 + GOAL.depth, y);
      context.stroke();
    }
    context.strokeStyle = PALETTE.goalFrame;
    context.lineWidth = 4;
    context.strokeRect(x0, PITCH_CENTRE_Y - GOAL.halfWidth, GOAL.depth, GOAL.halfWidth * 2);
  }

  function drawPitch() {
    const stripeW = (PITCH.right - PITCH.left) / STRIPES;
    for (let i = 0; i < STRIPES; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.bottom - PITCH.top);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    context.beginPath();
    context.moveTo((PITCH.left + PITCH.right) / 2, PITCH.top);
    context.lineTo((PITCH.left + PITCH.right) / 2, PITCH.bottom);
    context.stroke();
    context.beginPath();
    context.arc((PITCH.left + PITCH.right) / 2, PITCH_CENTRE_Y, 82, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc((PITCH.left + PITCH.right) / 2, PITCH_CENTRE_Y, 4, 0, Math.PI * 2);
    context.fill();
    for (const side of [-1, 1]) {
      const boxX = side < 0 ? PITCH.left : PITCH.right - 150;
      context.strokeRect(boxX, PITCH_CENTRE_Y - 130, 150, 260);
      const goalX = side < 0 ? PITCH.left : PITCH.right - 70;
      context.strokeRect(goalX, PITCH_CENTRE_Y - 80, 70, 160);
      const spotX = side < 0 ? PITCH.left + 108 : PITCH.right - 108;
      context.beginPath();
      context.arc(spotX, PITCH_CENTRE_Y, 4, 0, Math.PI * 2);
      context.fill();
    }
    for (const [cx, cy] of [
      [PITCH.left, PITCH.top],
      [PITCH.right, PITCH.top],
      [PITCH.left, PITCH.bottom],
      [PITCH.right, PITCH.bottom],
    ]) {
      context.beginPath();
      context.arc(cx, cy, 12, 0, Math.PI * 2);
      context.stroke();
    }
    drawGoalNet(PITCH.left, -1);
    drawGoalNet(PITCH.right, 1);
  }

  function drawPlayers(state) {
    const controlled = state.controlled;
    for (const player of state.players) {
      const isControlled = player === controlled;
      if (isControlled) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 3;
        context.beginPath();
        context.arc(player.x, player.y, 20, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = '#ffffff';
        context.beginPath();
        context.moveTo(player.x, player.y - 30);
        context.lineTo(player.x - 6, player.y - 40);
        context.lineTo(player.x + 6, player.y - 40);
        context.closePath();
        context.fill();
      }
      context.fillStyle = player.role === 'keeper' ? player.keeperShirt : player.shirt;
      context.beginPath();
      context.arc(player.x, player.y, 13, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(0,0,0,0.45)';
      context.lineWidth = 2;
      context.stroke();
      context.strokeStyle = 'rgba(255,255,255,0.85)';
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(player.x, player.y);
      context.lineTo(player.x + player.faceX * 17, player.y + player.faceY * 17);
      context.stroke();
      text(String(player.number), player.x, player.y + 4.5, 13, '#101820', 'center', 'bold ');
      if (isControlled) {
        const w = 40;
        const ratio = Math.max(0, player.stamina / 100);
        context.fillStyle = 'rgba(0,0,0,0.5)';
        context.fillRect(player.x - w / 2, player.y + 20, w, 5);
        context.fillStyle = ratio > 0.5 ? '#7dd87d' : ratio > 0.2 ? '#f2c94c' : '#e5534b';
        context.fillRect(player.x - w / 2, player.y + 20, w * ratio, 5);
      }
    }
  }

  function drawBall(ball) {
    const heightRatio = Math.min(1, ball.z / 260);
    context.fillStyle = `rgba(0,0,0,${0.35 - heightRatio * 0.2})`;
    context.beginPath();
    context.ellipse(ball.x, ball.y, 9 - heightRatio * 3, 4 - heightRatio * 1.5, 0, 0, Math.PI * 2);
    context.fill();
    const by = ball.y - ball.z;
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, by, 9, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(0,0,0,0.4)';
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = PALETTE.ballMark;
    for (let i = 0; i < 3; i += 1) {
      const angle = ball.spin + (i * Math.PI * 2) / 3;
      context.beginPath();
      context.arc(ball.x + Math.cos(angle) * 4.5, by + Math.sin(angle) * 4.5, 2.1, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      context.globalAlpha = Math.max(0, 1 - p.age / p.life);
      context.fillStyle = p.colour;
      context.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    context.globalAlpha = 1;
  }

  function drawAim(state, mouse) {
    const controlled = state.controlled;
    const ball = state.ball;
    if (!controlled || ball.owner !== controlled || state.phase !== 'play') return;
    context.strokeStyle = 'rgba(255,255,255,0.55)';
    context.lineWidth = 2;
    context.setLineDash([7, 7]);
    context.beginPath();
    context.moveTo(controlled.x, controlled.y);
    context.lineTo(mouse.x, mouse.y);
    context.stroke();
    context.setLineDash([]);
    context.strokeStyle = '#ffffff';
    context.beginPath();
    context.arc(mouse.x, mouse.y, 8, 0, Math.PI * 2);
    context.stroke();
  }

  function drawScoreboard(state) {
    context.fillStyle = PALETTE.bar;
    context.fillRect(0, 0, VIEW.width, 64);
    context.fillStyle = TEAMS.home.shirt;
    context.fillRect(28, 18, 30, 28);
    text(TEAMS.home.name, 70, 40, 24, PALETTE.barText, 'left', 'bold ');
    text(String(state.scoreHome), 300, 42, 34, PALETTE.barText, 'center', 'bold ');
    text(':', 330, 42, 30, PALETTE.muted, 'center', 'bold ');
    text(String(state.scoreAway), 360, 42, 34, PALETTE.barText, 'center', 'bold ');
    text(TEAMS.away.name, 950, 40, 24, PALETTE.barText, 'right', 'bold ');
    context.fillStyle = TEAMS.away.shirt;
    context.fillRect(962, 18, 30, 28);
    text(formatClock(state.clock), VIEW.width / 2, 34, 30, PALETTE.barText, 'center', 'bold ');
    text('HARBOUR CUP', VIEW.width / 2, 56, 13, PALETTE.muted, 'center');
  }

  function drawBanner(state) {
    context.textBaseline = 'alphabetic';
    if (state.phase === PHASE_GOAL) {
      text('GOAL!', VIEW.width / 2, 330, 84, PALETTE.banner, 'center', 'bold ');
      text(state.goalMessage, VIEW.width / 2, 378, 28, '#ffffff', 'center');
    } else if (state.phase === PHASE_KICKOFF) {
      text('KICK OFF', VIEW.width / 2, 200, 40, '#ffffff', 'center', 'bold ');
    } else if (state.phase === PHASE_OUT) {
      text(state.outMessage, VIEW.width / 2, 200, 30, '#ffffff', 'center', 'bold ');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (VIEW.width - PANEL.width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = 'rgba(16,24,32,0.94)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, VIEW.width / 2, y + 78, 46, PALETTE.barText, 'center', 'bold ');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], VIEW.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.hint, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 38, 23, PALETTE.gold, 'center');
  }

  function drawHint(state) {
    const controlled = state.controlled;
    context.textBaseline = 'alphabetic';
    text('WASD / arrows move · Shift sprint · Click pass · Space shoot · Q switch player · P pause', VIEW.width / 2, VIEW.height - 8, 15, PALETTE.hint, 'center');
    if (controlled) {
      text(`You: #${controlled.number} ${TEAMS.home.name}`, 14, VIEW.height - 8, 15, '#ffffff', 'left', 'bold ');
    }
  }

  const TITLE_LINES = [
    'Amber Foxes vs Teal Sharks · 5-a-side · 3 minutes',
    'Pass with a click, shoot with Space, sprint with Shift.',
    'Shape the move: pass, press, shoot, and mind your stamina.',
    '',
  ];
  const PAUSED_LINES = ['The match waits for you.'];
  const OVER_LINES = ['', '', ''];

  /** Paint one frame: the stands, the pitch, the players, the ball, the HUD and the screen's panel. */
  function draw(state, screen, best, mouse, time) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawCrowd(state, time);
    drawPitch();
    drawPlayers(state);
    drawBall(state.ball);
    drawParticles(state);
    drawAim(state, mouse);
    drawScoreboard(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawBanner(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[3] = `Best Foxes goals in a match: ${best}`;
      drawPanel('HARBOUR CUP', TITLE_LINES, 'Press Space or click to kick off');
      return;
    }
    if (screen === SCREEN_PLAY) {
      drawHint(state);
      return;
    }
    if (screen === SCREEN_PAUSED) {
      drawHint(state);
      drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
      return;
    }
    const home = state.scoreHome;
    const away = state.scoreAway;
    const result = home > away ? 'Amber Foxes win!' : away > home ? 'Teal Sharks win.' : 'A draw.';
    OVER_LINES[0] = `Full time: ${TEAMS.home.name} ${home} – ${away} ${TEAMS.away.name}`;
    OVER_LINES[1] = result;
    OVER_LINES[2] = `Best Foxes goals in a match: ${best}`;
    drawPanel('Full time', OVER_LINES, 'Press Space or click to play again');
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
