// The player, as the original has him: a machine of states. On each logic tick the pad is read into
// what he is to do next (`wanted`), that is taken up if the state he is in lets it (its priority), and
// the state then moves him. Read off the original's code and checked against its RAM
// (tools/compare_sim.mjs, tools/check_replay.mjs).
//
// What a state goes over into at the end of a tick is `fresh` until its first tick: he still looks as
// before, and what the pad asks for on the next tick waits one more (with the pad not read then).
import { POSE } from './poses.js';

// Speeds are px per logic tick (3 frames).
const WALK_SPEED = 2.3125;
const RUN_SPEED = 3.5;
const RIDE_RUN_SPEED = 3.25; // running on the ball
const BOOST_SPEED = 5;
const DIVE_SPEED = 4;
const PUSH_SPEED = 4;
const FEINT_SPEEDS = [4, 4, 4, 0, 0, 0, 16, 16];
// Slowing down, per tick.
const SLOW = { stand: 0.75, slide: 0.625, other: 1 };
const JUMP_VZ = 4;
const DIVE_VZ = 3;
const GRAVITY = 0.5;
// A direction held in the air: this much a tick, less with Up or Down.
const AIR_CONTROL = 3 / 64;
const AIR_CONTROL_DIAGONAL = 1 / 32;
// The whole-pixel byte of his speed in the air goes no further than this (so to the left -5.05 is -6).
const AIR_SPEED_MAX = 6;
// Soft side walls: a player past these whole pixels is pushed back 1 px per pixel over, each tick.
const WALL_LEFT = 32;
const WALL_RIGHT = 224;
// On the ball: this high while he lands on it, then standing on it.
const MOUNT_Z = 9;
export const RIDE_Z = 13;
// The push along the ground comes after bracing for it.
const BRACE_TICKS = 4;

// A or B alone counts once it has been held this many ticks more (the other one may follow: A+B).
const AB_WAIT = 2;
// A second press of a direction within this many ticks is a double tap.
const DOUBLE_TAP_TICKS = 6;

// Up or Down with a direction: the part of the speed that is left sideways. On the original's 8.8
// speeds, shifted: a speed to the left loses a little less (-1.641, not -1.633).
function diagonal(v) {
  const raw = Math.round(v * 256);
  return ((raw >> 1) + (raw >> 3) + (raw >> 4) + (raw >> 6) + (raw >> 8)) / 256;
}

// The states:
//   priority  a state is broken off only for one of a higher priority (0: for any)
//   air       in the air; there only another such state can be asked for
//   ball      only with the ball
//   run       the pad is read as in a run after it: 'on', or 'keep' (as before); otherwise not
//   ticks     how long it lasts, and what comes then (`next`); none: until something else ends it
//   steps     its poses, [pose, ticks] (those without: js/game/animation.js)
//   events    what he does to his own ball, by tick (js/game/practice.js)
// A kick at a ball that is not his meets it by the box it has on each tick (js/game/reach.js).
export const STATES = {
  stand: { priority: 0 },
  walk: { priority: 0 },
  run: { priority: 2, run: 'on' },
  boost: { priority: 3, run: 'on', steps: [[POSE.sprint1, 1], [POSE.sprint2, 1], [POSE.sprint1, 1], [POSE.sprint2, 1], [POSE.sprint1, 1], [POSE.sprint2, 2]], next: 'run' },
  // A boost by Up or Down with the ball: a feint into the depth of the pitch, a stop, then a dash back
  // out (on this screen only the sideways part shows).
  feint: { priority: 4, ball: true, run: 'keep', steps: [[POSE.stand, 1], [POSE.feint, 1], [POSE.dive, 3], [POSE.air, 1], [POSE.dash, 2]], next: 'run' },
  skid: { priority: 3 },
  land: { priority: 3, steps: [[POSE.land, 5]], next: 'stand' },
  trap: { priority: 1 },
  juggle: { priority: 3, run: 'keep', ticks: 3, next: 'run' },

  jump: { priority: 4, air: true, run: 'keep', steps: [[POSE.air, Infinity]] },
  // In a jump, once its kick is over.
  fall: { priority: 7, air: true, run: 'keep', steps: [[POSE.air, Infinity]] },

  // Without the ball, B with a direction: a dive, a slide, getting up. Lying there a direction pushes
  // him along; Up or Down alone rolls him into the depth.
  dive: { priority: 5, air: true, run: 'keep' },
  lie: { priority: 3, steps: [[POSE.slide, 7]], next: 'land' },
  push: { priority: 4, steps: [[POSE.crawl, 3], [POSE.slide, 4]], next: 'lie' },
  roll: { priority: 4, ticks: 7, next: 'lie' },

  // Kicks on the ground, at his own ball: low at the feet, or still up at his thigh as he traps it.
  pass: { priority: 4, ball: true, run: 'keep', steps: [[POSE.pass, 4], [POSE.jumpKick, 5]], events: { 5: 'pass' }, next: 'stand' },
  highPass: { priority: 4, ball: true, run: 'keep', steps: [[POSE.windUp, 3], [POSE.volley, 6]], events: { 4: 'pass' }, next: 'stand' },
  shot: { priority: 4, ball: true, run: 'keep', steps: [[POSE.overhead1, 4], [POSE.overhead2, 2], [POSE.overheadOwnBall, 5]], events: { 7: 'shot' }, next: 'stand' },
  highShot: { priority: 4, ball: true, run: 'keep', steps: [[POSE.windUp, 1], [POSE.volley, 6]], events: { 2: 'shot' }, next: 'stand' },
  // At one that is not: low, or high up.
  swing: { priority: 4, run: 'keep', steps: [[POSE.pass, 4], [POSE.jumpKick, 5]], next: 'stand' },
  groundVolley: { priority: 4, run: 'keep', steps: [[POSE.windUp, 3], [POSE.volley, 6]], next: 'stand' },
  groundOverhead: { priority: 4, run: 'keep', steps: [[POSE.overhead1, 3], [POSE.overhead2, 1], [POSE.overhead, 7]], next: 'stand' },
  volleyShot: { priority: 4, run: 'keep', steps: [[POSE.windUp, 3], [POSE.volley, 6]], next: 'stand' },
  // A+B standing with the ball lifts it; A keeps it up from there: with the foot, the heel, the head.
  lift: { priority: 4, steps: [[POSE.lift, 5]], events: { 2: 'lift' }, next: 'stand' },
  keepUp: { priority: 8, steps: [[POSE.lift, 5]], next: 'stand' },
  keepUpBehind: { priority: 8, steps: [[POSE.volley, 5]], next: 'stand' },
  header: { priority: 8, steps: [[POSE.windUp, 2], [POSE.header1, 1], [POSE.header2, 3]], next: 'stand' },
  // A+B with a direction and the ball: a skid, then he flicks it up over his head.
  flick: { priority: 4, ball: true, run: 'keep', steps: [[POSE.skid, 1], [POSE.jumpKick, 2], [POSE.volley, 4]], events: { 4: 'flickUp', 5: 'flick' }, next: 'stand' },

  // Kicks in the air, at a ball that is not his.
  volley: { priority: 5, air: true, run: 'keep', steps: [[POSE.air, 1], [POSE.windUp, 7], [POSE.volley, 4]], next: 'fall' },
  volleyShotAir: { priority: 5, air: true, run: 'keep', steps: [[POSE.air, 1], [POSE.windUp, 7], [POSE.volley, 4]], next: 'fall' },
  overhead: { priority: 5, air: true, run: 'keep', steps: [[POSE.air, 2], [POSE.overhead1, 3], [POSE.overhead2, 1], [POSE.overhead, 7]], next: 'fall' },
  bicycle: {
    priority: 5, air: true, run: 'keep', next: 'fall',
    steps: [[POSE.air, 2], [POSE.windUp, 4], [POSE.flip1, 1], [POSE.flip2, 2], [POSE.flip3, 2], [POSE.flip4, 1], [POSE.air, 3]],
  },
  // At his own: tossed up first (but for the pass, low or high up), met on its way down.
  jumpKick: { priority: 5, air: true, ball: true, run: 'keep', steps: [[POSE.air, 3], [POSE.jumpKick, 8]], events: { 4: 'jumpKick' }, next: 'fall' },
  highJumpKick: { priority: 5, air: true, ball: true, run: 'keep', steps: [[POSE.air, 3], [POSE.windUp, 5], [POSE.volley, 7]], events: { 9: 'jumpKick' }, next: 'fall' },
  volleyOwnBall: { priority: 5, air: true, ball: true, run: 'keep', steps: [[POSE.air, 4], [POSE.windUp, 4], [POSE.volley, 3]], events: { 1: 'toss', 9: 'hit' }, next: 'fall' },
  overheadOwnBall: {
    priority: 5, air: true, ball: true, run: 'keep', next: 'fall',
    steps: [[POSE.air, 4], [POSE.overhead1, 3], [POSE.overhead2, 1], [POSE.overheadOwnBall, 7]], events: { 1: 'float', 9: 'hit' },
  },
  bicycleOwnBall: {
    priority: 5, air: true, ball: true, run: 'keep', next: 'fall',
    steps: [[POSE.air, 1], [POSE.windUp, 4], [POSE.flip1, 1], [POSE.flip2, 2], [POSE.flip3, 2], [POSE.flip4, 1], [POSE.air, 3]],
    events: { 1: 'toss', 9: 'hit' },
  },
};
for (const state of Object.values(STATES)) state.ticks ??= state.steps?.reduce((n, [, ticks]) => n + ticks, 0) ?? Infinity;

// Kicks in the air that go to the goal on the right, whichever way he faced.
const AT_GOAL = ['volleyShotAir', 'overhead', 'bicycle', 'volleyOwnBall', 'overheadOwnBall', 'bicycleOwnBall'];
const BICYCLES = ['bicycle', 'bicycleOwnBall'];

// A kick goes by how high the ball is above him as it starts, in whole pixels: from
// here up it is met high.
const HIGH = { pass: 16, shot: 16, jumpKick: 16, swing: 32, groundOverhead: 32, keepUp: 48 };
const HIGH_KICKS = { pass: 'highPass', shot: 'highShot', jumpKick: 'highJumpKick', swing: 'groundVolley', groundOverhead: 'volleyShot', keepUp: 'header' };
// He traps or juggles a ball lower than this with the foot, a higher one with the thigh.
const FOOT_Z = 16;

export const inAir = (p) => Boolean(STATES[p.state].air) || (p.state === 'flick' && p.z > 0);

// Every field the player has, from the start (nothing is added later): the state can be shown,
// saved as JSON and compared whole.
export function createPlayer(x) {
  return {
    x,
    z: 0,
    vx: 0,
    vz: 0,
    facing: 'right',
    tick: 0,
    state: 'stand', // STATES
    t: 0, // ticks he has been in it
    fresh: false, // it begins on the next tick
    wanted: null, // the state the pad asks for, as long as it waits
    air: false, // whether he was in the air, and
    running: false, // in a run, as the pad is read
    way: 1, // the way he pushed off (a dive, a push): -1, 0 (into the depth alone) or 1
    depth: 0, // and its part into the depth: -1 up, 1 down
    input: {
      held: { left: false, right: false, up: false, down: false, a: false, b: false },
      // The direction that counts; on a tick a button counts it stays the one before.
      dir: 0,
      depth: 0,
      // A or B alone waiting for the other one, how long; what counts as held, and as just pressed (bits).
      pending: 0,
      waited: 0,
      buttons: 0,
      pressed: 0,
      // The last press of a direction and the ticks since, for double taps (bits).
      tap: 0,
      tapAge: 0,
      double: 0,
    },
    // The ball, as the practice tells him (seeBall).
    ball: { his: false, lifted: false, drawn: false, x: 0, z: 0, dz: 0 },
    hasBall: false, // at his feet
    onBall: false, // under them
    crouched: false, // still landing on it
    low: false, // trapping or juggling it with the foot
    // What he looks like (js/game/animation.js).
    look: { state: 'stand', t: 1, facing: 'right', rising: false },
  };
}

// --- The pad ---

// As the original counts them: the directions, and the buttons (shifted down one).
const BIT = { right: 1, left: 2, down: 4, up: 8, b: 0x20, a: 0x40, both: 0x80 };
const SIDEWAYS = BIT.left | BIT.right;
const DEPTH = BIT.up | BIT.down;
const bits = (h) => (h.right ? BIT.right : 0) | (h.left ? BIT.left : 0) | (h.up ? BIT.up : 0) | (h.down ? BIT.down : 0);

// A or B counts alone only after a little while, in case it is A+B. The odd bit of a direction comes
// along with the button, as in the original.
function readButtons(i, held, directions) {
  const button = (held.a ? BIT.a : 0) | (held.b ? BIT.b : 0) | (directions >> 1);
  const count = (v) => {
    i.pressed = (v ^ i.buttons) & v;
    i.buttons = v;
  };
  if (!held.a && !held.b) {
    // Let go before that: it counts now.
    const { pending } = i;
    i.pending = 0;
    i.waited = 0;
    if (pending) count(pending);
    else i.buttons = i.pressed = 0;
  } else if (held.a && held.b) {
    count(button | BIT.both);
  } else if (!(button & i.pending)) {
    i.pending = button;
    i.waited = 0;
  } else {
    i.waited += 1;
    if (i.waited >= AB_WAIT) count(button & i.pending);
  }
}

function readTaps(i, edges) {
  i.double = 0;
  if (!edges) {
    i.tapAge += 1;
  } else if ((edges & i.tap) && i.tapAge < DOUBLE_TAP_TICKS) {
    i.double = edges & i.tap;
  } else {
    // Of two pressed at once only the one pressed before too is kept, if one was.
    i.tap = (edges & i.tap) || edges;
    i.tapAge = 0;
  }
}

// What a button asks for (null: nothing).
function askedByButton(p, held, edges) {
  const { pressed } = p.input;
  const { his, lifted } = p.ball;
  const sideways = held & SIDEWAYS;
  const depth = held & DEPTH;
  // In the air each button counts at once.
  const a = p.air ? edges.a : pressed & BIT.a;
  const b = p.air ? edges.b : pressed & BIT.b;
  if (!p.air && pressed & BIT.both) {
    if (depth) return 'jump';
    if (sideways) return his ? 'flick' : 'jump';
    return his && !p.running && !p.onBall ? 'lift' : 'jump';
  }
  if (p.air) {
    if (a) return his ? 'jumpKick' : 'volley';
    if (!b) return null;
    if (depth || sideways & BIT.right) return his ? 'volleyOwnBall' : 'volleyShotAir';
    if (sideways) return his ? 'bicycleOwnBall' : 'bicycle';
    return his ? 'overheadOwnBall' : 'overhead';
  }
  if (p.onBall) return null;
  if (a) return lifted ? 'keepUp' : his ? 'pass' : 'swing';
  if (!b) return null;
  if (his) return 'shot';
  if (p.state === 'land') return 'dive';
  return sideways && !depth ? 'dive' : 'groundOverhead';
}

function askedByDirection(p, held) {
  const { double } = p.input;
  if (p.air) return null;
  if (p.state === 'lie' && held) return held & SIDEWAYS ? 'push' : 'roll';
  if (p.running) {
    if (!double) return null;
    return p.ball.his && !p.onBall && double & DEPTH ? 'feint' : 'boost';
  }
  if (double) return 'run';
  return held ? 'walk' : 'stand';
}

function readPad(p, pad, before) {
  const i = p.input;
  const held = bits(pad);
  const edge = (key) => pad[key] && !before[key];
  const edges = bits(pad) & ~bits(before);
  readButtons(i, pad, held);
  readTaps(i, edges);
  p.wanted = askedByButton(p, held, { a: edge('a'), b: edge('b') });
  if (p.wanted) return;
  p.wanted = askedByDirection(p, held);
  // Opposite ones at once (a keyboard can, a pad cannot) count as Up.
  const opposite = (held & SIDEWAYS) === SIDEWAYS || (held & DEPTH) === DEPTH;
  i.dir = opposite ? 0 : held & BIT.right ? 1 : held & BIT.left ? -1 : 0;
  i.depth = opposite || held & BIT.up ? -1 : held & BIT.down ? 1 : 0;
}

// --- The states ---

// The state he goes over into, from the next tick on (or this one, when the pad asks for it).
function become(p, state) {
  p.state = state;
  p.fresh = true;
}

// Whether what the pad asks for breaks off what he is doing.
function lets(p, wanted) {
  const now = STATES[p.state];
  const next = STATES[wanted];
  if (next.ball && !p.ball.his) return false;
  if (p.air && !next.air) return false;
  return (now.priority === 0 || next.priority > now.priority) && wanted !== p.state;
}

const sign = (p) => (p.facing === 'left' ? -1 : 1);

function turn(p, dir) {
  if (dir !== 0) p.facing = dir < 0 ? 'left' : 'right';
}

// The way he goes: the direction held, else ahead.
function takeWay(p) {
  const { dir, depth } = p.input;
  p.way = dir || (depth ? 0 : sign(p));
  p.depth = depth;
}

const along = (p, speed) => (p.depth ? diagonal(speed * p.way) : speed * p.way);

function wallPush(x) {
  const px = Math.floor(x);
  return px < WALL_LEFT ? WALL_LEFT - px : px > WALL_RIGHT ? WALL_RIGHT - px : 0;
}

// On the right from its pixel on, on the left once past it.
function atWall(p) {
  const px = Math.floor(p.x);
  return px < WALL_LEFT || px >= WALL_RIGHT;
}

function move(p) {
  p.x += p.vx + wallPush(p.x);
}

function slow(p, by) {
  p.vx = p.vx > 0 ? Math.max(0, p.vx - by) : Math.min(0, p.vx + by);
}

// The kick that suits the ball as it is.
function kickFor(p, kick) {
  const { x, dz } = p.ball;
  if (dz >= HIGH[kick]) return HIGH_KICKS[kick];
  if (kick !== 'keepUp') return kick;
  return (Math.floor(x) <= Math.floor(p.x)) === (p.facing === 'right') ? 'keepUpBehind' : 'keepUp';
}

function enter(p) {
  if (HIGH[p.state] !== undefined) p.state = kickFor(p, p.state);
  p.fresh = false;
  p.t = 0;
  const { state } = p;
  if (!STATES[state].air) p.vz = 0;
  switch (state) {
    case 'land':
    case 'run':
      turn(p, p.input.dir);
      break;
    case 'trap':
    case 'juggle':
      p.low = p.ball.dz < FOOT_Z;
      break;
    case 'jump':
      p.vz = JUMP_VZ;
      break;
    case 'dive':
      takeWay(p);
      p.vz = DIVE_VZ;
      p.vx = along(p, DIVE_SPEED);
      break;
    case 'push':
    case 'roll':
      takeWay(p);
      if (state === 'roll') p.vx = 0;
      break;
    case 'shot':
    case 'highShot':
    case 'groundOverhead':
    case 'volleyShot':
      p.facing = 'right';
      break;
    case 'flick':
      if (p.onBall) p.z = Math.floor(p.ball.z) + RIDE_Z + (p.z - Math.floor(p.z));
      break;
    default:
      if (STATES[state].air && state !== 'fall') {
        // A kick in the air: he goes up again, half as fast to the side (not at all in a bicycle kick).
        p.vz = JUMP_VZ;
        p.vx = BICYCLES.includes(state) ? 0 : p.vx / 2;
        if (AT_GOAL.includes(state)) p.facing = 'right';
        else turn(p, p.input.dir);
      }
  }
  if (inAir(p) || state === 'flick') p.onBall = false;
}

function groundTick(p) {
  const { dir, depth } = p.input;
  switch (p.state) {
    case 'stand':
      turn(p, dir);
      slow(p, SLOW.stand);
      break;
    case 'walk':
      takeWay(p);
      p.vx = along(p, WALK_SPEED);
      turn(p, dir);
      break;
    case 'run':
      if (dir === -sign(p)) {
        // Turning in a run he skids; on this tick he holds still.
        become(p, 'skid');
        return false;
      }
      p.vx = (p.onBall ? RIDE_RUN_SPEED : RUN_SPEED) * sign(p);
      if (depth) p.vx = diagonal(p.vx);
      break;
    case 'boost':
      turn(p, dir);
      takeWay(p);
      p.vx = along(p, BOOST_SPEED);
      break;
    case 'feint':
      p.vx = diagonal(FEINT_SPEEDS[p.t - 1] * sign(p));
      break;
    case 'skid':
      slow(p, SLOW.other);
      if (p.vx === 0) {
        become(p, 'stand');
        return true;
      }
      break;
    case 'juggle':
      break;
    case 'lie':
      slow(p, SLOW.slide);
      break;
    case 'push':
      if (p.t <= BRACE_TICKS) slow(p, SLOW.slide);
      else p.vx = along(p, PUSH_SPEED);
      break;
    case 'roll':
      break;
    default:
      slow(p, SLOW.other);
  }
  move(p);
  return true;
}

function airTick(p) {
  const { dir, depth } = p.input;
  if (p.state === 'flick') slow(p, SLOW.other);
  else if (!BICYCLES.includes(p.state)) p.vx += dir * (depth ? AIR_CONTROL_DIAGONAL : AIR_CONTROL);
  if (p.vx >= AIR_SPEED_MAX) p.vx = AIR_SPEED_MAX;
  else if (p.vx < 1 - AIR_SPEED_MAX) p.vx = -AIR_SPEED_MAX;
  move(p);
  p.z += p.vz;
  p.vz -= GRAVITY;
  // Less than a pixel up counts as down.
  if (p.z < 1) {
    if (p.z < 0) p.vz = 0;
    p.z = 0;
    become(p, p.state === 'dive' ? 'lie' : 'land');
  }
}

// Advances one logic tick; returns what he does to his own ball on it ('lift', 'pass', ...), or null.
export function tickPlayer(p, pad) {
  const before = p.input.held;
  p.input.held = { left: pad.left, right: pad.right, up: pad.up, down: pad.down, a: pad.a, b: pad.b };
  p.tick += 1;
  if (p.wanted === null) readPad(p, pad, before);
  // A run at a wall ends, before anything else.
  if (p.state === 'run' && atWall(p)) become(p, 'stand');
  if (!p.fresh) {
    if (p.wanted && lets(p, p.wanted)) become(p, p.wanted);
    p.wanted = null;
  }
  if (p.fresh) enter(p);
  p.t += 1;
  const { state } = p;
  const event = STATES[state].events?.[p.t] ?? null;
  if (inAir(p) && !(state === 'flick' && p.t === 1)) {
    airTick(p);
  } else {
    if (p.onBall) p.z = Math.floor(p.ball.z) + (p.crouched ? MOUNT_Z : RIDE_Z) + (p.z - Math.floor(p.z));
    if (!groundTick(p)) {
      // (he looks as before)
      readAs(p);
      return null;
    }
  }
  if (!p.fresh && (p.t >= STATES[state].ticks || (state === 'trap' && !p.ball.drawn))) {
    const { next = 'stand' } = STATES[state];
    become(p, next === 'stand' && p.z > 0 && !p.onBall ? 'fall' : next);
  }
  if (p.onBall && p.crouched && !p.fresh && p.state !== 'land') p.crouched = false;
  p.look.state = state;
  p.look.t = p.t;
  p.look.rising = p.vz >= 0 && !p.fresh;
  // With the ball drawn to him he looks at it.
  p.look.facing = p.ball.drawn && (p.air || !p.running) ? (Math.floor(p.ball.x) < Math.floor(p.x) ? 'left' : 'right') : p.facing;
  readAs(p);
  return event;
}

// How the pad is read on the next tick.
function readAs(p) {
  const { run, air } = STATES[p.state];
  p.running = run === 'on' || (run === 'keep' && p.running);
  p.air = Boolean(air);
}

// --- What the world tells the player ---
// The practice (js/game/practice.js) decides what the ball does to him; these carry it out, so the
// player's state is changed in this file only.

// The ball before anyone moves: whether it is his (his: at his feet, drawn to him, juggled, tossed up,
// under his feet), lifted by him and not down yet, or still drawn to him; where it is.
export function seeBall(p, { his, lifted, drawn, x, z }) {
  Object.assign(p.ball, { his, lifted, drawn, x, z, dz: Math.floor(z) - Math.floor(p.z) });
}

// At his feet, or no longer.
export function holdBall(p, on) {
  p.hasBall = on;
}

// Standing he turns to the ball he takes or traps.
export function turnToBall(p, side) {
  if (p.state === 'stand') turn(p, side);
}

export function trapBall(p) {
  become(p, 'trap');
}

// Knocking it up on the run he goes on at the same speed.
export function juggleBall(p) {
  become(p, 'juggle');
}

export function mountBall(p) {
  p.onBall = true;
  p.crouched = true;
  p.vz = 0;
  become(p, 'land');
}

// The ball follows his steps in a run (a boost has none).
export const dribbles = (p) => p.state === 'run' || p.state === 'feint';
