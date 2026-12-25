import { createBall, driftBall, rollBall, tickBall } from './ball.js';
import {
  RIDE_Z, STATES, createPlayer, dribbles, holdBall, inAir, juggleBall, mountBall, seeBall, tickPlayer, trapBall, turnToBall,
} from './player.js';
import { boxOf, inBox } from './reach.js';

// Player-ball interaction on the ball-practice screen, measured from the recording.
const DRIBBLE_OFFSET = 12;
const LAND_DRIBBLE_OFFSET = 8;
const SHOT_SPEED = 8;
const SHOT_LEAP = 16;
const SHOT_HANG_TICKS = 13;
const DRAW_SPEED = 0.5;
const DRAW_AHEAD = 10;
// Keeping the ball up with A: the knock up.
const KEEP_UP_VZ = 8;
// Juggling it on the run: the knock up, the lead it keeps, how long it goes along with him.
const JUGGLE_VZ = 3;
const JUGGLE_LEAD = 0.1875;
const JUGGLE_AHEAD = 8;
const JUGGLE_TICKS = 14;
const PASS_VX = 3;
const PASS_VZ = 8;
// A pass from up in the air goes this much less up for every so many px of the ball's height.
const LESS_VZ_EVERY_Z = 16;
// Tossed up for a kick in the air, the ball goes along with him and gets to this place from him in
// this many ticks (exact in the 14 tosses recorded and played on the original).
const TOSS_TICKS = 8;
const TOSS_TO = { overheadOwnBall: 12, volleyOwnBall: 8, bicycleOwnBall: -8 };
const FLOAT_VZ = 3.5;
// Pushing himself along the ground he knocks the ball up a little and on the way he goes, slower
// diagonally; into the depth alone, only up (the lie-* and random plans).
const BODY_VX = 2.25;
const BODY_VZ = 1.5;
const BODY_DIAGONAL = 405 / 256;
// A shot from the ground lifts a low ball to this height.
const GROUND_SHOT_Z = 8;
// Kicked up from under the player's feet when he flicks it off a ride.
const RIDE_RELEASE_Z = 7;
const FLICK_BEHIND = 12;
const FLICK_Z = 10;
const FLICK_VX = 2.25;
const FLICK_VZ = 9;
// From this tick of it on the ball is off his feet.
const FLICK_TICK = 4;
const TOSS_VZ = 6.5;
// A with the ball and Up or Down held passes into the depth of the pitch (tools/simulate.py, the
// ball-*-a and lob-* plans). Up, alone or with Left, aims at a point at the far side (a team-mate
// off screen, it seems) when it lies about within 45° of that way: a lob at 6 px/tick (5 from close to it), high enough
// to fly as many ticks as it takes to get there. Otherwise the pass goes
// low at 45°, ahead and into the depth. The target and the way there are the original's (aim, read
// off its code in Mesen); up to which x he aims at it is measured.
const PASS_TARGET = { depth: 165, maxX: 174, minXLeft: 152 };
const AIMED_PASS_SPEED = { near: 5, far: 6, farFromX: 32 };
const GRAVITY = 0.5;
const DIAGONAL_PASS = { v: 0x2cc / 256, vz: 5.75 };
// B with the ball and Down, but not Right: the shot starts into the depth already, a little slower
// ahead (the ball-*-d-b plans). From there on it is steered like any shot (ball.js).
const SHOT_DOWN = { vx: 0x7f8 / 256, vy: 0x78 / 256 };

// The original's directions: by the shorter way over the longer one, in 32 steps, an angle (64 to a
// right angle), and by that the parts of the speed along either, in 1/256.
const ANGLES = [0, 1, 2, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 28, 29, 30, 31, 31, 32];
const SHORT = [0, 7, 15, 20, 25, 33, 38, 48, 51, 56, 64, 69, 76, 81, 87, 94, 99, 107, 110, 115, 122, 128, 133, 138, 140, 148, 153, 158, 163, 166, 174, 176, 179];
const LONG = [255, 255, 255, 254, 254, 253, 253, 251, 250, 249, 248, 246, 245, 243, 240, 238, 235, 232, 230, 227, 225, 222, 220, 215, 212, 207, 204, 202, 197, 194, 189, 184, 179];

// The speeds across and into the depth to a point so many whole px away, and the ticks it takes.
function aim(across, depth, speed) {
  const [short, long] = across < depth ? [across, depth] : [depth, across];
  const angle = ANGLES[Math.min(255, Math.floor((short * 256) / long) + 3) >> 3];
  const [vShort, vLong] = [SHORT[angle] * speed, LONG[angle] * speed];
  const [vx, vy] = across < depth ? [vShort, vLong] : [vLong, vShort];
  const ticks = Math.floor(((vx > vy ? across : depth) * 256) / Math.max(vx, vy));
  return { vx: vx / 256, vy: vy / 256, ticks };
}

// Every field from the start, as for the player.
export function createPractice(playerX, ballX) {
  return {
    player: createPlayer(playerX),
    ball: createBall(ballX),
    events: [], // what happened in the last tick, each with what did it (see note)
    sounds: [], // the sound effects of the last tick, from its events
    // The ball and the player, one way at a time (see relate):
    //   free     on its own
    //   feet     at his feet
    //   ridden   under his feet as he rides it
    //   drawn    trapped, or met in a jump: it goes with him, drawn to a place ahead of him, until it
    //            is down at his feet; start: from this tick on
    //   juggled  knocked up on the run and going along with him; ticks: how long already
    //   off      still under them as he jumps off it; ticks: for how many more
    //   flicked  on its way from under his feet or off them, before the flick itself
    contact: { kind: 'free' },
    // They met at the end of the last tick by his kick, or his body as he lay there (see meet): what
    // comes of it on this one ({ kind, by }), or null.
    touch: null,
  };
}

// Sets the ball's relation to the player (createPractice lists them).
function relate(s, kind, data = {}) {
  s.contact = { kind, ...data };
  holdBall(s.player, kind === 'feet');
}

const sign = (p) => (p.facing === 'left' ? -1 : 1);

// The sound effect of each kind of event; the others make none (the original's, logged over all the plans of
// tools/simulate.py). In this order when there are more on one tick: a later one is heard over an earlier one.
const SOUNDS = { land: 'land', bounce: 'bounce', settle: 'bounce', dribble: 'dribble', trick: 'trick', touch: 'touch', mount: 'mount', kick: 'kick', shot: 'shot', jump: 'jump' };
const SOUND_ORDER = ['land', 'bounce', 'dribble', 'trick', 'touch', 'mount', 'kick', 'shot', 'jump'];
// Kicks without a kick's sound: keeping the ball up is a touch, a push at it lying on the ground is silent.
const OTHER_KICKS = ['keepUp', 'keepUpBehind', 'header', 'juggle', 'push'];
// Running with the ball he taps it on two ticks out of this many.
const DRIBBLE_TICKS = 8;
// A feint sounds as he stops.
const FEINT_STOP_TICK = 4;

// How far apart in whole pixels.
const pixels = (from, to) => Math.floor(to) - Math.floor(from);

const round = (v) => Math.round(v * 100) / 100;

// Writes down what happened in the record of the tick: what did it (`by`: the action, the kind of
// kick) and where the ball was from the player then.
function note(s, type, by = null) {
  const { player: p, ball: b } = s;
  s.events.push({ type, by, dx: round(b.x - p.x), dz: round(b.z - p.z) });
}

// Every kick sets the ball's speed into the depth afresh (none unless it says so).
function release(s, state) {
  relate(s, 'free');
  Object.assign(s.ball, { vy: 0, shot: false, power: false, state });
}

function shoot(s, dir, by) {
  const { player: p, ball: b } = s;
  note(s, 'shot', by);
  release(s, 'shot');
  // It leaves the foot with a head start, on top of the move of that tick.
  b.leap = SHOT_LEAP * dir;
  b.vx = SHOT_SPEED * dir;
  // Read as the ball leaves the foot, as for the pass (tools/simulate.py: shot-late-down).
  if (p.input.depth > 0 && p.input.dir <= 0) Object.assign(b, { vx: SHOT_DOWN.vx * dir, vy: SHOT_DOWN.vy });
  b.vz = 0;
  b.hang = SHOT_HANG_TICKS + 1; // counted down on the shot tick already
  b.shot = true;
  b.power = true;
}

function groundShot(s, by) {
  shoot(s, sign(s.player), by);
  if (s.ball.z < GROUND_SHOT_Z) s.ball.z = GROUND_SHOT_Z + (s.ball.z - Math.floor(s.ball.z));
}

// Tossed up for a kick in the air.
function toss(s, vz) {
  const { player: p, ball: b } = s;
  release(s, 'toss');
  b.vx = p.vx + (TOSS_TO[p.state] - pixels(p.x, b.x)) / TOSS_TICKS;
  b.vz = vz - p.ball.dz / TOSS_TICKS;
  b.hang = 0;
}

// A pass: off his foot, or as his kick meets the ball; the higher up, the less it goes up.
function pass(s, by) {
  const { player: p, ball: b } = s;
  const less = Math.floor(b.z / LESS_VZ_EVERY_Z);
  // What is held as the ball leaves the foot counts, not as the kick started (the original,
  // tools/simulate.py: the pass-turned and pass-late-down plans).
  const { dir, depth: v } = p.input;
  const way = dir || sign(p);
  if (by) note(s, 'kick', by);
  release(s, 'pass');
  // The target is at x 0.
  const across = Math.max(0, Math.floor(b.x));
  const aimed = v < 0 ? (dir === 0 ? across <= PASS_TARGET.maxX : dir < 0) : !v && way < 0 && across >= PASS_TARGET.minXLeft;
  if (aimed) {
    const { vx, vy, ticks } = aim(across, PASS_TARGET.depth, across < AIMED_PASS_SPEED.farFromX ? AIMED_PASS_SPEED.near : AIMED_PASS_SPEED.far);
    b.vx = -vx;
    b.vy = -vy;
    b.vz = (ticks * GRAVITY) / 2 - less;
  } else if (v) {
    b.vx = DIAGONAL_PASS.v * way;
    b.vy = DIAGONAL_PASS.v * v;
    b.vz = DIAGONAL_PASS.vz - less;
  } else {
    b.vx = PASS_VX * way;
    b.vz = PASS_VZ - less;
  }
  b.hang = 0;
}

// What he does to his own ball on this tick (STATES in player.js).
function act(s, event) {
  const { player: p, ball: b } = s;
  const frac = (v) => v - Math.floor(v);
  if (event === 'lift') {
    release(s, 'lift');
    Object.assign(b, { vx: 0, vz: KEEP_UP_VZ, hang: 0 });
  } else if (event === 'pass' || event === 'jumpKick') {
    pass(s, event);
  } else if (event === 'shot') {
    groundShot(s, 'shot');
  } else if (event === 'flickUp') {
    Object.assign(b, { x: Math.floor(p.x) - FLICK_BEHIND * sign(p) + frac(b.x), z: Math.floor(p.z) + FLICK_Z + frac(b.z), vx: 0, vz: 0, hang: 1 });
  } else if (event === 'flick') {
    release(s, 'push');
    Object.assign(b, { vx: FLICK_VX * sign(p), vz: FLICK_VZ, hang: 0 });
  } else if (event === 'float') {
    toss(s, FLOAT_VZ);
  } else if (event === 'toss') {
    toss(s, TOSS_VZ);
  } else if (b.state === 'toss') {
    shoot(s, sign(p), p.state);
  }
}

// Whether they meet at the end of this tick, by the original's rules. His kick, or his body as he lies
// there, moves the ball on the next one (s.touch); otherwise he takes it, one way or another.
const SHOTS = ['volleyShot', 'groundOverhead', 'overhead', 'volleyShotAir', 'bicycle', 'dive'];
const KICKS = ['groundVolley', 'swing', 'volley'];
const UP = ['keepUp', 'keepUpBehind', 'header'];
const LYING = ['lie', 'push', 'roll'];

function meet(s) {
  const { player: p, ball: b } = s;
  if (b.state === 'held' || b.state === 'toss' || b.state === 'pass' || b.state === 'push') return null;
  const box = boxOf(p);
  if (!box || !inBox(p, b, box)) return null;
  const by = p.state;
  // (Heard even when the ball goes on past his leg with the power of a shot.)
  if (KICKS.includes(by)) note(s, 'kick', by);
  // Shot, the ball cannot be shot again while it hangs, nor met in any other way while it has power.
  if (SHOTS.includes(by)) {
    if (!b.power || b.hang === 0) s.touch = { kind: 'shot', by };
  } else if (b.power) {
    return null; // (off him)
  } else if (LYING.includes(by)) {
    s.touch = { kind: 'push', by };
  } else if (KICKS.includes(by)) {
    s.touch = { kind: 'kick', by };
  } else if (UP.includes(by)) {
    note(s, 'kick', by);
    note(s, 'touch', by);
    s.touch = { kind: 'up', by };
  } else {
    take(s);
  }
  return s.touch;
}

// He takes the ball, as he stands, goes or jumps.
function take(s) {
  const { player: p, ball: b } = s;
  const his = (kind, data) => {
    relate(s, kind, data);
    Object.assign(b, { vy: 0, hang: 0, shot: false, grounded: false, state: 'held' });
  };
  if (inAir(p)) {
    // Coming down onto one on the ground he lands on it.
    if (p.vz < 0 && (b.state === 'roll' || b.state === 'bounce')) {
      note(s, 'mount', 'jump');
      his('ridden');
      mountBall(p);
    } else {
      note(s, 'touch', 'jump');
      his('drawn', { start: true });
    }
    return;
  }
  // One he knocked up goes along with him; one he lifted drops to the ground first, unless he walks or runs.
  const { state } = p;
  const running = state === 'run' || state === 'boost';
  if (b.state === 'juggled' || (b.state === 'lift' && !running && state !== 'walk')) return;
  turnToBall(p, pixels(p.x, b.x) < 0 ? -1 : 1);
  if (Math.floor(b.z) - (running ? 0 : b.under) === 0) {
    his('feet');
    return;
  }
  if (running) {
    note(s, 'kick', 'juggle');
    note(s, 'touch', 'juggle');
    his('juggled', { ticks: 0 });
    juggleBall(p);
    return;
  }
  note(s, 'touch', 'trap');
  trapBall(p);
  his('drawn', { start: true });
}

// His kick, or his body as he lies there, met the ball at the end of the last tick.
function struck(s, { kind, by }) {
  const { player: p, ball: b } = s;
  if (kind === 'shot' && STATES[by].air && by !== 'dive') shoot(s, by === 'bicycle' ? 1 : sign(p), by);
  else if (kind === 'shot') groundShot(s, by);
  else if (kind === 'kick') pass(s);
  else if (kind === 'push') {
    note(s, 'kick', 'push');
    release(s, 'push');
    const v = p.depth && p.way ? BODY_DIAGONAL : BODY_VX;
    Object.assign(b, { vx: v * p.way, vy: v * p.depth, vz: BODY_VZ, hang: 0, grounded: false });
  } else {
    release(s, 'lift');
    Object.assign(b, { vx: 0, vz: KEEP_UP_VZ, hang: 0 });
  }
}

// --- The ball going with the player ---

// Whatever way he has the ball without having it at his feet yet, it goes along with him, drawn to a
// place so far ahead of him.
const drawn = (p, b, ahead, speed) => p.vx + speed * Math.sign(ahead * sign(p) - pixels(p.x, b.x));

// Trapped, or met in a jump: it goes with him, and drops at his feet, however far that is.
function draw(s) {
  const { player: p, ball: b, contact } = s;
  if (contact.start) b.vz = p.vz + GRAVITY;
  contact.start = false;
  b.vx = drawn(p, b, DRAW_AHEAD, DRAW_SPEED);
  b.x += b.vx;
  b.z += b.vz;
  b.vz -= GRAVITY;
  if (Math.floor(b.z) < Math.floor(p.z)) {
    b.z = Math.floor(p.z) + (b.z - Math.floor(b.z));
    relate(s, 'feet');
  }
}

// Running under it he knocks it up again off the thigh (or low, the foot) and runs on with it in the
// air: it goes along at his speed and a little more, whatever he does meanwhile.
function juggle(s) {
  const { player: p, ball: b, contact } = s;
  if (contact.ticks === 0) Object.assign(b, { vz: JUGGLE_VZ, state: 'juggled' });
  contact.ticks += 1;
  b.vx = drawn(p, b, JUGGLE_AHEAD, JUGGLE_LEAD);
  driftBall(b);
  if (contact.ticks === JUGGLE_TICKS) relate(s, 'free');
}

// How far ahead of him the ball at his feet is: closer while he lands; running it goes to and fro.
function dribbleOffset(p) {
  if (p.state === 'land') return LAND_DRIBBLE_OFFSET;
  return DRIBBLE_OFFSET + (dribbles(p) ? (p.tick >> 1) & 3 : 0);
}

// At his feet, or under them; the ball keeps its own fractions of a pixel.
function hold(s) {
  const { player: p, ball: b } = s;
  const under = s.contact.kind === 'ridden' || s.contact.kind === 'off';
  const x = Math.floor(p.x) + (under ? 0 : dribbleOffset(p) * sign(p)) + (b.x - Math.floor(b.x));
  const z = under ? 0 : Math.floor(p.z) + (b.z - Math.floor(b.z));
  rollBall(b, p.vx);
  Object.assign(b, { x, z, vx: p.vx, vy: 0, vz: 0, hang: 0, grounded: under || p.z === 0 });
}

// Advances one logic tick. s.events is what happened in it ({ type, by, dx, dz }: 'kick', 'shot',
// 'bounce', 'settle', 'touch', 'jump', 'land', 'mount', 'pickup', 'dribble', 'trick'), s.sounds the sound effects
// to play on it.
export function tickPractice(s, input) {
  const p = s.player;
  const had = p.hasBall;
  s.events = [];
  step(s, input);
  const { state, t } = p.look;
  if (t === 1 && state === 'jump') note(s, 'jump');
  if (p.fresh && STATES[state].air && (p.state === 'land' || p.state === 'lie') && !p.onBall) note(s, 'land', state === 'dive' ? 'dive' : 'jump');
  if (p.hasBall && !had) note(s, 'pickup');
  if (p.hasBall && had && dribbles(p) && p.tick % DRIBBLE_TICKS < 2) note(s, 'dribble');
  if (state === 'flick' && t === 1) note(s, 'trick', 'flick');
  if (state === 'feint' && t === FEINT_STOP_TICK) note(s, 'trick', 'feint');
  const played = s.events.filter((e) => !(e.type === 'kick' && OTHER_KICKS.includes(e.by))).map((e) => SOUNDS[e.type]);
  s.sounds = SOUND_ORDER.filter((name) => played.includes(name));
}

// As he starts one of these with a ball still drawn to him, it is at his feet at once.
const TAKEN_DOWN = ['jumpKick', 'flick'];

// One tick, in the order the original works in: the player, the ball, whether they meet.
function step(s, input) {
  const { player: p, ball: b, touch } = s;
  const { kind } = s.contact;
  s.touch = null;
  seeBall(p, { his: kind !== 'free' || b.state === 'toss', lifted: b.state === 'lift', drawn: kind === 'drawn', x: b.x, z: b.z });
  const landing = p.look.state === 'land';
  const event = tickPlayer(p, input);
  const { state, t } = p.look;
  if (kind === 'ridden' && state === 'flick') {
    // Kicked up from under his feet.
    hold(s);
    relate(s, 'flicked');
  } else if (t === 1 && TAKEN_DOWN.includes(state)) relate(s, 'feet');
  // One still high up goes up with him.
  else if (t === 1 && state === 'highJumpKick') s.contact.start = true;
  // Jumping off he leaves it a tick later, or two when he had only just landed on it.
  else if (kind === 'ridden' && !p.onBall) relate(s, 'off', { ticks: landing ? 2 : 1 });
  if (touch) struck(s, touch);
  if (event) act(s, event);
  followOrFly(s);
  if (b.state === 'pass' && b.vz < 0) b.state = 'fly';
  const met = meet(s);
  nextState(b, s.contact.kind, met);
}

// What the ball goes over into for the next tick, also as he met it.
const STATE_AFTER = { shot: 'shot', kick: 'pass', up: 'lift', push: 'push' };

function nextState(b, relation, met) {
  if (met) {
    b.state = STATE_AFTER[met.kind];
    return;
  }
  // A lifted one that has come down is one like any other.
  if (b.state === 'lift' && b.grounded) b.state = 'fly';
  // A shot that has hung out its time without meeting a wall.
  if (b.power && b.shot && b.hang === 0) b.power = false;
  if (b.state === 'bounce' || b.state === 'push'
    || (b.state === 'shot' && !b.power) || (b.state === 'juggled' && relation === 'free')) b.state = 'fly';
}

function followOrFly(s) {
  const { player: p, ball: b } = s;
  switch (s.contact.kind) {
    case 'off':
      s.contact.ticks -= 1;
      if (s.contact.ticks >= 0) {
        hold(s);
      } else {
        relate(s, 'free');
        b.state = 'roll';
        moveBall(s);
      }
      break;
    case 'feet':
    case 'ridden':
      if (p.look.state === 'flick' && p.look.t >= FLICK_TICK) relate(s, 'flicked');
      else hold(s);
      break;
    case 'drawn':
      draw(s);
      break;
    case 'juggled':
      juggle(s);
      break;
    case 'flicked':
      if (p.look.t < FLICK_TICK) b.z = Math.floor(p.z) - RIDE_Z + RIDE_RELEASE_Z;
      break;
    default:
      if (b.state === 'toss' && TOSS_TO[p.look.state]) driftBall(b);
      else moveBall(s, p.input.depth);
  }
}

// The ball's own move of this tick; steer: into the depth, for a shot in flight.
function moveBall(s, steer) {
  const met = tickBall(s.ball, steer);
  if (met) note(s, met);
}
