// What the player looks like: his pose on each frame, from his state alone (p.look, what he did on
// the last tick). Nothing here changes the game.
import { STATES } from './player.js';
import { POSE } from './poses.js';

// Poses the original draws mirrored against the way the player faces: the bicycle kick's turn, the
// slide after a dive and the roll up from it.
const MIRRORED_POSES = new Set([POSE.flip2, POSE.flip3, POSE.flip4, POSE.slide, POSE.rollUp]);

export function drawnFacing({ look }, pose) {
  if (MIRRORED_POSES.has(pose) === BICYCLES.includes(look.state)) return look.facing;
  return look.facing === 'left' ? 'right' : 'left';
}

// The bicycle kick is drawn as if he faced away from the goal.
const BICYCLES = ['bicycle', 'bicycleOwnBall'];

// The poses gone round and round, and the ticks each stays.
const WALK = [POSE.walk1, POSE.stand, POSE.walk2, POSE.stand];
const CYCLES = {
  walk: { poses: WALK, ticks: 2 },
  run: { poses: [POSE.run1, POSE.stand], ticks: 2 },
  // Riding the ball: the walking steps, running twice as fast.
  ride: { poses: WALK, ticks: 1 },
};

// The pose of the player, from what he did last (p.look) alone.
export function framePlayer(p) {
  const { state, t } = p.look;
  const { steps } = STATES[state];
  if (steps) {
    let left = t;
    for (const [pose, ticks] of steps) {
      if (left <= ticks) return pose;
      left -= ticks;
    }
    return steps[steps.length - 1][0];
  }
  switch (state) {
    case 'stand': return POSE.stand;
    case 'skid': return POSE.skid;
    case 'dive': return p.look.rising ? POSE.dive : POSE.slide;
    case 'trap': return p.low ? POSE.lift : POSE.windUp;
    case 'juggle': return p.low ? POSE.lift : POSE.windUp;
    // Into the depth: on his side towards it, then the other one with the push.
    case 'roll': return t < 3 ? POSE.slide : (p.depth < 0) === (t < 5) ? POSE.rollUp : POSE.rollDown;
    default: {
      const { poses, ticks } = CYCLES[state === 'run' && p.onBall ? 'ride' : state];
      return poses[Math.floor((t - 1) / ticks) % poses.length];
    }
  }
}
