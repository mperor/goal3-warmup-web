import { createBall, rollBall, tickBall } from './ball.js';
import {
  catchBall, createPlayer, faceBall, faceGoal, groundAction, isRunning, juggled, loseBall, runOn, seeBall, setTrapping, startGroundKick, startTrap,
  struckBall, takeBall, tickPlayer,
} from './player.js';
import { CAPTURE_DZ, REACH, relation } from './reach.js';

// Player-ball interaction on the ball-practice screen, measured from the recording.
const DRIBBLE_OFFSET = 12;
const LAND_DRIBBLE_OFFSET = 8;
const NO_CAPTURE_TICKS = 10;
const SHOT_SPEED = 8;
const SHOT_HANG_TICKS = 13;
const DRAW_SPEED = 0.5;
const DRAW_AHEAD = 10;
// The ball is on his head at the highest, in a jump.
const CARRY_TOP_Z = 24;
// Keeping the ball up with A: the knock up (the reach: reach.js).
const KEEP_UP_VZ = 8;
// Juggling it on the run: the knock up, the lead it keeps (the reach: reach.js).
const JUGGLE_VZ = 3;
// The ball falling, or as good as over the top of its flight.
const JUGGLE_MAX_VZ = 0.5;
const JUGGLE_LEAD = 0.1875;
const JUGGLE_AHEAD = [11, 12];
const JUGGLE_CARRY_DX = 16;
// The next knock up no sooner than this (recorded twice exactly so).
const JUGGLE_EVERY_TICKS = 15;
const TRAP_FOOT_Z = 16;
const FALL_CAPTURE_VZ = 2;
// Ground volleys: met at ~27 px or lower a chip, at ~31 px a much higher lob. Threshold guessed.
const VOLLEY_HIGH_Z = 29;
const CHIP_VX = 3;
const CHIP_VZ = 7;
const PASS_VZ = 8;
// A pass from up in the air goes this much less up for every so many px of the ball's height.
const LESS_VZ_EVERY_Z = 16;
// Tossed up for a kick in the air, the ball goes along with him and gets to this place from him in
// this many ticks (exact in the 14 tosses recorded and played on the original).
const TOSS_TICKS = 8;
const TOSS_TO = { overheadOwnBall: 12, volleyOwnBall: 8, bicycleOwnBall: -8 };
const FLOAT_VZ = 3.5;
// B without the ball: a ball still this high when the kick starts is volleyed, a lower one is
// met with an overhead kick. On the way up it must be higher (measured over the random and kick-*
// plans: volleyed at 29 falling, not at 24; at 40 rising, not at 37).
const VOLLEY_SHOT_MIN_Z = { falling: 28.5, rising: 38.5 };
// A volleys one coming in from the side from here up.
const VOLLEY_MIN_Z = 30;
// A at a ball this high above, going straight up or down, heads it (kick-high-a-*, random-*: at
// 45.5 falling, not 40.5; at 57.5 rising, not 50).
const HEADER_MIN_Z = { falling: 43, rising: 54 };
// Pushing himself along the ground he knocks the ball up a little and on the way he goes, slower
// diagonally; into the depth alone, only up (the lie-* and random plans).
const BODY_VX = 2.25;
const BODY_VZ = 1.5;
const DIAGONAL = Math.SQRT1_2;
// A shot from the ground lifts a low ball to this height.
const GROUND_SHOT_Z = 8;
// Kicked up from under the player's feet when he flicks it off a ride.
const RIDE_RELEASE_Z = 7;
// A player rising in a jump takes a ball lying under him, up to 15 px up (at 16.5 he does not;
// tools/simulate.py, the take-* plans).
const AIR_CAPTURE_DZ = 15;
const HIGH_VOLLEY_VX = 4.734375;
const HIGH_VOLLEY_VZ = 10.25;
const FLICK_BEHIND = 12;
const FLICK_Z = 10;
const FLICK_VX = 2.25;
const FLICK_VZ = 9;
const TOSS_VZ = 6.5;
const MOUNT_MAX_VX = 2;
// A with the ball and Up or Down held passes into the depth of the pitch (tools/simulate.py, the
// ball-*-a and lob-* plans). Up, alone or with Left, aims at a point at the far side (a team-mate
// off screen, it seems) when it lies about within 45° of that way: a lob at 6 px/tick, high enough
// to fly as many ticks as it takes to get there, off the foot a tick later. Otherwise the pass goes
// low at 45°, ahead and into the depth. The target and the way there are the original's (aim, read
// off its code in Mesen); up to which x he aims at it is measured.
const PASS_TARGET = { depth: 165, maxX: 174, minXLeft: 152 };
const AIMED_PASS_SPEED = 6;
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
    ballSteps: 1, // moves of the ball this tick (0 or 2 where the original holds it back a tick)
    // The ball and the player, one way at a time (see relate):
    //   free     on its own; from: 'ride' (flicked off a ride: frac, its fraction of a pixel there),
    //            'trap' (lifted out of a trap: the lift takes it where it is) or 'trapKick' (he
    //            started a kick while trapping it: it is still drawn to him; way: as when trapped)
    //   feet     at his feet (the player's hasBall)
    //   ridden   under his feet as he rides it (onBall); frac: its fraction of a pixel
    //   trapped  being trapped (trapping); way: the way he was going, where it is drawn to
    //   carried  going with him in a jump, on his body or head; dz: how high on him
    //   juggled  knocked up on the run and carried along in the air
    contact: { kind: 'free' },
    // What the world remembers of the ball whatever the relation:
    noCapture: 0, // ticks after a kick before the ball can be taken again
    lifted: false, // lifted by him: let drop before it can be trapped
    juggleWait: 0, // ticks before he can knock it up on the run again
  };
}

// Sets the ball's relation to the player (createPractice lists them). The player's own view of it
// (hasBall, onBall, trapping) is set alongside, through what player.js offers.
function relate(s, kind, data = {}) {
  s.contact = { kind, ...data };
}

const sign = (p) => (p.facing === 'left' ? -1 : 1);

// The sound effect of each kind of event; the others make none (the original's, logged over all the plans of
// tools/simulate.py). In this order when there are more on one tick: a later one is heard over an earlier one.
const SOUNDS = { land: 'land', bounce: 'bounce', settle: 'bounce', dribble: 'dribble', trick: 'trick', kick: 'kick', shot: 'shot', jump: 'jump' };
// These sound on the tick before what they do shows.
const SOUNDS_AHEAD = { touch: 'touch', mount: 'mount', swing: 'kick' };
const SOUND_ORDER = ['land', 'bounce', 'dribble', 'trick', 'touch', 'mount', 'kick', 'shot', 'jump'];
// Kicks without a kick's sound: keeping the ball up is a touch, one off a ball lying there sounds
// ahead, a push at it lying on the ground is silent.
const OTHER_KICKS = ['keepUp', 'keepUpBehind', 'header', 'juggle', 'swing', 'crawl'];
// Running with the ball he taps it on two ticks out of this many.
const DRIBBLE_TICKS = 8;
// A feint sounds as he stops.
const FEINT_STOP_TICK = 3;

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
function release(s) {
  loseBall(s.player);
  relate(s, 'free');
  s.noCapture = NO_CAPTURE_TICKS;
  s.ball.vy = 0;
  s.ball.shot = false;
  s.ball.wild = false;
}

// Whether the kick in the air under way reaches the ball (reach.js).
function kickReaches(p, b) {
  const rel = relation(p, b);
  const name = p.action?.name;
  if (name === 'overhead') return REACH.overhead.fits(rel, { t: p.action.hitTick });
  if (name === 'bicycle') return REACH.bicycle.fits(rel);
  if (name === 'volleyShotAir') return REACH.volleyShotAir.fits(rel);
  return REACH.hit.fits(rel);
}

// A without the ball reaches one in flight as the foot goes through, one lying there a tick later.
const swingReaches = (p, b) => REACH.swing.fits({ ...relation(p, b), z: b.z + b.vz });

function struck(s) {
  struckBall(s.player);
}

function shoot(s, dir, by) {
  const { player: p, ball: b } = s;
  note(s, 'shot', by);
  release(s);
  // The shot leaves the foot with a head start: +24 px on the hit tick, 8 of them from the move.
  b.x += (3 * SHOT_SPEED - SHOT_SPEED) * dir;
  b.vx = SHOT_SPEED * dir;
  // Read as the ball leaves the foot, as for the pass (tools/simulate.py: shot-late-down).
  if (p.input.upDown === 'down' && p.input.prevDir <= 0) Object.assign(b, { vx: SHOT_DOWN.vx * dir, vy: SHOT_DOWN.vy });
  b.vz = 0;
  b.hang = SHOT_HANG_TICKS + 1; // counted down on the shot tick already
  b.shot = true;
  b.wild = true;
}

function chip(s, by) {
  const { player: p, ball: b } = s;
  note(s, 'kick', by);
  release(s);
  b.vx = CHIP_VX * sign(p);
  b.vz = CHIP_VZ;
  b.hang = 0;
}

function groundShot(s, by) {
  shoot(s, sign(s.player), by);
  if (s.ball.z < GROUND_SHOT_Z) s.ball.z = GROUND_SHOT_Z + (s.ball.z - Math.floor(s.ball.z));
}

// A or B alone on the ground: pass or shoot with the ball, otherwise get ready to kick it.
function chooseKick(s, button) {
  const { player: p, ball: b } = s;
  let name;
  // The original judges the ball as it is after this tick.
  const z = b.z + b.vz;
  const going = b.vz > 0 ? 'rising' : 'falling';
  const rel = relation(p, b);
  const straight = b.vx === 0;
  if (button === 'b') faceGoal(p);
  // A ball he is trapping counts as his (it drops to his feet before the kick goes), unless it is
  // still up at his thigh: then it is volleyed.
  if (p.hasBall || p.ballNear || (s.contact.kind === 'trapped' && z < TRAP_FOOT_Z)) name = button === 'a' ? 'pass' : 'shot';
  else if (s.contact.kind === 'trapped') name = button === 'a' ? 'groundVolley' : 'volleyShot';
  else if (button === 'b') name = z >= VOLLEY_SHOT_MIN_Z[going] ? 'volleyShot' : 'groundOverhead';
  else if (straight && z >= HEADER_MIN_Z[going]) name = 'header';
  // Coming straight down it is waited for with the foot, however far.
  else if (straight && b.vz < 0 && !b.grounded) name = rel.ahead < 0 ? 'keepUpBehind' : 'keepUp';
  // A without the ball and nothing high to volley swings the pass kick at the air.
  // At a ball in the air above him (and not to be volleyed as it comes down) A goes through the
  // lift: keeping it up, it knocks the ball up again as it drops to his foot (tools/data, the
  // juggle recording); behind him with the heel. A high ball coming in from the side is volleyed.
  else if (REACH.keepUpChoice.fits(rel) && (z < VOLLEY_MIN_Z || b.vz > 0)) name = rel.ahead < 0 ? 'keepUpBehind' : 'keepUp';
  else name = z >= VOLLEY_MIN_Z ? 'groundVolley' : 'pass';
  startGroundKick(p, name);
  if (s.contact.kind === 'trapped') relate(s, 'free', { from: 'trapKick', way: s.contact.way });
}

// A kick from the ground meets the ball once it comes into the action's reach.
// The action may end on this very tick, so the kind and the action tick come with the event.
function strike(s, kind, t) {
  const { player: p, ball: b } = s;
  const dz = b.z - p.z;
  if (!REACH.strike.fits(relation(p, b), { kind, t })) return;
  struckBall(p);
  if (kind !== 'volley') {
    groundShot(s, kind);
  } else if (dz > VOLLEY_HIGH_Z) {
    note(s, 'kick', 'high volley');
    release(s);
    b.vx = HIGH_VOLLEY_VX * sign(p);
    b.vz = HIGH_VOLLEY_VZ;
    b.hang = 0;
    s.ballSteps = 0;
  } else {
    chip(s, 'volley');
  }
}

function toss(s, vz) {
  const { player: p, ball: b } = s;
  const high = s.contact.kind === 'carried' ? s.contact.high : 0;
  release(s);
  b.vx = p.vx + (TOSS_TO[p.action.name] - (Math.floor(b.x) - Math.floor(p.x))) / TOSS_TICKS;
  b.vz = vz - high / TOSS_TICKS;
}

// A pass, from the ground or a little lower in the air; late: off a ball lying there without being his.
function pass(s, { air = false, late = false } = {}) {
  const { player: p, ball: b } = s;
  const less = Math.floor(b.z / LESS_VZ_EVERY_Z);
  // What is held as the ball leaves the foot counts, not as the kick started (the original,
  // tools/simulate.py: the pass-turned and pass-late-down plans).
  const { prevDir: dir, upDown: v } = p.input;
  const way = dir || sign(p);
  note(s, 'kick', air ? 'jumpKick' : late ? 'swing' : v ? `pass ${v}` : 'pass');
  release(s);
  // The target is at x 0.
  const across = Math.max(0, Math.floor(b.x));
  const aimed = v === 'up' ? (dir === 0 ? across <= PASS_TARGET.maxX : dir < 0) : !v && way < 0 && across >= PASS_TARGET.minXLeft;
  if (aimed) {
    const { vx, vy, ticks } = aim(across, PASS_TARGET.depth, AIMED_PASS_SPEED);
    b.vx = -vx;
    b.vy = -vy;
    b.vz = (ticks * GRAVITY) / 2 - less;
    s.ballSteps = 0;
  } else if (v) {
    b.vx = DIAGONAL_PASS.v * way;
    b.vy = DIAGONAL_PASS.v * (v === 'up' ? -1 : 1);
    b.vz = DIAGONAL_PASS.vz - less;
  } else {
    b.vx = CHIP_VX * way;
    b.vz = PASS_VZ - less;
    // The original leaves the ball in place on the kick tick and moves it twice on the next.
    if (air) s.ballSteps = 0;
  }
  b.hang = 0;
}

// What the player asks of the ball this tick ({ type, ... } from tickPlayer).
function applyEvent(s, e) {
  const { player: p, ball: b } = s;
  const event = e.type;
  if (event === 'lift' && (p.hasBall || s.contact.from === 'trap')) {
    // Out of a trap he turns back the way he was going into it.
    if (s.contact.from === 'trap') faceBall(p, s.contact.way < 0 ? 'left' : 'right');
    release(s);
    s.lifted = true;
    b.vx = 0;
    b.vz = 8;
  } else if (event === 'jumpKick' && p.hasBall) {
    pass(s, { air: true });
  } else if (event === 'flickUp' && s.contact.from === 'ride') {
    const { frac } = s.contact;
    relate(s, 'free');
    s.noCapture = NO_CAPTURE_TICKS;
    Object.assign(b, {
      x: Math.floor(p.x) - FLICK_BEHIND * sign(p) + frac, z: Math.floor(p.z) + FLICK_Z, vx: 0, vz: 0, hang: 1,
    });
  } else if (event === 'flickUp' && p.hasBall) {
    release(s);
    const frac = (v) => v - Math.floor(v);
    Object.assign(b, { x: Math.floor(p.x) - FLICK_BEHIND * sign(p) + frac(b.x), z: FLICK_Z + frac(b.z), vx: 0, vz: 0, hang: 1 });
  } else if (event === 'flick' && !p.hasBall) {
    b.vx = FLICK_VX * sign(p);
    b.vz = FLICK_VZ;
  } else if (event === 'float' && (p.hasBall || s.contact.kind === 'carried')) {
    toss(s, FLOAT_VZ);
  } else if (event === 'toss' && (p.hasBall || s.contact.kind === 'carried')) {
    toss(s, TOSS_VZ);
  } else if ((event === 'pass' && (p.hasBall || (b.z >= 1 && swingReaches(p, b)) || s.contact.from === 'trapKick')) || (event === 'swing' && !p.hasBall && s.noCapture === 0 && swingReaches(p, b))) {
    pass(s, { late: event === 'swing' });
  } else if (!p.hasBall && b.vz < 0 && ((event === 'keepUp' && REACH.keepUp.fits(relation(p, b)))
    || (event === 'header' && REACH.header.fits(relation(p, b))))) {
    struck(s);
    note(s, 'kick', p.action?.name ?? 'keepUp');
    note(s, 'touch', p.action?.name ?? 'keepUp');
    s.lifted = true;
    b.vx = 0;
    b.vy = 0;
    b.vz = KEEP_UP_VZ;
    b.hang = 0;
  } else if (event === 'shot' && p.hasBall) {
    groundShot(s, 'shot');
  } else if (event === 'strike' && !p.hasBall) {
    strike(s, e.kind, e.t);
  } else if (event === 'dive' && !p.hasBall && REACH.dive.fits(relation(p, b), { backward: Math.sign(p.vx) === -sign(p), rising: p.vz >= 0 })) {
    groundShot(s, 'dive');
  } else if (event === 'chip' && !p.hasBall && REACH.hit.fits(relation(p, b))) {
    chip(s, p.action?.name ?? 'chip');
  } else if (event === 'hit' && !p.hasBall && kickReaches(p, b)) {
    struck(s);
    shoot(s, sign(p), p.action?.name ?? 'hit');
  } else if (event === 'hitBehind' && !p.hasBall && kickReaches(p, b)) {
    struck(s);
    shoot(s, -sign(p), p.action?.name ?? 'hitBehind');
  }
}

// Whatever way he has the ball without having it at his feet yet (trapping it, carrying it in the
// air), it goes along with him, drawn to a place this far ahead of him.
const drawn = (p, x, way = sign(p)) => DRAW_SPEED * Math.sign(DRAW_AHEAD * way - (Math.floor(x) - Math.floor(p.x)));

// A ball met in a jump goes on with him: level with him or lower it is at his feet the next tick,
// higher up he carries it so, on his body or his head, until he lands or kicks. Judged from where
// both were before they moved, its top from where it goes. Returns whether he has it this tick.
function carry(s, { playerZ, ballX, ballZ, ballVz, reachable }) {
  const { player: p, ball: b } = s;
  if (s.contact.kind === 'carried') {
    if (p.action || (p.mode !== 'air' && p.mode !== 'land')) {
      relate(s, 'free');
      return false;
    }
    b.vx = p.vx + drawn(p, b.x);
    b.x += b.vx;
    b.z = p.z + s.contact.dz;
    b.vz = p.vz;
    // Landing he goes on as if trapping it.
    if (p.mode === 'land') {
      b.vz = s.contact.vz;
      relate(s, 'trapped', { way: sign(p) });
      setTrapping(p, true);
    }
    s.contact.vz = b.vz - GRAVITY;
    s.contact.high = Math.floor(b.z) - Math.floor(p.z);
    return true;
  }
  if (!reachable || b.wild || s.noCapture > 0 || p.mode !== 'air' || p.action || ballZ + ballVz - p.z > CARRY_TOP_Z) return false;
  b.vx = p.vx + drawn(p, ballX);
  b.x = ballX + b.vx;
  b.vz = p.vz;
  b.vy = 0;
  b.hang = 0;
  b.shot = false;
  b.grounded = false;
  const dz = ballZ - playerZ;
  note(s, 'touch', 'carry');
  if (Math.floor(ballZ) - Math.floor(playerZ) < 1) {
    b.z = Math.floor(p.z) + (b.z - Math.floor(b.z));
    catchBall(p);
    relate(s, 'feet');
  } else {
    b.z = p.z + dz;
    relate(s, 'carried', { dz, vz: 0, high: Math.floor(b.z) - Math.floor(p.z) });
    faceBall(p, b.x < p.x ? 'left' : 'right');
  }
  return true;
}

// Running under a ball coming down, the player knocks it up again off the thigh (or low, the foot)
// and runs on with it in the air: while he runs it goes along at his speed and a little more
// (tools/simulate.py and the juggle recording). Returns whether it took the ball this tick.
function juggle(s, { playerX, playerVx, ballX, ballZ, ballVz, wasRunning }) {
  const { player: p, ball: b } = s;
  // (also on the tick he would start to skid: he runs on instead)
  const running = (p.mode === 'run' || p.look.skidPause) && !p.action;
  const way = Math.sign(p.vx);
  const ahead = (Math.floor(ballX) - Math.floor(playerX)) * way;
  // Along with him, drawn to a place some way ahead of him.
  const along = () => p.vx + JUGGLE_LEAD * way * (ahead < JUGGLE_AHEAD[0] ? 1 : ahead > JUGGLE_AHEAD[1] ? -1 : 0);
  if (s.juggleWait > 0) s.juggleWait -= 1;
  if (running && wasRunning && !s.juggleWait && !b.wild && s.contact.kind !== 'trapped' && ballVz <= JUGGLE_MAX_VZ && REACH.juggle.fits({ dx: ballX - playerX, ahead: (ballX - playerX) * Math.sign(playerVx), z: ballZ })) {
    note(s, 'kick', 'juggle');
    note(s, 'touch', 'juggle');
    relate(s, 'juggled');
    s.juggleWait = JUGGLE_EVERY_TICKS;
    runOn(p);
    // He keeps the speed he had for this tick and the next two (a boost ends there).
    juggled(p, { vx: playerVx, x: playerX + playerVx, low: ballZ < TRAP_FOOT_Z });
    b.vx = along();
    b.x = ballX + b.vx;
    b.z = ballZ + JUGGLE_VZ;
    b.vz = JUGGLE_VZ - GRAVITY;
    b.grounded = false;
    return true;
  }
  if (s.contact.kind !== 'juggled') return false;
  // Off the run it flies on by itself (still counted as carried until it lands or is trapped).
  if (b.grounded || Math.abs(b.x - p.x) > JUGGLE_CARRY_DX) {
    relate(s, 'free');
    return false;
  }
  // Slowed to a walk it stays with him until it can be knocked up, or trapped, again.
  if (!running && !(p.mode === 'walk' && !p.action && s.juggleWait > 0)) return false;
  moveBall(s);
  s.ballSteps = 1;
  const vx = along();
  b.x += vx - b.vx;
  b.vx = vx;
  return true;
}

// The ball's own moves of this tick.
function moveBall(s, steer) {
  for (let i = 0; i < s.ballSteps; i++) {
    const met = tickBall(s.ball, steer);
    if (met) note(s, met);
  }
}

// Advances one logic tick. s.events is what happened in it ({ type, by, dx, dz }: 'kick', 'shot',
// 'bounce', 'settle', 'touch', 'jump', 'land', 'mount', 'pickup', 'dribble', 'trick'), s.sounds the sound effects
// to play on it.
export function tickPractice(s, input) {
  happen(s, input);
  const played = s.events.filter((e) => !(e.type === 'kick' && OTHER_KICKS.includes(e.by))).map((e) => SOUNDS[e.type]);
  // What comes on the next tick if nothing changes on the pad.
  const next = structuredClone(s);
  happen(next, input);
  played.push(...next.events.map((e) => SOUNDS_AHEAD[e.by === 'swing' ? 'swing' : e.type]));
  // Taken as it comes down, the ball does not sound.
  const taken = s.events.some((e) => e.type === 'pickup');
  s.sounds = SOUND_ORDER.filter((name) => played.includes(name) && !(taken && name === 'bounce'));
}

function happen(s, input) {
  const p = s.player;
  const before = { mode: p.mode, landed: p.dive.landed, hasBall: p.hasBall };
  s.events = [];
  step(s, input);
  if (p.mode === 'air' && before.mode !== 'air' && p.vz > 0) note(s, 'jump');
  if (before.mode === 'air' && p.mode === 'land') note(s, p.onBall ? 'mount' : 'land', 'jump');
  else if (p.mode === 'dive' && p.dive.landed && !before.landed) note(s, 'land', 'dive');
  if (p.hasBall && !before.hasBall) note(s, 'pickup');
  if (p.hasBall && isRunning(p) && p.tick % DRIBBLE_TICKS < 2) note(s, 'dribble');
  if (p.action?.name === 'flick' && p.action.t === 1) note(s, 'trick', 'flick');
  if (p.action?.name === 'feint' && p.action.t === FEINT_STOP_TICK + 1) note(s, 'trick', 'feint');
}

// One tick, phase by phase, in the order the original works in. What the reach checks need from
// before anyone moves is noted first (the original judges them so).
function step(s, input) {
  const before = look(s);
  const requests = tickPlayer(s.player, input);
  if (offTheRide(s, requests, before)) return;
  kickBall(s, requests);
  if (withPlayer(s, before) || body(s, before)) return;
  byItself(s);
  takeOrTrap(s, before, input);
}

// What the world sees before anyone moves; the player is told what concerns him.
function look(s) {
  const { player: p, ball: b } = s;
  seeBall(p, {
    carrying: s.contact.kind === 'carried',
    near: p.mode !== 'air' && s.noCapture === 0 && b.grounded && b.z < 1 && b.vz >= -FALL_CAPTURE_VZ
      && REACH.take.fits({ dx: Math.floor(b.x) - Math.floor(p.x) }, { air: false }),
    // A ball on the ground is something to land on, also rolling (recorded at ~1.1 px/tick
    // towards the player; the speed limit is a guess).
    below: !p.hasBall && b.z < 1 && b.vz === 0 && Math.abs(b.vx) < MOUNT_MAX_VX ? b.x : null,
  });
  return {
    // A ball in flight near a player in the air goes on with him.
    reachable: p.mode === 'air' && !p.action && REACH.carry.fits({ ...relation(p, b), ahead: pixels(p.x, b.x) * sign(p) }),
    playerX: p.x, playerZ: p.z, playerVx: p.vx, wasRunning: p.mode === 'run', wasOnBall: p.onBall,
    touchdown: p.look.touchdown, lifted: s.lifted, wasJuggled: s.contact.kind === 'juggled',
    ballX: b.x, ballZ: b.z, ballVz: b.vz, ballGrounded: b.grounded,
  };
}

// Landed on the ball, or getting off it: by a flick (it is kicked up from under his feet) or a
// jump (it rolls on by itself, and nothing else happens to it this tick).
function offTheRide(s, requests, before) {
  const { player: p, ball: b } = s;
  if (p.onBall && !before.wasOnBall) relate(s, 'ridden', { frac: b.x - Math.floor(b.x) });
  if (requests[0]?.type !== 'offBall') return false;
  const { frac } = s.contact;
  s.noCapture = NO_CAPTURE_TICKS;
  if (p.action?.name === 'flick') {
    relate(s, 'free', { from: 'ride', frac });
    Object.assign(b, { z: RIDE_RELEASE_Z, vx: 0, vz: 0, hang: 1 });
    return false;
  }
  // Jumping off: the ball still rolls under the feet this tick, then goes on by itself.
  relate(s, 'free');
  rollBall(b, p.vx);
  Object.assign(b, { x: Math.floor(p.x) + frac, z: 0, vx: p.vx, vy: 0, vz: 0, hang: 0, grounded: true });
  return true;
}

// What the player asked of the ball: a kick chosen after the A+B window, and his action's events.
function kickBall(s, requests) {
  // A+B while trapping: the ball is his from now (at his feet below), or, lifting it, goes on by
  // itself this tick and is lifted from where it is on the next (not taken in between).
  if (requests.some((e) => e.type === 'takeTrapped')) {
    setTrapping(s.player, false);
    catchBall(s.player);
    relate(s, 'feet');
  }
  const liftTrapped = requests.some((e) => e.type === 'liftTrapped');
  if (liftTrapped) {
    setTrapping(s.player, false);
    relate(s, 'free', { from: 'trap', way: s.contact.way });
  }
  if (s.contact.from === 'trapKick' && (s.player.mode === 'air' || !s.player.action)) relate(s, 'free');
  // The ball he was trapping as he started a kick is still drawn to him.
  if (s.contact.from === 'trapKick') s.ball.vx = drawn(s.player, s.ball.x, s.contact.way);
  if (s.noCapture > 0) s.noCapture -= 1;
  if (liftTrapped) s.noCapture = 1;
  const kick = requests.find((e) => e.type === 'groundKick');
  if (kick) {
    // One that breaks off another: only if that did not meet the ball on this tick.
    requests.filter((e) => e !== kick).forEach((e) => applyEvent(s, e));
    if (s.player.action?.struck) groundAction(s.player, []);
    else chooseKick(s, kick.button);
    return;
  }
  // A in a jump with a ball he carries has it at his feet for the kick.
  if (s.contact.kind === 'carried' && s.player.action?.name === 'jumpKick') {
    catchBall(s.player);
    relate(s, 'feet');
  }
  requests.forEach((e) => applyEvent(s, e));
}

// How far ahead of him the ball at his feet is: closer while he lands, until the last tick of it;
// running it goes to and fro.
function dribbleOffset(p) {
  if (p.mode === 'land' && p.land.ticks > 1) return LAND_DRIBBLE_OFFSET;
  return DRIBBLE_OFFSET + (isRunning(p) ? (p.tick >> 1) & 3 : 0);
}

// The ball going with the player: ridden, at his feet, on his head, juggled on the run.
function withPlayer(s, before) {
  const { player: p, ball: b } = s;
  if (p.onBall) {
    // Rolling under the rider's feet; the ball keeps its own sub-pixel position.
    rollBall(b, p.vx);
    Object.assign(b, { x: Math.floor(p.x) + s.contact.frac, z: 0, vx: p.vx, vy: 0, vz: 0, hang: 0, grounded: true });
    return true;
  }
  if (p.hasBall) {
    // The ball keeps its own fractions of a pixel (lying, a fraction up from the ground).
    const x = Math.floor(p.x) + dribbleOffset(p) * sign(p) + (b.x - Math.floor(b.x));
    const z = Math.floor(p.z) + (b.z - Math.floor(b.z));
    rollBall(b, p.vx);
    Object.assign(b, { x, z, vx: p.vx, vy: 0, vz: 0, hang: 0, grounded: p.z === 0 });
    setTrapping(p, false);
    return true;
  }
  return carry(s, before) || juggle(s, before);
}

// Lying and pushing along he knocks the ball on, again and again (every other tick while it stays
// near). Judged before either moves. Returns whether he did.
function body(s, { playerX, ballX, ballZ, ballVz }) {
  const { player: p, ball: b } = s;
  const d = p.dive;
  if (p.mode !== 'dive' || !d.landed || !(d.crawlDir || d.crawlDepth) || Math.abs(b.vx) === SHOT_SPEED) return false;
  const way = d.crawlDir || sign(p);
  const rel = { ahead: (ballX - playerX) * way, z: ballZ + ballVz };
  if (ballVz > BODY_VZ - GRAVITY - 0.5 || !REACH.body.fits(rel, { rising: ballVz > 0, pushing: d.pushed && d.slide === 0 && d.crawlTicks === 0 })) return false;
  note(s, 'kick', 'crawl');
  relate(s, 'free');
  const k = d.crawlDepth ? DIAGONAL : 1;
  const depth = { up: -1, down: 1 }[d.crawlDepth] ?? 0;
  Object.assign(b, {
    vx: BODY_VX * k * d.crawlDir, vy: BODY_VX * (d.crawlDir ? k : 1) * depth, vz: BODY_VZ - GRAVITY, z: ballZ + BODY_VZ, hang: 0, shot: false, grounded: false,
  });
  b.x = ballX + b.vx;
  s.ballSteps = 1;
  return true;
}

// The ball on its own: flying, bouncing, rolling.
function byItself(s) {
  const b = s.ball;
  const steer = { up: -1, down: 1 }[s.player.input.upDown] ?? 0;
  moveBall(s, steer);
  // Flicked off a ride it stays there until the foot takes it up.
  if (s.contact.from === 'ride') b.z = RIDE_RELEASE_Z;
  // A lifted ball is let drop to the ground before it can be trapped.
  if (s.lifted && b.grounded) s.lifted = false;
  s.ballSteps = s.ballSteps === 0 ? 2 : 1;
}

// A held, or B waiting out the A+B window: he is about to kick, not to trap. Pressed on this very tick
// it comes too late for a ball bouncing up (tools/simulate.py: kick-high-a-36, kick-high-b-36).
function heldForKick(p, input, ballVz) {
  if (p.trapping) return false;
  const since = ballVz < 0 || p.input.abTick !== p.tick - 1;
  return since && (input.a || (p.press.button === 'b' && input.b));
}

// The ball coming to the player: caught in the air, taken at the feet or in a jump, or trapped.
function takeOrTrap(s, before, input) {
  const { player: p, ball: b } = s;
  const { ballX, playerX, playerVx, ballZ, ballVz, ballGrounded, wasRunning, wasJuggled, touchdown, lifted } = before;
  // A kick goes through with it rather than stopping the ball.
  const kicking = (p.action?.strike || p.action?.hits) && !p.action.struck;
  // A ball coming down fast to the ground bounces first; a trapped one is taken as it would.
  const fromTrap = p.trapping || s.contact.from === 'trapKick';
  const reached = (fromTrap ? ballGrounded && ballVz < 0
    : p.mode !== 'air' && Math.abs(b.z - p.z) <= CAPTURE_DZ && !(b.z < 1 && b.vz < -FALL_CAPTURE_VZ))
    || (p.mode === 'air' && p.vz > 0 && b.z < 1 && p.z - b.z <= AIR_CAPTURE_DZ);
  // On the ground the reach is judged from where both were before they moved, in whole pixels.
  const air = p.mode === 'air';
  const near = REACH.take.fits({ dx: air ? b.x - p.x : Math.floor(ballX) - Math.floor(playerX) }, { air });
  if (s.noCapture === 0 && !kicking && (near || fromTrap) && reached) {
    if (p.mode === 'air' && b.z < 1) {
      // Taken up from the ground: on this tick it goes with the player.
      note(s, 'touch', 'take');
      const vx = p.vx + drawn(p, ballX);
      Object.assign(b, { x: ballX + vx, z: Math.floor(p.z) + (b.z - Math.floor(b.z)), vx, vz: p.vz });
    }
    // Out of a trap he faces the way he was going into it.
    if (p.trapping) faceBall(p, s.contact.way < 0 ? 'left' : 'right');
    takeBall(p);
    relate(s, 'feet');
    if (p.mode !== 'air') {
      // Taken on the ground: at the feet at once, keeping its fractions of a pixel.
      const z = ballZ < 1 ? ballZ : b.z < 1 ? b.z : 0;
      Object.assign(b, { x: Math.floor(p.x) + dribbleOffset(p) * sign(p) + (b.x - Math.floor(b.x)), z, vx: p.vx, vy: 0, vz: 0 });
    }
    return;
  }

  const dx = b.x - p.x;
  const onFoot = (p.mode === 'walk' || (p.mode === 'run' && p.trapping) || (p.mode === 'land' && (touchdown || p.trapping) && !p.onBall)) && (!wasRunning || p.trapping) && p.z === 0 && !p.action && !heldForKick(p, input, ballVz);
  const wasTrapping = p.trapping;
  // A ball he lifted himself is let drop while he stands still.
  const standing = playerVx === 0;
  // Judged before either moved this tick (once trapping, as it is now).
  const tz = wasTrapping ? b.z : ballZ;
  const tdx = wasTrapping ? dx : ballX - playerX;
  const trapping = onFoot && !b.wild && !(lifted && standing && !wasTrapping)
    && REACH.trap.fits({ dx: wasTrapping ? tdx : pixels(playerX, ballX), z: wasJuggled || !ballGrounded ? Math.max(1, tz) : tz }, { trapping: wasTrapping }) && (wasTrapping || ballVz < 0 || tz < TRAP_FOOT_Z);
  setTrapping(p, trapping);
  if (!trapping && s.contact.kind === 'trapped') relate(s, 'free');
  if (trapping && !wasTrapping) {
    // Low it is stopped with the foot, higher with the thigh. Taken before either moves this tick:
    // the player turns to the ball and brakes, the ball stops falling and rises a little, then is
    // drawn along with him (tools/simulate.py: the airhit-* and ball-left--ab plans).
    note(s, 'touch', 'trap');
    startTrap(p, { low: tz < TRAP_FOOT_Z, facing: tdx < 0 ? 'left' : 'right', x: playerX, vx: playerVx });
    // Ahead of him is the way he was going, though he turns to face the ball.
    relate(s, 'trapped', { way: Math.sign(playerVx) || sign(p) });
    b.vx = p.vx + drawn(p, ballX, s.contact.way);
    b.x = ballX + b.vx;
    b.z = ballZ + DRAW_SPEED;
    b.vz = 0;
  } else if (trapping) {
    // The new speed already moves it this tick; he keeps facing the ball.
    const vx = p.vx + drawn(p, b.x - b.vx, s.contact.way);
    b.x += vx - b.vx;
    b.vx = vx;
    if (p.mode === 'walk' && Math.abs(b.x - p.x) > 1) faceBall(p, b.x < p.x ? 'left' : 'right');
  }
}
