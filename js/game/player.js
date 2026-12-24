import { POSE } from './animation.js';
import { REACH } from './reach.js';

// Speeds are px per logic tick (3 frames), measured from a RAM dump of the original.
const WALK_SPEED = 2.3125;
const WALK_DECEL = 0.75;
const RUN_SPEED = 3.5;
const BOOST_SPEED = 5;
// Jumping out of a boost to the left while holding left (this tick or the last) goes faster.
// Recorded twice to the left; to the right the same jump keeps the boost speed (three times).
const BOOST_JUMP_LEFT_SPEED = -6;
// The original's boost rule depends on state not visible in the recording; approximated.
const BOOST_TICKS = 7;
const BOOST_MIN_RUN_TICKS = 2;
const RUN_DECEL = 1;
const DOUBLE_TAP_TICKS = 6;
// Soft side walls: a player past these whole pixels is pushed back 1 px per pixel over, each tick.
const WALL_LEFT = 32;
const WALL_RIGHT = 224;

// Up or Down on this screen (no depth to move in): the player treads on the spot, and they count
// as the facing direction for starting a run or a boost. Held while walking or running they slow it down.
// On the original's 8.8 speeds, shifted: a speed to the left loses a little less (-1.641, not -1.633).
function diagonal(v) {
  const raw = Math.round(v * 256);
  return ((raw >> 1) + (raw >> 3) + (raw >> 4) + (raw >> 6) + (raw >> 8)) / 256;
}

const JUMP_SPEED = 4;
// Kicks in the air go towards the goal, on the right.
const GOAL_DIR = 1;
const GRAVITY = 0.5;
const AIR_CONTROL = 3 / 64;
// Steering with a diagonal (a direction with Up or Down) is weaker.
const AIR_CONTROL_DIAGONAL = 1 / 32;
const LAND_TICKS = 5;
const LAND_DECEL = 1;
// A or B alone on the ground waits this long for the other button (A+B) before it acts.
const AB_WINDOW_TICKS = 2;
// B with the facing direction, without the ball: a dive, a slide on landing, then getting up.
const DIVE_SPEED = 4;
const DIVE_VZ = 3;
const SLIDE_DECEL = 0.625;
// Lying after it he slides this long, then gets up; pushing along on the ground meanwhile (the
// lie-* plans): bracing, the push, and the slide again.
const SLIDE_TICKS = 7;
const CRAWL_BRACE_TICKS = 4;
const CRAWL_PUSH_TICKS = 3;
const CRAWL_SPEED = 4;
// Riding the ball: dropping onto a ball lying still lands on it (crouched at MOUNT_Z), then the
// player stands on top at RIDE_Z and the ball rolls under him; runs are a little slower there.
// Measured with tools/simulate.py (the mount-* plans): 14.8 px away landed on it, 15.6 px missed.
const MOUNT_Z = 9;
const RIDE_Z = 13;
const RIDE_RUN_SPEED = 3.25;

// Scripted actions: [pose, ticks] steps, and events emitted at a tick index (0 = the first tick).
// An action is drawn from the end of its first tick, so the first step lasts one tick more.
// A `strike` action emits { type: 'strike', kind, t } on every tick after the first until the ball is hit.
// An action with `hits` emits its event on every tick of that window until the ball is hit.
export const ACTIONS = {
  // `breaks`: from this tick on A breaks the action off, before it meets the ball, for the kick A gives
  // (tools/simulate.py: the lift-a-* and kick-b-a-* plans).
  lift: { steps: [[POSE.lift, 6]], decel: 1, events: { 1: 'lift' }, breaks: 2 },
  // A at a ball in the air above him: the same motion, meeting the ball as it drops to the foot.
  keepUp: { steps: [[POSE.lift, 6]], decel: 1, events: {}, hits: { event: 'keepUp', from: 1, to: 4 } },
  keepUpBehind: { steps: [[POSE.volley, 6]], decel: 1, events: {}, hits: { event: 'keepUp', from: 1, to: 4 } },
  // A at a ball high above him: he heads it straight up, once it has come down to him.
  header: { steps: [[POSE.windUp, 3], [POSE.header1, 1], [POSE.header2, 3]], decel: 1, events: {}, hits: { event: 'header', from: 3, to: 5 } },
  jumpKick: { steps: [[POSE.air, 4], [POSE.jumpKick, 8]], events: { 3: 'jumpKick' } },
  volley: { steps: [[POSE.air, 2], [POSE.windUp, 7], [POSE.volley, 4]], events: { 8: 'chip' } },
  // B with the facing direction in the air: the same volley, hit as a shot.
  volleyShotAir: { steps: [[POSE.air, 2], [POSE.windUp, 7], [POSE.volley, 4]], events: {}, hits: { event: 'hit', from: 1, to: 8 } },
  // The same with the player's own ball: tossed up high first. No steering on the toss tick.
  volleyOwnBall: { steps: [[POSE.air, 5], [POSE.windUp, 4], [POSE.volley, 3]], steerFrom: 1, events: { 0: 'toss', 8: 'hit' } },
  // On the ground, A or B alone once the A+B window has passed.
  pass: { steps: [[POSE.pass, 5], [POSE.jumpKick, 5]], decel: 1, events: { 4: 'pass', 5: 'swing' } },
  // `dives`: B with a direction breaks it off for a dive (without the ball, or once it has gone).
  shot: { steps: [[POSE.overhead1, 5], [POSE.overhead2, 2], [POSE.overheadOwnBall, 5]], decel: 1, dives: true, events: { 6: 'shot' } },
  groundVolley: { steps: [[POSE.windUp, 4], [POSE.volley, 6]], decel: 1, events: {}, strike: 'volley' },
  volleyShot: { steps: [[POSE.windUp, 4], [POSE.volley, 6]], decel: 1, events: {}, strike: 'volleyShot', breaks: 0 },
  groundOverhead: {
    steps: [[POSE.overhead1, 4], [POSE.overhead2, 1], [POSE.overhead, 7]], decel: 1, dives: true, events: {}, strike: 'overheadShot',
  },
  // A+B with a direction while running with the ball: skid, then flick it up over the head.
  flick: { steps: [[POSE.skid, 2], [POSE.jumpKick, 2], [POSE.volley, 4]], decel: 1, events: { 3: 'flickUp', 4: 'flick' } },
  overheadOwnBall: {
    steps: [[POSE.air, 5], [POSE.overhead1, 3], [POSE.overhead2, 1], [POSE.overheadOwnBall, 7]],
    events: { 0: 'float', 8: 'hit' },
  },
  // Meets the ball whenever it comes into reach while the leg is up (not on the overhead2 tick).
  overhead: {
    steps: [[POSE.air, 3], [POSE.overhead1, 3], [POSE.overhead2, 1], [POSE.overhead, 7]],
    events: {}, hits: { event: 'hit', from: 3, to: 12, skip: [5] },
  },
  bicycle: {
    // Turned towards the kick, then back the way the player faced before it.
    steps: [[POSE.air, 3], [POSE.windUp, 4], [POSE.flip1, 1], [POSE.flip2, 2], [POSE.flip3, 2], [POSE.flip4, 1], [POSE.air, 3]],
    events: {}, hits: { event: 'hitBehind', from: 3, to: 8 },
  },
  // A boost by Up or Down with the ball: a feint into the depth of the pitch, a stop, then a dash
  // back out (on this screen only the sideways part shows). `speeds` are px/tick along the run,
  // before the depth factor; the run goes on after it (tools/simulate.py, the feint-* plans).
  feint: {
    steps: [[POSE.stand, 2], [POSE.feint, 1], [POSE.dive, 3], [POSE.air, 1], [POSE.dash, 2]],
    speeds: [4, 4, 4, 0, 0, 0, 16, 16], events: {},
  },
  // With the player's own ball: tossed up the way he turned, met a tick later, the turn starts a tick earlier.
  bicycleOwnBall: {
    steps: [[POSE.air, 2], [POSE.windUp, 4], [POSE.flip1, 1], [POSE.flip2, 2], [POSE.flip3, 2], [POSE.flip4, 1], [POSE.air, 3]],
    events: { 0: 'toss', 8: 'hitBehind' },
  },
};

// Every field the player has, from the start (nothing is added later): the state can be shown,
// saved as JSON and compared whole.
export function createPlayer(x) {
  return {
    x,
    z: 0,
    vx: 0,
    vz: 0,
    facing: 'right',
    mode: 'walk', // walk, run, skid, air, land, dive
    tick: 0,
    action: null, // a scripted move (ACTIONS) under way: { name, t, ... }
    // The buttons: edges, double taps, what is held.
    input: {
      prevDir: 0,
      lostDir: 0, // the direction really held on the last tick (prevDir: the one it went by)
      prevA: false,
      prevB: false,
      prevVertical: false,
      upDown: null, // 'up' or 'down' held this tick
      vertical: false, // Up or Down held
      steer: 0, // what the direction held adds to his speed in the air
      verticalTap: false, // Up or Down pressed alone, standing in for the facing direction
      // The pad as last read, and whether the next tick goes by it instead of reading it anew.
      pad: { left: false, right: false, up: false, down: false, a: false, b: false },
      stale: false,
      nowStale: false, // whether this tick does
      tapDir: 0, // the last press of a direction, for double taps: which way, which key, when
      tapKey: null,
      tapVertical: null, // 'up' or 'down' held with it
      tapSame: true, // whether the last press was the same in that as the one before
      tapTick: null,
      abTick: null, // when A or B was last pressed after neither was held
    },
    // A or B alone waiting out the A+B window before it acts.
    // both: A+B seen on a tick that could not act on it (touching down, a run ending at the wall).
    press: { button: null, dir: 0, facing: 0, released: false, both: false },
    run: {
      dir: 0,
      ticks: 0,
      boost: 0, // ticks of a boost left
      boostRest: 0,
      boostQueued: false,
      boostKey: null,
      sprinting: false,
      queuedTicks: 0, // run.ticks to start it with
      queued: 0, // a double tap while landing: the run starts once up
    },
    skid: { after: false },
    air: { actionUsed: false },
    land: { ticks: 0 },
    // slide: ticks lying on the ground; a push (crawl) goes sideways, into the depth or both.
    dive: { landed: false, slide: 0, crawlTicks: 0, crawlDir: 0, crawlDepth: null, pushTicks: 0, pushed: false },
    // With the ball (set by js/game/practice.js, which moves it).
    hasBall: false,
    carrying: false, // it goes with him in a jump, higher up than his feet
    ballNear: false, // a ball he takes this tick
    ballBelow: null, // x of a ball lying below, to land on
    onBall: false, // standing on it
    rising: false, // getting up onto it
    trapping: false,
    settleTicks: 0,
    juggleTicks: 0,
    // What the mechanics leave for the pose alone (js/game/animation.js reads it, nothing else does).
    look: {
      touchdown: false, // the landing tick still shows the air pose
      skidPause: false, // the first tick of a skid holds the running pose
      skidHold: 0, // ticks the skid pose stays after the skid
      trapCaught: false, // trapped this tick: the trap pose once more
      trapLow: false, // trapping with the foot rather than the thigh
      juggleLow: false, // juggling it off the foot rather than the thigh
    },
    anim: { name: 'stand', facing: 'right', frame: 0 }, // the animation playing (animation.js)
  };
}

// Ticks since a recorded tick (null: never).
const since = (p, tick) => (tick === null ? Infinity : p.tick - tick);

const facingSign = (p) => (p.facing === 'left' ? -1 : 1);

function wallPush(x) {
  const px = Math.floor(x);
  return px < WALL_LEFT ? WALL_LEFT - px : px > WALL_RIGHT ? WALL_RIGHT - px : 0;
}

// At a wall (a run ends there): on the right from its pixel on, on the left once past it.
function atWall(p) {
  const px = Math.floor(p.x);
  return px < WALL_LEFT || px >= WALL_RIGHT;
}

// Returns the wall push applied.
function moveX(p) {
  const push = wallPush(p.x);
  p.x += p.vx + push;
  return push;
}

export function approachZero(v, step) {
  return v > 0 ? Math.max(0, v - step) : Math.min(0, v + step);
}

// The original reads the pad late as he goes into another state on the ground: on the tick after the
// one that changes it, what was held on that one still counts (the lie-*, kick-* and lift-* plans).
// So a short press on that tick is lost, and a direction let go then still moves him.
function readLate(p) {
  p.input.stale = true;
}

const actionTicks = (a) => a.steps.reduce((n, [, ticks]) => n + ticks, 0);

export function startAction(p, name) {
  p.action = { ...ACTIONS[name], name, t: 0, struck: false, turned: false, turnBack: null, hitTick: null };
}

function runAction(p, events) {
  const a = p.action;
  if (!a) return;
  if (a.events[a.t]) events.push({ type: a.events[a.t] });
  if (a.strike && a.t > 0 && !a.struck) events.push({ type: 'strike', kind: a.strike, t: a.t });
  const h = a.hits;
  if (h && !a.struck && a.t >= h.from && a.t <= h.to && !h.skip?.includes(a.t)) {
    a.hitTick = a.t;
    events.push({ type: h.event });
  }
  a.t += 1;
  if (a.t >= actionTicks(a)) {
    if (a.turnBack) p.facing = a.turnBack;
    // On the ground the player already turns the way a direction is held on the last tick (not with a
    // kick waiting from before, nor as A+B are pressed).
    const fresh = p.input.abTick === p.tick - 1;
    const waiting = fresh ? p.input.prevA && p.input.prevB : p.press.button;
    if (p.mode !== 'air' && p.input.prevDir !== 0 && !waiting) p.facing = p.input.prevDir < 0 ? 'left' : 'right';
    p.action = null;
    if (p.mode !== 'air') readLate(p);
  }
}

export function groundAction(p, events) {
  const { speeds } = p.action;
  if (speeds) {
    const speed = speeds[p.action.t];
    const v = (speed ?? RUN_SPEED) * p.run.dir;
    p.vx = speed !== undefined || p.input.vertical ? diagonal(v) : v;
    moveX(p);
  } else if (p.action.decel) {
    p.vx = approachZero(p.vx, p.action.decel);
    moveX(p);
  }
  runAction(p, events);
}

function jump(p) {
  p.mode = 'air';
  p.vz = JUMP_SPEED;
  p.air.actionUsed = false;
}

// steer: how much the direction held changes his speed.
function airTick(p, dir, aEdge, bEdge, events, steer, lastDir = 0) {
  if (!p.air.actionUsed && (aEdge || bEdge)) {
    p.air.actionUsed = true;
    p.vz = JUMP_SPEED;
    const own = p.hasBall || p.carrying;
    if (aEdge) {
      p.vx /= 2;
      // With B at once he turns the way held until then.
      if (bEdge && lastDir !== 0) p.facing = lastDir < 0 ? 'left' : 'right';
      startAction(p, own ? 'jumpKick' : 'volley');
    } else {
      // B in the air always shoots towards the goal on the right (the airshots recording):
      // towards it a volley, away from it a bicycle kick over his head, else an overhead kick.
      // With Up or Down it is the volley whatever the direction (the air-b-* plans).
      const facing = p.facing;
      if (dir === GOAL_DIR || p.input.vertical) {
        p.facing = 'right';
        p.vx /= 2;
        if (!own) {
          startAction(p, 'volleyShotAir');
        } else {
          startAction(p, 'volleyOwnBall');
          p.action.turned = facing !== 'right';
        }
      } else if (dir === -GOAL_DIR) {
        p.vx = 0;
        p.facing = 'left';
        startAction(p, own ? 'bicycleOwnBall' : 'bicycle');
        // He comes out of it facing the goal.
        p.action.turnBack = 'right';
        p.action.turned = facing !== 'left';
      } else {
        p.vx /= 2;
        p.facing = 'right';
        startAction(p, own ? 'overheadOwnBall' : 'overhead');
        p.action.turned = facing !== 'right';
      }
    }
  }
  // A bicycle kick steers on its last tick only.
  const steers = !p.action || (p.action.name.startsWith('bicycle') ? p.action.t === actionTicks(p.action) - 1 : p.action.t >= (p.input.vertical ? 0 : p.action.steerFrom ?? 0));
  // Coming down onto a ball lying below, from its height down: he lands on it (it rolls under him).
  const top = p.ballBelow;
  if (top !== null && !p.action && p.vz < 0 && REACH.mount.fits({ dx: top - p.x, dz: -p.z })) {
    mount(p);
    if (dir !== 0) p.facing = dir < 0 ? 'left' : 'right';
    return;
  }

  if (p.action?.decel) p.vx = approachZero(p.vx, p.action.decel);
  else if (steers) p.vx += steer;
  runAction(p, events);
  moveX(p);
  p.z += p.vz;
  p.vz -= GRAVITY;
  if (p.z <= 0) {
    p.z = 0;
    p.vz = 0;
    p.mode = 'land';
    p.land.ticks = LAND_TICKS + 1;
    p.look.touchdown = true;
    if (p.action?.turnBack) p.facing = p.action.turnBack;
    p.action = null;
  }
}

function mount(p) {
  p.onBall = true;
  p.press.button = null;
  p.vz = 0;
  p.z = MOUNT_Z + (p.z - Math.floor(p.z));
  p.vx = approachZero(p.vx, LAND_DECEL);
  moveX(p);
  p.mode = 'land';
  p.land.ticks = LAND_TICKS;
}

function startRun(p, dir) {
  p.mode = 'run';
  p.run.dir = dir;
  p.facing = dir < 0 ? 'left' : 'right';
  p.run.boost = 0;
  p.run.ticks = 0;
}

// Records a press of a direction key (`key`: 'up' or 'down' standing in for the facing
// direction, null for left or right); returns whether it doubles the last press of that key.
function tap(p, dir, key) {
  p.input.tapSame = p.input.upDown === p.input.tapVertical;
  // (Up or Down alone also doubles a press of a direction together with it)
  const double = dir === p.input.tapDir && (key === p.input.tapKey || (key && key === p.input.tapVertical)) && since(p, p.input.tapTick) <= DOUBLE_TAP_TICKS;
  p.input.tapVertical = p.input.upDown;
  p.input.tapDir = dir;
  p.input.tapKey = key;
  p.input.tapTick = p.tick;
  return double;
}

function groundTick(p, dir, pressed, verticalKey) {
  // Up or Down alone stands in for the facing direction when starting a run or a boost.
  let key = null;
  if (verticalKey && !pressed && dir === 0) {
    dir = facingSign(p);
    pressed = true;
    p.input.verticalTap = true;
    key = verticalKey;
  }
  if (p.run.boostRest > 0) p.run.boostRest -= 1;
  if (p.run.boostQueued && p.run.boostRest === 0 && p.mode === 'run') {
    // A boost that had to wait starts with a tick on the spot.
    p.run.boostQueued = false;
    p.run.boost = BOOST_TICKS - 1;
    p.vx = 0;
    p.run.sprinting = true;
    p.run.ticks += 1;
    return;
  }
  // A double tap starts a run, and in a run the way it goes, a boost.
  if (pressed && !(p.juggleTicks > 0) && tap(p, dir, key)) {
    if (p.mode === 'run' && dir === p.run.dir && key && p.hasBall && p.run.boost === 0 && p.run.ticks >= BOOST_MIN_RUN_TICKS) {
      startAction(p, 'feint');
      groundAction(p, []);
      return;
    } else if (p.mode === 'run' && dir === p.run.dir) {
      // Right after a boost the next one has to wait a tick; none while knocking the ball up.
      if (p.run.boostRest > 0) p.run.boostQueued = true;
      else if (p.run.boost === 0 && p.input.tapSame && p.run.ticks >= BOOST_MIN_RUN_TICKS && !(p.juggleTicks > 0)) {
        p.run.boost = BOOST_TICKS;
        p.run.boostKey = key;
      }
    } else if (p.mode === 'walk') {
      startRun(p, dir);
    }
  }

  let skidStart = false;
  if (p.mode === 'run') {
    p.run.ticks += 1;
    // In a boost the other direction turns it round at once.
    if (dir === -p.run.dir && p.run.boost > 0) {
      p.run.dir = dir;
      p.facing = dir < 0 ? 'left' : 'right';
    }
    if (dir === -p.run.dir) {
      skidStart = true;
    } else if (p.run.boost > 0) {
      // With Up or Down held it goes into the depth, so nowhere sideways; started by the direction,
      // its first tick is still diagonal.
      const v = BOOST_SPEED * p.run.dir;
      if (!p.input.vertical) p.vx = v;
      else p.vx = p.run.boostKey === null && p.run.boost === BOOST_TICKS ? diagonal(v) : 0;
      p.run.boost -= 1;
      if (p.run.boost === 0) p.run.boostRest = 2;
      p.run.sprinting = true;
    } else {
      const v = (p.onBall ? RIDE_RUN_SPEED : RUN_SPEED) * p.run.dir;
      p.vx = p.input.vertical ? diagonal(v) : v;
      // Without a direction held he runs on (tools/simulate.py: the random plans).
    }
  }

  if (skidStart) {
    // The original holds still for the first tick of a skid, still in the running pose.
    p.mode = 'skid';
    p.look.skidPause = true;
    p.vx = RUN_SPEED * p.run.dir;
    return;
  }

  if (p.mode === 'skid') {
    p.look.skidPause = false;
    p.vx = approachZero(p.vx, RUN_DECEL);
    if (p.vx === 0) {
      p.mode = 'walk';
      p.look.skidHold = 1;
      p.skid.after = true;
    }
  } else if (p.mode === 'walk' && p.skid.after) {
    // The tick after a skid the player turns where he is heading, without moving yet.
    p.skid.after = false;
    if (dir !== 0) p.facing = dir < 0 ? 'left' : 'right';
    p.vx = 0;
  } else if (p.mode === 'walk') {
    if (p.input.verticalTap || (p.input.vertical && dir === 0)) {
      // Up or Down instead of a direction stops a walk at once.
      p.vx = 0;
    } else if (dir !== 0) {
      p.vx = p.input.vertical ? diagonal(WALK_SPEED * dir) : WALK_SPEED * dir;
      p.facing = dir < 0 ? 'left' : 'right';
    } else {
      p.vx = approachZero(p.vx, WALK_DECEL);
    }
  }

  moveX(p);
}

// Advances one logic tick; returns what it asks of the ball this tick ({ type: 'lift' }, ...).
export function tickPlayer(p, held) {
  const { left, right, up, down, a, b } = held;
  const input = p.input.stale ? p.input.pad : { left, right, up, down, a, b };
  // Nor does that tick count towards the A+B window (it does for a dive as he lands) or a double tap.
  if (p.input.stale && p.input.abTick !== null && !(p.mode === 'land' && input.left !== input.right && p.press.button === 'b')) p.input.abTick += 1;
  if (p.input.stale && p.input.tapTick !== null) p.input.tapTick += 1;
  p.input.nowStale = p.input.stale;
  p.input.stale = false;
  p.input.pad = input;
  const dir = input.left === input.right ? 0 : input.left ? -1 : 1;
  const pressed = dir !== 0 && dir !== p.input.lostDir && (dir !== p.input.prevDir || ((p.mode === 'walk' || p.mode === 'run') && !p.onBall));
  const lastDir = p.input.prevDir;
  const vertical = Boolean(input.up || input.down);
  const verticalKey = vertical && !p.input.prevVertical ? (input.up ? 'up' : 'down') : null;
  const lastVertical = p.input.prevVertical;
  p.input.prevVertical = vertical;
  p.input.vertical = vertical;
  p.input.upDown = input.up ? 'up' : input.down ? 'down' : null;
  p.input.verticalTap = false;
  p.look.trapCaught = false;
  if (p.juggleTicks > 0) p.juggleTicks -= 1;
  const wasSprinting = p.run.sprinting;
  p.run.sprinting = false;
  const aEdge = input.a && !p.input.prevA;
  const bEdge = input.b && !p.input.prevB;
  // One let go as the other is pressed: that one counts, afresh (the kick-a-b-1, kick-b-a-1 plans).
  if ((aEdge || bEdge) && !(p.input.prevA && input.a) && !(p.input.prevB && input.b)) {
    p.input.abTick = p.tick;
    // On the ball only A+B does something, straight away. During an action a press counts from its
    // last tick but one; both together count while they are held (see bothHeld).
    const ready = !p.action || p.action.t >= actionTicks(p.action) - 3 || (p.action.dives && (!p.hasBall || p.action.events[p.action.t]))
      || (aEdge && !bEdge && p.action.t >= p.action.breaks && !p.action.struck);
    if (p.mode !== 'air' && ready && !p.onBall) {
      p.press.button = aEdge && bEdge ? null : aEdge ? 'a' : 'b';
      p.press.dir = dir;
      p.press.facing = facingSign(p);
    }
  }
  // A or B let go before the A+B window is over: no A+B coming, the kick goes at once.
  p.press.released = (p.press.button === 'a' && !input.a) || (p.press.button === 'b' && !input.b);
  // The first tick of a jump, and one with a button just pressed in the air, steer by the direction
  // of the tick before (the random plans).
  const flying = p.mode === 'air' || (p.mode === 'dive' && !p.dive.landed);
  const fresh = !flying || aEdge || bEdge;
  // (none after a tick that went by the old pad).
  p.input.steer = (!fresh ? dir : p.input.nowStale && p.mode !== 'air' ? 0 : lastDir) * ((fresh ? lastVertical : vertical) ? AIR_CONTROL_DIAGONAL : AIR_CONTROL);
  p.input.prevDir = dir;
  p.input.prevA = input.a;
  p.input.prevB = input.b;
  // A direction pressed on a tick that went by the old pad is no press for a double tap.
  p.input.lostDir = left === right ? 0 : left ? -1 : 1;
  p.tick += 1;
  if (p.look.skidHold > 0) p.look.skidHold -= 1;
  const events = [];

  if (p.mode === 'air') {
    p.press.button = null;
    p.press.both = false;
    airTick(p, dir, aEdge, bEdge, events, p.input.steer, lastDir);
    // Pressed as he touches down it counts for the ground.
    if (p.mode === 'land' && !p.onBall && (aEdge || bEdge)) {
      p.press.button = input.a && input.b ? null : aEdge ? 'a' : 'b';
      p.press.both = aEdge && bEdge;
      p.press.dir = 0;
      p.press.facing = facingSign(p);
    }
    return events;
  }

  if (p.mode === 'dive' && !lieTick(p, dir, input, bEdge, events)) return events;

  if (p.mode === 'land') {
    const first = p.look.touchdown || p.land.ticks > LAND_TICKS;
    p.look.touchdown = false;
    if (first && dir !== 0 && !p.press.both && (p.press.button !== 'b' || bEdge)) p.facing = dir < 0 ? 'left' : 'right';
    // Getting up he can already jump, dive (B, whatever is held) or swing at the ball, from the
    // second tick on; on the last one a fresh press waits until he is up.
    if (!first && (p.land.ticks > 1 || (since(p, p.input.abTick) > AB_WINDOW_TICKS && !p.press.released)) && !p.onBall && !p.hasBall) {
      if (bothHeld(p, input) || p.press.both) return jumpUp(p, events);
      if (kickReady(p) && p.press.button === 'b' && !p.trapping) {
        diveOff(p, p.press.dir || p.press.facing, events);
        return events;
      }
      if (kickReady(p)) return startKick(p, events);
    }
    // Taps while landing count: a double tap there starts the run once the player is up.
    if (pressed && !first && tap(p, dir, null)) {
      p.run.queued = dir;
      p.run.queuedTicks = 0;
    }
    p.vx = approachZero(p.vx, LAND_DECEL);
    moveX(p);
    p.land.ticks -= 1;
    if (first) readLate(p);
    if (p.land.ticks === 0) {
      p.mode = 'walk';
      p.press.both = false;
      if (dir !== 0 && !(aEdge && bEdge)) p.facing = dir < 0 ? 'left' : 'right';
      p.rising = p.onBall;
      readLate(p);
    }
    return events;
  }

  if (p.action) {
    // A direction tapped during a kick still counts towards a double tap (on its last tick, the run
    // starts right after it).
    if (pressed && tap(p, dir, null) && p.action.t >= actionTicks(p.action) - 1) {
      p.run.queued = dir;
      p.run.queuedTicks = 1; // (it can go on into a boost at once)
    }
    // Pressed as the ball was being met: too late.
    const breakable = p.action.breaks !== undefined;
    if (p.action.dives && !p.hasBall && !p.action.struck && p.action.t <= actionTicks(p.action) - 2) {
      // B again (or A at the start of it) with a direction: a dive after all.
      if (dir !== 0 && !p.input.vertical && ((p.press.button === 'b' && kickReady(p)) || (p.action.t === 1 && aEdge && !input.b))) {
        const way = (p.press.button === 'b' && (p.press.dir || p.press.facing)) || facingSign(p);
        p.action = null;
        diveOff(p, way, events);
        return events;
      }
      if ((p.press.button === 'a' && p.action.t < actionTicks(p.action) - 2) || (p.press.button === 'b' && kickReady(p))) p.press.button = null;
    }
    // Pressed early in it and let go again before its last tick but one: forgotten.
    if (p.press.released && (p.press.button === 'b' || p.action.breaks === undefined) && p.action.t <= actionTicks(p.action) - (p.action.dives && p.press.button === 'a' ? 3 : 2)) p.press.button = null;
    if (breakable && p.action.struck && p.action.t < actionTicks(p.action) - 2) p.press.button = null;
    if (breakable && !p.action.struck && p.action.t < actionTicks(p.action) - 1 && p.press.button === 'a' && kickReady(p)) {
      // (unless it meets the ball on this very tick: practice.js)
      const strike = p.action.strike ? [{ type: 'strike', kind: p.action.strike, t: p.action.t }] : [];
      return [...strike, kick(p)];
    }
    groundAction(p, events);
    return events;
  }

  if (p.rising) {
    // Standing up on the ball takes the tick, unless a run was queued while landing or a direction
    // was held up to it.
    p.rising = false;
    p.z = RIDE_Z + (p.z - Math.floor(p.z));
    if (!p.run.queued && dir === 0) return events;
  }
  if (p.run.queued && p.mode === 'walk') {
    startRun(p, p.run.queued);
    p.run.ticks = p.run.queuedTicks;
    p.run.queued = 0;
  }

  // A run at a wall ends (once the boost is over), before anything else: on that tick the player
  // slows down as from a walk, whatever is held.
  if (p.mode === 'run' && p.run.boost === 0 && atWall(p)) {
    p.mode = 'walk';
    p.vx = approachZero(p.vx, WALK_DECEL);
    if (dir !== 0) p.facing = dir < 0 ? 'left' : 'right';
    moveX(p);
    p.press.both = bothHeld(p, input); // (goes on the next tick)
    return events;
  }

  // A+B together (pressed within a couple of ticks of each other, as on a pad).
  const ground = p.mode === 'walk' || p.mode === 'run' || p.mode === 'skid';
  // On the ball the second button counts however long the first has been held.
  const abPressed = ground && (bothHeld(p, input) || p.press.both || (p.onBall && input.a && input.b && (aEdge || bEdge)));
  p.press.both = false;
  if (abPressed) p.press.button = null;
  if (abPressed && p.onBall && dir !== 0) {
    // With a direction: kick the ball up from under the feet and drop off it.
    p.onBall = false;
    p.mode = 'air';
    p.vz = 0;
    p.air.actionUsed = true;
    startAction(p, 'flick');
    groundAction(p, events);
    return [{ type: 'offBall' }, ...events];
  }
  if (abPressed && p.onBall) {
    // Without one: jump off and let the ball roll on.
    p.onBall = false;
    jump(p);
    airTick(p, 0, false, false, events, p.input.steer);
    return [{ type: 'offBall' }, ...events];
  }
  // A ball he is trapping counts as his for A+B (the original, tools/simulate.py: trap-ab and the
  // random plans): lifted from where it is, or taken to his feet for anything else.
  const fromTrap = abPressed && p.trapping;
  // So does one he takes on this tick, for a flick.
  const taken = fromTrap || (p.ballNear && !p.hasBall && dir !== 0 && !p.input.vertical);
  const trapped = taken ? [{ type: 'takeTrapped' }] : [];
  const withBall = p.hasBall || taken;
  // Standing with the ball (or coming to a stop) A+B lifts it; with a direction, Up or Down held
  // the player jumps with it.
  if (abPressed && withBall && p.mode === 'walk' && dir === 0 && !p.input.vertical) {
    startAction(p, 'lift');
    groundAction(p, events);
    return [...(fromTrap ? [{ type: 'liftTrapped' }] : []), ...events];
  }
  // With the ball and a direction held (walking or running), A+B skids and flicks it up.
  if (abPressed && withBall && dir !== 0 && !p.input.vertical) {
    p.mode = 'walk';
    startAction(p, 'flick');
    groundAction(p, events);
    return [...trapped, ...events];
  }
  if (abPressed) {
    if (p.mode === 'run' && wasSprinting && p.run.dir < 0 && (dir < 0 || lastDir < 0)) p.vx = BOOST_JUMP_LEFT_SPEED;
    jump(p);
    airTick(p, 0, false, false, events, p.input.steer);
    return [...trapped, ...events];
  }

  if (p.trapping && kickReady(p)) return startKick(p, events);
  if (p.trapping && p.mode === 'walk' && pressed && tap(p, dir, null)) startRun(p, dir);
  if (p.trapping && p.mode === 'walk') {
    // Trapping the ball he brakes to a stop.
    p.vx = approachZero(p.vx, 1);
    moveX(p);
    return events;
  }
  if (p.settleTicks > 0) {
    // After trapping the ball the player stays put a moment; turning is already allowed.
    p.settleTicks -= 1;
    if (p.settleTicks === 0 && dir !== 0) p.facing = dir < 0 ? 'left' : 'right';
    if (p.settleTicks === 0) readLate(p);
    return events;
  }

  if (kickReady(p)) return startKick(p, events);
  // Knocking the ball up on the run he goes on at the same speed.
  if (p.juggleTicks > 0 && p.mode === 'run') {
    p.run.ticks += 1;
    moveX(p);
    return events;
  }
  groundTick(p, dir, pressed, verticalKey);
  // A skid that just ended lets a waiting kick go on the same tick.
  if (kickReady(p)) return startKick(p, events);
  return events;
}

// A and B held together, the first of them pressed within the window.
function bothHeld(p, input) {
  return input.a && input.b && since(p, p.input.abTick) <= AB_WINDOW_TICKS + 1;
}

// A+B while lying or getting up.
function jumpUp(p, events) {
  p.press.button = null;
  p.press.both = false;
  jump(p);
  airTick(p, 0, false, false, events, p.input.steer);
  return events;
}

// B with the facing direction and no ball dives; any other kick is the caller's to pick.
function startKick(p, events) {
  // The way he faced when pressing B, still held as the kick goes, high ball or not (the original,
  // tools/simulate.py: the dive-high-ball-far plan; let go a tick earlier he kicks instead).
  if (p.press.button === 'b' && !p.hasBall && !p.ballNear && !p.trapping && p.input.prevDir !== 0 && !p.input.vertical) {
    diveOff(p, p.press.dir || p.press.facing, events);
    return events;
  }
  return [...events, kick(p)];
}

// Facing stays as it is: diving the other way goes backwards.
function dive(p, dir) {
  p.mode = 'dive';
  p.vx = DIVE_SPEED * dir;
  p.vz = DIVE_VZ;
  p.dive.landed = false;
  p.dive.slide = 0;
  p.dive.crawlTicks = 0;
  p.dive.crawlDir = 0;
  p.dive.crawlDepth = null;
  p.dive.pushTicks = 0;
}

// The dive and its first tick in the air.
function diveOff(p, dir, events) {
  p.press.button = null;
  dive(p, dir);
  airDive(p, events);
}

// In the air like a jump (with the same steering). The dive can hit the ball ('dive') there, the
// landing tick included.
function airDive(p, events) {
  p.vx += p.input.steer;
  moveX(p);
  p.z += p.vz;
  p.vz -= GRAVITY;
  if (p.z <= 0) {
    p.z = 0;
    p.vz = 0;
    p.dive.landed = true;
  }
  events.push({ type: 'dive' });
}

// Lying after a dive: a slide, then getting up. From its second tick on a direction held pushes him
// along, either way, Up or Down rolls him into the depth (which does not show on this screen: he
// only stops), both together go diagonally; A+B jumps, A and B kick as standing up. Bracing and
// pushing take no presses but on the last tick. Returns whether he starts getting up this tick.
function lieTick(p, dir, input, bEdge, events) {
  const d = p.dive;
  if (!d.landed) {
    airDive(p, events);
    if (!d.landed || bothHeld(p, input)) p.press.button = null;
    return false;
  }
  const last = d.pushTicks === 1;
  if (d.pushTicks > 0) {
    d.pushTicks -= 1;
    d.pushed = true;
    p.vx = d.crawlDepth ? diagonal(CRAWL_SPEED * d.crawlDir) : CRAWL_SPEED * d.crawlDir;
    moveX(p);
  } else if (d.crawlTicks > 0) {
    // B pressed as he started bracing: a dive the way still held.
    if (p.press.button === 'b' && !bEdge && dir !== 0) {
      diveOff(p, dir, events);
      return false;
    }
    brace(p);
  } else {
    d.slide += 1;
    if (d.slide > SLIDE_TICKS) {
      p.mode = 'land';
      p.land.ticks = LAND_TICKS + 1;
      return true;
    }
    if (d.slide > 1) {
      if (bothHeld(p, input)) {
        jumpUp(p, events);
        return false;
      }
      if (kickReady(p) && p.press.button === 'b' && dir !== 0) {
        diveOff(p, dir, events);
        return false;
      }
      if (kickReady(p) && p.press.button === 'a') {
        events.push(...startKick(p, []));
        return false;
      }
      if (dir !== 0 || p.input.vertical) {
        d.crawlTicks = CRAWL_BRACE_TICKS;
        d.crawlDir = dir;
        d.crawlDepth = p.input.upDown;
        d.pushed = false;
        brace(p);
        if (!bEdge) p.press.button = null;
        return false;
      }
      if (kickReady(p)) {
        events.push(...startKick(p, []));
        return false;
      }
    }
    slow(p);
    if (d.slide === 1) readLate(p);
    return false;
  }
  const still = p.press.button === 'a' ? input.a : input.b;
  if (last && ((!still && p.input.abTick !== p.tick - 1) || (input.a && input.b))) p.press.button = null;
  return false;
}

function slow(p) {
  p.vx = approachZero(p.vx, SLIDE_DECEL);
  moveX(p);
}

// A tick of bracing for a push: into the depth alone he stops at once.
function brace(p) {
  const d = p.dive;
  if (d.crawlDir === 0) p.vx = 0;
  slow(p);
  d.crawlTicks -= 1;
  if (d.crawlTicks === 0) {
    d.pushTicks = CRAWL_PUSH_TICKS;
    d.slide = 0;
  }
}

// Kicking out of a run with the ball is not in the recordings; it goes like the others.
const kickReady = (p) => p.press.button && p.mode !== 'skid'
  && (since(p, p.input.abTick) > AB_WINDOW_TICKS || p.press.released);

// The A+B window has passed with one button: the caller picks the action ({ type: 'groundKick', button }).
// The kick faces the direction held with the button, even if a skid came in between; where the ball
// goes is read as it leaves the foot (practice.js, 'pass' and 'shot').
function kick(p) {
  const event = { type: 'groundKick', button: p.press.button === 'a' ? 'a' : 'b' };
  if (p.press.dir !== 0) p.facing = p.press.dir < 0 ? 'left' : 'right';
  p.mode = 'walk';
  p.press.button = null;
  return event;
}

// --- What the world tells the player ---
// The practice (js/game/practice.js) decides what the ball does to him; these carry it out, so the
// player's state is changed in this file only.

// A trap brakes the player to a stop this much per tick.
const TRAP_BRAKE = 1;
// Knocking the ball up on the run shows its pose this long.
const JUGGLE_POSE_TICKS = 3;

// What he sees of the ball before anyone moves this tick: the x of a ball lying below to land on
// (or null), whether he carries it, whether he takes one lying near on this tick.
export function seeBall(p, { below, carrying, near }) {
  p.ballNear = near;
  p.ballBelow = below;
  p.carrying = carrying;
}

// Caught in the air.
export function catchBall(p) {
  p.hasBall = true;
}

// Taken at the feet or in a jump; out of a trap he stands a tick more (and may turn).
export function takeBall(p) {
  p.hasBall = true;
  if (p.trapping) {
    p.settleTicks = p.mode === 'run' ? 0 : 1;
    p.look.trapCaught = p.mode !== 'run';
  }
  p.trapping = false;
}

// Kicked or lifted off his feet.
export function loseBall(p) {
  p.hasBall = false;
}

// The action under way met the ball: it goes through without stopping it again.
export function struckBall(p) {
  if (p.action) p.action.struck = true;
}

// B on the ground kicks towards the goal on the right, whichever way he faced.
export function faceGoal(p) {
  p.facing = 'right';
}

// A or B alone on the ground, the kick the practice chose for the ball he has or sees.
export function startGroundKick(p, name) {
  startAction(p, name);
  p.trapping = false;
  groundAction(p, []);
}

// Knocked the ball up on the run: he keeps the speed he had (a boost ends there), and taps before
// it do not make a double tap with ones after.
export function juggled(p, { vx, x, low }) {
  p.vx = vx;
  p.x = x;
  p.run.boost = 0;
  p.run.sprinting = false;
  p.juggleTicks = JUGGLE_POSE_TICKS;
  p.input.tapTick = null;
  p.look.juggleLow = low;
}

// Knocking the ball up as he would start to skid, he runs on.
export function runOn(p) {
  p.mode = 'run';
  p.look.skidPause = false;
}

export function setTrapping(p, on) {
  p.trapping = on;
}

// A trap starting, judged before either moved: he turns to the ball and brakes from the speed he
// had (keeping a push off a wall).
export function startTrap(p, { low, facing, x, vx }) {
  p.look.trapLow = low;
  p.mode = 'walk';
  p.facing = facing;
  const push = p.x - x - p.vx;
  p.vx = approachZero(vx, TRAP_BRAKE);
  p.x = x + p.vx + push;
  readLate(p);
}

export function faceBall(p, facing) {
  p.facing = facing;
}

// Running, not boosting (the last tick of a boost counts as running).
export function isRunning(p) {
  return p.mode === 'run' && p.run.boost === 0;
}
