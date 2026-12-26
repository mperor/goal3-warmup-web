// Ball physics per logic tick: bounce, friction and gravity as in the original's code,
// walls and rotation measured from the ball-practice recording.
//
// The ball also has a speed into the depth of the pitch (vy), though on this screen it never moves
// that way: kicks into the depth give it one, and friction works on both speeds together.
const GRAVITY = 0.5;
const BOUNCE_LOSS = 1 + 1 / 256;
// Coming down no faster than this the ball settles; just above it, it bounces, though the loss
// leaves it no speed up (tools/simulate.py: the ball-walk-left-d-b plan, -2.004 px/tick).
const SETTLE_SPEED = 2;
// A shot is steered into the depth with Up and Down while it hangs in the air, until it meets a wall:
// this much a tick, up to where the whole-pixel byte of the speed says 4 (-3.5 is -4 there).
const STEER = 0.5;
const STEER_MAX = 4;
const LEFT_WALL = 8; // off it below x 8: at 8.0 the ball flies on, at 7.48 it turns (tools/simulate.py)
const RIGHT_WALL = 256;
const WALL_SPEED = 2;
const ROTATE_EVERY_PX = 5;
const SPIN = { left: [0, 3, 2, 1], right: [3, 4, 1, 5] };
const SPIN_ENTRY = { left: 2, right: 4 };

// state, as in the original (js/game/practice.js goes by it as they meet):
//   roll, bounce (the tick it does), fly
//   pass      kicked, still on its way up (until a wall)
//   shot      a shot, until its power is gone (`power`: until it bounces, or has hung out its time
//             without meeting a wall); shot: still flying straight (it can be steered)
//   lift      lifted or kept up, until it lands
//   push      pushed on by him lying (one tick)
//   toss      tossed up for a kick in the air
//   juggled   knocked up on the run and going along with him
//   held      his: at his feet, under them, trapped, carried
// leap: px a shot goes further on its first tick, unless it turns at a wall there.
// under: whole pixels below the ground it came down to this tick, before it was put back on it.
export function createBall(x) {
  return { x, z: 0, vx: 0, vy: 0, vz: 0, leap: 0, hang: 0, shot: false, power: false, state: 'roll', under: 0, grounded: true, frame: 0, spin: 0 };
}

// On the original's 8.8 speeds: from 1 px/tick up, 3/32 of the speed off (shifted, so a negative
// speed loses a little more); below that 1/8, or 1/16 while the other speed is still 1 or more.
function friction(v, other) {
  const raw = Math.round(v * 256);
  if (Math.abs(raw) >= 256) return (raw - (raw >> 4) - (raw >> 5)) / 256;
  const slow = Math.abs(Math.round(other * 256)) >= 256 ? 16 : 32;
  return (raw > 0 ? Math.max(0, raw - slow) : Math.min(0, raw + slow)) / 256;
}

function rub(b) {
  const { vx, vy } = b;
  b.vx = friction(vx, vy);
  b.vy = friction(vy, vx);
}

const wallLift = (vz) => WALL_SPEED + ((Math.round(vz * 256) & 0xff) / 256);

// steer: Up (-1) or Down (1) held, for a shot in flight.
// Returns whether the ball met the ground on this tick: 'bounce' (it goes up again), 'settle' or null.
// Landing (dropping below the ground) the original zeroes only the whole-pixel byte of the height,
// so the ball lies a fraction of a pixel up; it bounces on the next tick. Coming down exactly to 0
// is not landing yet.
export function tickBall(b, steer = 0) {
  let bounced = false;
  let settled = false;
  b.under = 0;
  if (b.z >= 1) b.grounded = false;
  // Past a wall it turns there, before any bounce.
  const atWall = (b.x >= RIGHT_WALL && b.vx > 0) || (b.x < LEFT_WALL && b.vx < 0);
  if (b.grounded && b.vz < 0 && !atWall) {
    // Too slow to bounce again: it settles, and does not move on that tick.
    // Half the speed back up, less the loss; the half is rounded up.
    settled = -b.vz <= SETTLE_SPEED;
    b.vz = settled ? 0 : Math.ceil(Math.round(-b.vz * 256) / 2) / 256 - BOUNCE_LOSS;
    rub(b);
    bounced = !settled;
    b.power = false;
    b.state = 'bounce';
  } else if (b.grounded && b.vz === 0) {
    rub(b);
    if (b.state === 'fly') b.state = 'roll';
  }

  // Off a wall the ball goes up at 2 px/tick plus the fraction it had: the original sets only the
  // whole-pixel byte of its 8.8 speed (-1.5 gives 2.5, 5 gives 2). It does so again on every tick
  // it is still past the wall on the way back.
  if (atWall) {
    b.vx = b.vx > 0 ? -WALL_SPEED : WALL_SPEED;
    b.vz = wallLift(b.vz);
    b.shot = false;
    if (b.state === 'pass') b.state = 'fly';
  } else if (b.x >= RIGHT_WALL || b.x < LEFT_WALL) {
    b.vz = wallLift(b.vz);
  }

  if (b.hang === 0) b.shot = false;
  if (b.shot && Math.floor(b.vy) * steer < STEER_MAX) b.vy += STEER * steer;

  const airborne = !b.grounded || b.vz > 0 || bounced;
  if (!settled) b.x += b.vx + (atWall ? 0 : b.leap);
  b.leap = 0;
  const z = Math.round((b.z + b.vz) * 256);
  if (z < 0) {
    b.z = (z & 0xff) / 256;
    b.under = -(z >> 8);
    b.grounded = true;
  } else {
    b.z = z / 256;
    b.grounded = !bounced && b.grounded && z < 256 && b.vz <= 0;
  }
  if (b.hang > 0) b.hang -= 1;
  else if (airborne) b.vz -= GRAVITY;

  rollBall(b, b.vx);
  return bounced ? 'bounce' : settled ? 'settle' : null;
}

// Going along with him in the air: neither a wall nor the ground turns it.
export function driftBall(b) {
  b.x += b.vx;
  b.z += b.vz;
  if (b.z < 0) b.z -= Math.floor(b.z);
  b.vz -= GRAVITY;
  b.under = 0;
  b.grounded = false;
  rollBall(b, b.vx);
}

export function rollBall(b, dx) {
  if (dx === 0) return;
  b.spin += Math.abs(dx);
  if (b.spin < ROTATE_EVERY_PX) return;
  b.spin = 0;
  const cycle = dx < 0 ? SPIN.left : SPIN.right;
  const i = cycle.indexOf(b.frame);
  b.frame = i === -1 ? SPIN_ENTRY[dx < 0 ? 'left' : 'right'] : cycle[(i + 1) % cycle.length];
}
