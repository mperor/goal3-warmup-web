// The player and the ball together, as one would describe them: what a press does with the ball
// and which sounds go with it. Timings as in tests/plans.mjs (frames from the start of the screen).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPractice, tickPractice } from '../js/game/practice.js';
import { doubleTap, runPlan, tap } from './harness.mjs';

const IDLE = { left: false, right: false, up: false, down: false, a: false, b: false };

// Every tick as { frame, mode, action, hasBall, ball: {x, z, vx, vz}, sounds, events }.
function play(plan, frames) {
  const ticks = [];
  runPlan(plan, frames, (s, { frame }) => {
    const { player: p, ball: b } = s;
    ticks.push({
      frame, mode: p.mode, action: p.action?.name ?? null, hasBall: p.hasBall, x: p.x,
      ball: { x: b.x, z: b.z, vx: b.vx, vz: b.vz }, sounds: [...s.sounds], events: s.events.map((e) => e.type),
    });
  });
  return ticks;
}

const firstWith = (ticks, sound, after = 0) => ticks.find((t) => t.frame >= after && t.sounds.includes(sound));

test('the player starts with the ball at his feet', () => {
  const [first] = play([], 3);
  assert.equal(first.hasBall, true);
  assert.equal(first.ball.z < 1, true);
});

test('A with the ball passes it: a kick, it flies off forward, and it cannot be taken back at once', () => {
  const ticks = play(tap(30, 'A'), 200);
  const kick = firstWith(ticks, 'kick');
  assert.ok(kick, 'a kick sound');
  assert.equal(kick.hasBall, false);
  assert.ok(kick.ball.vx > 0 && kick.ball.vz > 0, 'forward and up');
  assert.equal(kick.action, 'pass');
  const next = ticks.filter((t) => t.frame > kick.frame).slice(0, 9);
  assert.ok(next.every((t) => !t.hasBall), 'not his again on the next ticks');
});

test('a pass goes the way held as the ball leaves the foot, not the way held with A', () => {
  const kick = firstWith(play([...tap(24, 'A'), [30, 60, 'L']], 100), 'kick');
  assert.equal(kick.ball.vx, -3);
  const deep = firstWith(play([...tap(24, 'A'), [34, 60, 'D']], 100), 'kick');
  assert.equal(deep.ball.vx, 0x2cc / 256);
});

// Standing, facing right, a lifted ball dropping to him: walked under it by `steps` frames first.
for (const [where, steps, way] of [['ahead of him goes on to the right', 3, 1], ['behind him to the left', 15, -1]]) {
  test(`trapped from standing, a ball ${where}`, () => {
    const trap = [];
    runPlan([...tap(30, 'AB'), [49, 49 + steps, 'R']], 200, (s) => {
      if (s.contact.kind === 'trapped') trap.push(s);
      if (trap.length === 1) trap.vx ??= s.ball.vx;
    });
    assert.equal(trap.vx, 0.5 * way);
  });
}

test('A+B standing with the ball lifts it straight up; it comes back down to him', () => {
  const ticks = play(tap(31, 'AB'), 300);
  const lifted = ticks.find((t) => t.action === 'lift' && !t.hasBall);
  assert.ok(lifted, 'the lift lets go of the ball');
  assert.equal(lifted.ball.vx, 0);
  const top = Math.max(...ticks.map((t) => t.ball.z));
  assert.ok(top > 60, `goes up high (${top} px)`);
  const back = ticks.find((t) => t.frame >= lifted.frame && t.events.includes('pickup'));
  assert.ok(back, 'taken back');
});

test('A as the lifted ball drops to his foot knocks it up again', () => {
  const ticks = play([[40, 70, 'R'], ...tap(120, 'AB'), ...tap(208, 'A')], 330);
  const keepUp = ticks.find((t) => t.action === 'keepUp' && t.events.includes('kick'));
  assert.ok(keepUp, 'a kick while keeping it up');
  assert.ok(keepUp.ball.vz > 0, 'the ball goes up again');
  assert.equal(keepUp.hasBall, false);
});

test('A at a ball high above him heads it up as it comes down to him', () => {
  const ticks = play([...tap(31, 'AB'), ...tap(103, 'A')], 160);
  const kick = ticks.find((t) => t.action === 'header' && t.events.includes('kick'));
  assert.ok(kick, 'met by the header');
  assert.ok(kick.ball.vz > 0 && kick.ball.vx === 0, 'straight up');
});

test('A breaks off the volley B started, but not once it has met the ball', () => {
  const kicks = (a) => play([...tap(31, 'AB'), ...tap(100, 'B'), ...tap(a, 'A')], 200).map((t) => t.action);
  assert.ok(kicks(109).includes('keepUp'));
  assert.deepEqual([...new Set(kicks(121))], [null, 'lift', 'volleyShot']);
});

test('pushing along on the ground he knocks a ball near him on the way he goes', () => {
  const s = createPractice(100, 118);
  Object.assign(s.player, { mode: 'dive', facing: 'right' });
  s.player.dive.landed = true;
  for (let i = 0; i < 8 && s.ball.vx === 0; i++) tickPractice(s, { ...IDLE, right: true });
  assert.equal(s.ball.vx, 2.25);
  assert.equal(s.ball.vz, 1);
  assert.equal(s.events[0].by, 'crawl');
});

test('an overhead kick in a jump sends a dropping ball towards the goal at 8 px/tick', () => {
  const plan = [...tap(31, 'AB'), ...tap(115, 'A'), ...tap(181, 'AB'), ...tap(190, 'B')];
  const ticks = play(plan, 330);
  const jump = firstWith(ticks, 'jump', 181);
  const shot = firstWith(ticks, 'shot', 181);
  const land = firstWith(ticks, 'land', 181);
  assert.ok(jump && shot && land, 'jump, shot and landing sounds');
  assert.ok(jump.frame < shot.frame && shot.frame < land.frame, 'in that order');
  assert.equal(shot.action, 'overhead');
  assert.equal(shot.ball.vx, 8);
});

test('a double tap starts a run with the ball; the other way then skids', () => {
  const ticks = play([...doubleTap(60, 'L'), [72, 95, 'L'], [95, 125, 'R']], 160);
  const run = ticks.find((t) => t.mode === 'run');
  const skid = ticks.find((t) => t.mode === 'skid');
  assert.ok(run && skid && run.frame < skid.frame, 'a run, then a skid');
  assert.equal(run.hasBall, true);
});

test('the ball hits the ground with a bounce sound after a pass', () => {
  const ticks = play(tap(30, 'A'), 300);
  assert.ok(firstWith(ticks, 'bounce', 30));
});

test('the record of a tick says what made each kick and where the ball was', () => {
  const plan = [...tap(31, 'AB'), ...tap(115, 'A'), ...tap(181, 'AB'), ...tap(190, 'B')];
  const events = [];
  runPlan(plan, 330, (s) => {
    events.push(...s.events);
  });
  const keepUp = events.find((e) => e.type === 'kick' && e.by === 'keepUp');
  const overhead = events.find((e) => e.type === 'shot' && e.by === 'overhead');
  assert.ok(keepUp, 'the keep-up is a kick by keepUp');
  assert.ok(overhead, 'the overhead kick is a shot by overhead');
  // Met within the overhead kick's reach (practice.js: 13 px ahead, 11.25 px up).
  assert.ok(overhead.dx > 0 && overhead.dx <= 13 && overhead.dz <= 11.25, `met at dx ${overhead.dx}, dz ${overhead.dz}`);
});

test('A+B while trapping a ball at the thigh, the way he faces held: he takes it and flicks it, staying down', () => {
  const plan = [[20, 24, 'L'], [28, 32, 'L'], [32, 81, 'L'], ...tap(32, 'AB'), [37, 40, 'BL'], [84, 88, 'L'], [92, 96, 'L'],
    [96, 133, 'L'], [133, 137, 'R'], [141, 145, 'R'], [145, 199, 'R'], ...tap(164, 'AB')];
  const ticks = play(plan, 200);
  const trapped = ticks.filter((t) => t.frame < 165).at(-1);
  const flick = ticks.find((t) => t.frame > 160 && t.action === 'flick');
  assert.ok(flick, 'a flick');
  assert.equal(flick.frame, 165);
  assert.equal(flick.hasBall, true, 'the ball taken on that tick');
  assert.ok(ticks.every((t) => t.frame < 160 || t.mode !== 'air'), 'no jump');
  assert.ok(trapped.ball.z > 16, `trapped at the thigh (${trapped.ball.z} px up)`);
});


// The sounds of the original, logged over plans of tools/simulate.py (here a frame earlier, see
// docs/fidelity.md) from their fifth frame on: frame, then the sounds.
const SOUNDS = {
  'keep-up-overhead': [[...tap(30, 'AB'), ...tap(114, 'A', 3), ...tap(180, 'AB', 3), ...tap(189, 'B', 3)], 230,
    '126 touch, 180 jump, 216 shot'],
  'kick-high-a-24': [[...tap(30, 'AB'), ...tap(102, 'A', 3)], 200, '117 touch'],
  'mount-walk-51': [[...tap(9, 'A'), [299, 410, 'R'], ...tap(350, 'AB')], 400,
    '24 kick, 126 bounce, 195 bounce, 219 bounce, 228 bounce, 351 jump, 387 mount'],
  'mount-walk-72': [[...tap(9, 'A'), [299, 431, 'R'], ...tap(371, 'AB')], 430,
    '24 kick, 126 bounce, 195 bounce, 219 bounce, 228 bounce, 372 jump, 381 touch, 420 land'],
  'feint-u-tap': [[...doubleTap(29, 'U'), ...tap(47, 'U', 4)], 125,
    '45 dribble, 48 dribble, 57 trick, 69 dribble, 72 dribble, 93 dribble, 96 dribble, 117 dribble, 120 dribble'],
  'airhit-0-110': [tap(30, 'AB'), 150, '135 bounce+touch'],
};
for (const [name, [plan, frames, sounds]] of Object.entries(SOUNDS)) {
  test(`the sounds of ${name} are the original's`, () => {
    const heard = play(plan, frames).filter((t) => t.frame > 3 && t.sounds.length).map((t) => `${t.frame} ${t.sounds.join('+')}`);
    assert.equal(heard.join(', '), sounds);
  });
}
