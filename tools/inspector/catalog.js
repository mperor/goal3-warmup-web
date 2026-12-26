// Poses & states: a list by situation on the left, the chosen one on the right: played large, its
// ticks with the poses, the events it sends to the ball and the box it meets the ball by, how it is
// set off, and where the plans of tests/plans.mjs go through it.
import { PLAYER_POSES } from '../../js/art/sprites.js';
import { drawnFacing, framePlayer } from '../../js/game/animation.js';
import { STATES } from '../../js/game/player.js';
import { BOXES, boxOf } from '../../js/game/reach.js';
import { FRAMES_PER_TICK, runPlan } from '../../tests/harness.mjs';
import { PLANS } from '../../tests/plans.mjs';
import { BOX, drawPose, escape, FRAME_MS, POSE_NAMES } from './shared.js';

// How each state is come into, by situation (read from js/game/player.js and practice.js).
const GROUPS = [
  ['Moving', {
    stand: 'Nothing held.',
    walk: 'A direction held; Up or Down alone treads on the spot.',
    run: 'A direction tapped twice.',
    ride: 'Running on the ball: the walking steps at twice the speed.',
    boost: 'Running: a direction tapped twice again.',
    skid: 'Running: the other direction. Slows to a stop.',
    jump: 'A+B without the ball, on the run, or with Up or Down.',
    fall: 'In a jump, once its kick is over.',
    land: 'Back on the ground, onto the ball, or getting up.',
  }],
  ['Diving', {
    dive: 'B with a direction, without the ball.',
    lie: 'Down from the dive, sliding.',
    push: 'Lying: a direction to the side held. Braces, then pushes himself along.',
    roll: 'Lying: Up or Down alone held. Rolls into the depth.',
  }],
  ['Taking the ball', {
    trap: 'A ball in the air comes to him as he stands or walks: it goes with him until it is down at his feet. By the thigh, or the foot when it is low.',
    juggle: 'Running under a ball in the air: knocked up, it goes along with him.',
  }],
  ['On the ground, with the ball', {
    pass: 'A. With Up or Down it goes into the depth (Up alone aims at a point far off).',
    highPass: 'A with the ball still up at his thigh as he traps it.',
    shot: 'B, towards the goal whichever way he faced. Up and Down steer it into the depth while it flies.',
    highShot: 'B with the ball still up at his thigh as he traps it.',
    lift: 'A+B standing still: straight up, to keep up with A or trap.',
    flick: 'A+B with a direction to the side held: a skid, then over his head. Also off a ball he rides.',
    feint: 'Running: Up or Down tapped twice. Into the depth and back out with a dash.',
  }],
  ['On the ground, without the ball', {
    keepUp: 'A at a ball he lifted, while it is in the air: knocked up again with the foot.',
    keepUpBehind: 'The same with the ball behind him, off the heel.',
    header: 'The same with the ball 48 px up or higher: headed up again.',
    swing: 'A, the ball lower than 32 px: a kick at it, or at the air.',
    groundVolley: 'A, the ball 32 px up or higher.',
    groundOverhead: 'B, the ball lower than 32 px: an overhead kick from the ground.',
    volleyShot: 'B, the ball 32 px up or higher.',
  }],
  ['In a jump, with the ball', {
    jumpKick: 'A: kicked off forward. With Up or Down it goes into the depth, as a pass does.',
    highJumpKick: 'A with the ball 16 px above him or higher.',
    volleyOwnBall: 'B towards the goal, or with Up or Down held: tossed up high, volleyed.',
    overheadOwnBall: 'B with no direction: floated up, an overhead kick.',
    bicycleOwnBall: 'B away from the goal: tossed up the way he turned, a bicycle kick.',
  }],
  ['In a jump, without the ball', {
    volley: 'A: a volley, chipping a ball in reach.',
    volleyShotAir: 'B towards the goal, or with Up or Down held: a volley shot.',
    overhead: 'B with no direction: an overhead kick, meeting the ball while the leg is up.',
    bicycle: 'B away from the goal: a bicycle kick.',
  }],
];

// Those that are another state seen differently.
const VARIANTS = { ride: { state: 'run', onBall: true } };
const stateOf = (name) => VARIANTS[name]?.state ?? name;

// How many ticks to show of a state without an end of its own: once round, or a whole jump.
const SHOWN_TICKS = { stand: 1, skid: 4, walk: 8, run: 4, ride: 4, jump: 17, fall: 8, dive: 13, trap: 4 };
const DIVE_RISING_TICKS = 6;

// The player as he looks and meets the ball on tick t of it.
function playerAt(name, t, facing = 'right') {
  const state = stateOf(name);
  const rising = state !== 'dive' || t <= DIVE_RISING_TICKS;
  return {
    state, t, facing, fresh: false, vz: rising ? 0 : -1, low: false, depth: -1, onBall: false,
    ...VARIANTS[name], look: { state, t, facing, rising },
  };
}

// Its ticks: [{ t, pose, step, box }], step counting the changes of pose.
function ticksOf(name) {
  const { ticks } = STATES[stateOf(name)];
  const list = [];
  for (let t = 1; t <= (Number.isFinite(ticks) ? ticks : SHOWN_TICKS[name]); t++) {
    const p = playerAt(name, t);
    const pose = framePlayer(p);
    const before = list[list.length - 1];
    list.push({ t, pose, step: before ? before.step + (before.pose === pose ? 0 : 1) : 0, box: boxOf(p) });
  }
  return list;
}

// Runs of ticks alike: [{ value, from, count }].
function runs(ticks, of) {
  const list = [];
  ticks.forEach((tick, i) => {
    const last = list[list.length - 1];
    if (last && last.key === of(tick)) last.count += 1;
    else list.push({ key: of(tick), tick, from: i, count: 1 });
  });
  return list;
}

function settings({ priority, air, ball, run, ticks, next }) {
  return [
    ['priority', priority === 0 ? '0: anything breaks it off' : `${priority}: only a state of a higher one breaks it off`],
    ['ticks', Number.isFinite(ticks) ? `${ticks}, then ${next}` : 'until something ends it'],
    ...(air ? [['air', 'in the air: only another such state can be asked for']] : []),
    ...(ball ? [['ball', 'only with the ball']] : []),
    ...(run ? [['run', run === 'on' ? 'the pad is read as in a run' : 'the pad is read as before it, in a run or not']] : []),
  ];
}

const STEP_COLORS = ['#3b5f9a', '#5a7fbf'];

// Where the plans go through each state: the first frame of each time it starts, per plan.
let seen = null;
function seenIn() {
  if (seen) return seen;
  seen = {};
  for (const [plan, [frames, inputs]] of Object.entries(PLANS)) {
    let before = null;
    runPlan(inputs, frames, () => {}, (s, { frame }) => {
      const { state, t } = s.player.look;
      const name = state === 'run' && s.player.onBall ? 'ride' : state;
      // Started on this frame: another one before, or the same one again from its start.
      if (!before || before.name !== name || before.t > t) (seen[name] ??= []).push({ plan, frame });
      before = { name, t };
    });
  }
  return seen;
}

export function initCatalog({ list, detail, showInTimeline }) {
  let preview = null; // { kind, ticks: [poses], t, playing, speed, mirror, timer }
  const buttons = new Map();

  function select(key) {
    buttons.forEach((button, k) => button.setAttribute('aria-current', String(k === key)));
    stopPreview();
    const [kind, name] = key.split(':');
    if (kind === 'state') showState(name);
    else showPoses();
  }

  // --- The list ---
  const entry = (key, label, note = '') => {
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = `${escape(label)}${note ? ` <small>${escape(note)}</small>` : ''}`;
    button.addEventListener('click', () => select(key));
    buttons.set(key, button);
    return button;
  };
  const heading = (text) => Object.assign(document.createElement('h3'), { textContent: text });
  for (const [group, states] of GROUPS) {
    list.append(heading(group), ...Object.keys(states).map((name) => {
      const { ticks } = STATES[stateOf(name)];
      return entry(`state:${name}`, name, Number.isFinite(ticks) ? `${ticks} ticks` : '');
    }));
  }
  list.append(heading('Poses'), entry('poses:all', `all ${PLAYER_POSES.length} poses`));

  // --- A state ---
  function showState(name) {
    const def = STATES[stateOf(name)];
    const [group, how] = GROUPS.map(([g, states]) => [g, states[name]]).find(([, h]) => h) ?? ['', ''];
    const ticks = ticksOf(name);
    const poses = runs(ticks, (tick) => tick.pose);
    const boxes = runs(ticks, (tick) => tick.box);
    const props = settings(def).map(([key, text]) => `<li><code>${key}</code> ${escape(text)}</li>`);
    const events = Object.entries(def.events ?? {}).map(([t, e]) => `<li>tick ${t}: <code>${e}</code></li>`);
    const meets = boxes.filter(({ key }) => key).map(({ key, tick, count }) => `<li>${count > 1 ? `ticks ${tick.t}–${tick.t + count - 1}` : `tick ${tick.t}`}: <code>${key}</code> ${escape(BOXES[key].note)}</li>`);
    const where = (seenIn()[name] ?? []).map(({ plan, frame }) => `<button type="button" data-plan="${escape(plan)}" data-frame="${frame}">${escape(plan)} @ ${frame}</button>`);
    detail.innerHTML = `
      <h2>${escape(name)} <small>${escape(group)}</small></h2>
      <p class="how">${escape(how)}</p>
      ${previewMarkup('tick')}
      <canvas class="gantt" height="96"></canvas>
      <p class="hint">One column per tick (3 frames)${Number.isFinite(def.ticks) ? '' : ', as long as it lasts'}. Bars: the poses in turn; below them the box he meets the ball by (js/game/reach.js); pins: what he does to his own ball. Click a tick to see it.</p>
      <div class="facts">
        <div><h4>Does to his ball</h4><ul>${events.join('') || '<li>nothing</li>'}</ul></div>
        <div><h4>Meets a ball by</h4><ul>${meets.join('') || '<li>nothing</li>'}</ul></div>
        <div><h4>Settings</h4><ul>${props.join('')}</ul></div>
        <div><h4>In the plans</h4><p class="links">${where.join('') || 'none of tests/plans.mjs'}</p></div>
      </div>`;
    detail.querySelectorAll('[data-plan]').forEach((b) => b.addEventListener('click', () => showInTimeline(b.dataset.plan, Number(b.dataset.frame))));
    const gantt = detail.querySelector('.gantt');
    const columnWidth = () => Math.min(44, (gantt.clientWidth - 2) / ticks.length);
    const drawGantt = (current) => {
      const ctx = setupCanvas(gantt);
      const cw = columnWidth();
      ctx.font = '10px ui-monospace, Consolas, monospace';
      ticks.forEach(({ t, step }, i) => {
        ctx.fillStyle = STEP_COLORS[step % 2];
        ctx.fillRect(i * cw + 1, 18, cw - 2, 26);
        ctx.fillStyle = '#8a909c';
        ctx.fillText(String(t), i * cw + 3, 12);
        if (i === current) {
          ctx.strokeStyle = '#ffd34d';
          ctx.lineWidth = 2;
          ctx.strokeRect(i * cw + 1, 1, cw - 2, 94);
        }
      });
      // Names once per run of ticks, as much of them as fits.
      ctx.font = '11px ui-monospace, Consolas, monospace';
      const fitting = (text, count) => text.slice(0, Math.max(1, Math.floor((count * cw - 4) / 7)));
      poses.forEach(({ key, from, count }) => {
        ctx.fillStyle = '#fff';
        const full = `${POSE_NAMES[key]} ×${count}`;
        ctx.fillText(count > 1 && full.length * 7 < count * cw - 4 ? full : fitting(POSE_NAMES[key], count), from * cw + 4, 35);
      });
      boxes.filter(({ key }) => key).forEach(({ key, from, count }) => {
        ctx.fillStyle = 'rgba(255, 211, 77, 0.18)';
        ctx.fillRect(from * cw + 1, 48, count * cw - 2, 16);
        ctx.fillStyle = '#ffd34d';
        ctx.fillText(fitting(key, count), from * cw + 4, 60);
      });
      Object.entries(def.events ?? {}).forEach(([t, e]) => pin(ctx, (Number(t) - 0.5) * cw, 78, e));
    };
    startPreview({ name, ticks, draw: drawGantt });
    gantt.addEventListener('pointerdown', (event) => seekPreview(Math.min(ticks.length - 1, Math.floor(event.offsetX / columnWidth()))));
  }

  // --- All poses: a sheet; each with the states that use it ---
  function showPoses() {
    const names = GROUPS.flatMap(([, states]) => Object.keys(states));
    const users = PLAYER_POSES.map((_, i) => [
      ...names.filter((name) => ticksOf(name).some(({ pose }) => pose === i)),
      ...(LOW_POSE === POSE_NAMES[i] ? ['trap and juggle, low'] : []),
    ]);
    detail.innerHTML = `<h2>Poses <small>as the original's sprites, both ways</small></h2>
      <div class="sheet">${PLAYER_POSES.map((_, i) => `
        <figure><canvas width="${BOX * 2}" height="${BOX}" data-pose="${i}"></canvas>
        <figcaption><b>${i} ${POSE_NAMES[i] ?? ''}</b><br>${users[i].map(escape).join(', ') || 'none'}</figcaption></figure>`).join('')}
      </div>`;
    detail.querySelectorAll('[data-pose]').forEach((canvas) => {
      const ctx = canvas.getContext('2d');
      drawPose(ctx, Number(canvas.dataset.pose), { mirror: false });
      drawPose(ctx, Number(canvas.dataset.pose), { mirror: true, x: BOX });
    });
  }

  // --- The large preview, played or stepped ---
  function previewMarkup(unit) {
    return `<div class="player-preview">
      <canvas class="big" width="${BOX}" height="${BOX}"></canvas>
      <div class="controls">
        <button type="button" data-p="play">⏸</button>
        <button type="button" data-p="-1" title="${unit} back">◀</button>
        <button type="button" data-p="1" title="${unit} on">▶</button>
        <label>Speed <select data-p="speed"><option value="1">1×</option><option value="0.5">½×</option><option value="0.25" selected>¼×</option></select></label>
        <label><input type="checkbox" data-p="left"> facing left</label>
        <span class="position"></span>
      </div></div>`;
  }

  function startPreview({ name, ticks, draw }) {
    const big = detail.querySelector('.big');
    const ctx = big.getContext('2d');
    const mine = { ticks, i: 0, playing: true, last: performance.now(), carry: 0 };
    preview = mine;
    const show = () => {
      ctx.clearRect(0, 0, BOX, BOX);
      const { t, pose } = ticks[preview.i];
      const facing = detail.querySelector('[data-p="left"]').checked ? 'left' : 'right';
      drawPose(ctx, pose, { mirror: drawnFacing(playerAt(name, t, facing), pose) === 'right' });
      draw(preview.i);
      detail.querySelector('.position').textContent = `tick ${t} of ${ticks.length}: ${POSE_NAMES[pose]}`;
    };
    preview.show = show;
    const control = (key) => detail.querySelector(`[data-p="${key}"]`);
    control('play').addEventListener('click', () => {
      preview.playing = !preview.playing;
      control('play').textContent = preview.playing ? '⏸' : '▶';
      preview.last = performance.now();
      if (preview.playing) requestAnimationFrame(loop);
    });
    control('-1').addEventListener('click', () => seekPreview(preview.i - 1));
    control('1').addEventListener('click', () => seekPreview(preview.i + 1));
    control('left').addEventListener('change', show);
    // One loop per preview: a newer one (another state chosen) stops this.
    const loop = (now) => {
      if (preview !== mine || !mine.playing || detail.closest('[hidden]')) return;
      preview.carry += (Math.max(0, now - preview.last) / FRAME_MS) * Number(control('speed').value);
      preview.last = now;
      const steps = Math.floor(preview.carry / FRAMES_PER_TICK);
      if (steps) {
        preview.carry -= steps * FRAMES_PER_TICK;
        preview.i = (preview.i + steps) % ticks.length;
        show();
      }
      requestAnimationFrame(loop);
    };
    show();
    requestAnimationFrame(loop);
  }

  function seekPreview(i) {
    if (!preview) return;
    preview.playing = false;
    detail.querySelector('[data-p="play"]').textContent = '▶';
    preview.i = (i + preview.ticks.length) % preview.ticks.length;
    preview.show();
  }

  function stopPreview() {
    if (preview) preview.playing = false;
    preview = null;
  }

  return {
    select,
    // Resumes the preview when the tab is shown again.
    shown: () => {
      if (!preview) return;
      preview.show();
      if (preview.playing) {
        preview.playing = false;
        detail.querySelector('[data-p="play"]').click();
      }
    },
  };
}

// Trapping or juggling a low ball he takes this pose instead (framePlayer in js/game/animation.js).
const LOW_POSE = 'lift';

function setupCanvas(canvas) {
  const width = canvas.clientWidth;
  if (canvas.width !== width) canvas.width = width;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  return ctx;
}

function pin(ctx, x, y, text) {
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.moveTo(x, y - 6);
  ctx.lineTo(x - 4, y);
  ctx.lineTo(x + 4, y);
  ctx.fill();
  ctx.font = '11px ui-monospace, Consolas, monospace';
  ctx.fillText(text, x + 6, y + 4);
}
