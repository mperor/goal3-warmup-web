// Where the player reaches the ball: every contact as a rule, with its measured limits.
//
// A rule judges where the ball is from the player (`fits`) and says the same as boxes (`shapes`),
// so the inspector can draw what the game decides and tests can check that the two agree
// (tests/reach.test.mjs). What a contact needs besides where the ball is (it is falling, he is
// rising, ...) stays with whoever asks: js/game/practice.js and player.js.
//
// Where the ball is, from the player (rel):
//   dx     ball x - player x
//   ahead  dx along the way he faces (behind him: below 0)
//   dz     ball height - player height
//   z      the ball's own height (some rules go by that)
// A box: { ahead: [min, max], dz: [min, max], z: [min, max] }, each optional (no limit); ends
// included. Rules on |dx| are boxes either side.

// Kicks: the generic reach of a kick at the ball (the chip of the volley in the air, the hits of
// the kicks in the air but the ones below).
const HIT_DX = 16;
const HIT_DZ_MIN = -6;
const HIT_DZ_MAX = 22;
// Overhead kick in the air, from the recorded hits and misses: ahead hit 12.3 px away and 11.2 px
// up, missed 13.6 px away and 11.5 px up; behind hit 13.1 px away 5.9 px up, missed 10.9 px up.
// The reach follows the leg (tools/simulate.py, the airhit-* plans): on its first ticks shorter
// ahead and on tick 4 lower; right overhead and just behind as high as ahead; late in the kick it
// gets a ball well below him too.
const OVERHEAD_AHEAD = 13;
const OVERHEAD_DZ_MAX = 11.25;
// Low it reaches further (random-28: 15.8 px away and 7 up).
const OVERHEAD_LOW_AHEAD = 16;
const OVERHEAD_LOW_AHEAD_DZ_MAX = 7.5;
const OVERHEAD_BEHIND = 14;
const OVERHEAD_BEHIND_DZ_MAX = 10.5;
const OVERHEAD_NEAR = 11;
const OVERHEAD_NEAR_BEHIND = 8;
const OVERHEAD_FAR_DZ_MAX = 10.5;
// With the leg right up (these ticks) as high there as nearer: hit 12 px away and 11 up at tick 10 (the
// airhit-0-* plans) and 12.3 away 11.2 up at tick 7, not 10 up at tick 6, nor 11 up or down at 12.
const OVERHEAD_UP = [7, 10];
const farTop = (t) => (t < OVERHEAD_UP[0] ? OVERHEAD_LOW_AHEAD_DZ_MAX : t <= OVERHEAD_UP[1] ? OVERHEAD_DZ_MAX : OVERHEAD_FAR_DZ_MAX);
const OVERHEAD_AHEAD_EARLY = 10;
const OVERHEAD_T4_DZ_MAX = 7.5;
const OVERHEAD_LOW_FROM = 11;
const OVERHEAD_LOW_DZ_MIN = -12;
const OVERHEAD_FAR_LOW_DZ_MIN = -10; // beyond OVERHEAD_NEAR ahead: hit 9 px below, not 11
const overheadLow = (t, far) => (t < OVERHEAD_LOW_FROM ? HIT_DZ_MIN : far ? OVERHEAD_FAR_LOW_DZ_MIN : OVERHEAD_LOW_DZ_MIN);
// Bicycle kick: hit 22.3 px up, missed 23.5 px up; a ball some way off to either side, not one
// right above him.
const BICYCLE_DZ_MAX = 22.5;
const BICYCLE_DX_MIN = 7.75;
// Volley in the air (airshots recording): hit 12 px behind and 28 px up, not 32.6 px up.
const AIR_VOLLEY_DX = 13;
const AIR_VOLLEY_DZ_MAX = 30;
// A dive hits the ball like a shot from the ground; reach from three hits and their near misses
// (missed 20.6 px away and 10.2 px below the player).
const DIVE_DX = 17;
const DIVE_DZ_MIN = -10;
const DIVE_DZ_MAX = 17;
// Further out only until he comes down, about level with him: hit 21.4 px away 3.9 up, missed 20.4 px away 15.9 up and
// 19.3 px away 9.7 down (the lie-b-* plans).
const DIVE_FAR_DX = 21.5;
const DIVE_FAR_DZ = 6;
// One backward dive recorded: hit 29.2 px ahead 17.3 px up, missed 27.2 px ahead 20.3 px up.
const BACK_DIVE_AHEAD = 30;
const BACK_DIVE_DZ_MAX = 18;
// Kicks from the ground, from the recorded hits and misses. The overhead kick, once the leg is out
// (tick 5 on), also reaches a ball ~20 px away.
const STRIKE_NEAR = 8;
const STRIKES = {
  volley: { dx: 13, minZ: 0, maxZ: 32, aheadFrom: 4 },
  volleyShot: { dx: 16, minZ: 6, maxZ: 32, aheadFrom: 4 },
  // Further ahead than STRIKE_NEAR it waits for the leg (tools/simulate.py: the kick-a-b-* plans, missed
  // 10.5 px ahead; recorded hits up to 5.1).
  overheadShot: { dx: 16, minZ: 0, maxZ: 12, farDx: 21, farFrom: 5, aheadFrom: 5 },
};
// Keeping the ball up with A: how far to the side, how low it has come.
const KEEP_UP_DX = 14;
const KEEP_UP_Z = 12;
// The swing of A at a ball that is not his: hit lying 23.1 px ahead and 15.3 behind, not 29.8 ahead;
// 10.5 up, not 11.
const SWING_AHEAD = 26;
const SWING_BEHIND = 16;
const SWING_Z = 10.75;
// The header: met at 29 px, not at 35 (the kick-high-a-* plans).
const HEADER_Z = 32;
// Juggling it on the run: reach before either moves.
const JUGGLE_MAX_Z = 32;
const JUGGLE_DX = 8;
// Low down also further ahead: 15.1 px at 7.3 up and 9.9 at 12.7, not 15.2 at 13 (the airshots recording).
const JUGGLE_LOW_AHEAD = 15.5;
const JUGGLE_LOW_Z = 12.85;

// Taking the ball: measured with tools/simulate.py (mount-* and lie-* plans), taken with
// 15 whole pixels between them, not 16.
const CAPTURE_DX = 12;
export const CAPTURE_DZ = 1.5;
const GROUND_CAPTURE_DX = 15;
// A ball in flight met by a player in the air: 14.5 px ahead and 15.7 behind, 14.0 px below, not 15.5
// ahead or 14.1 below (how high: practice.js).
const CARRY_AHEAD = 15;
const CARRY_BEHIND = 15;
const CARRY_DZ_MIN = -14;
// Lying and pushing along: how near the ball has to be, and how low after its next move (measured
// over the lie-* and random plans; roughly, behind him).
const BODY_DX = 24;
const BODY_Z = { rising: 16.2, behind: 11.5, falling: 14.6, pushing: 9.5 };
// Trapping: trapped up to 31.4 px recorded (judged before it moves).
const TRAP_DX = 15;
const TRAP_MAX_Z = 32;
// Dropping onto a ball lying below: 14.8 px away landed on it, 15.6 px missed (tools/simulate.py,
// the mount-* plans); from less than this high above it (at 14 he does, at 15 not yet).
const MOUNT_DX = 15;
const MOUNT_Z = 15;

const either = (d, dz) => [{ ahead: [-d, d], dz }];
const abs = Math.abs;
const bodyZ = ({ rising, pushing }) => (rising ? BODY_Z.rising : pushing ? BODY_Z.pushing : BODY_Z.falling);

export const REACH = {
  hit: {
    note: 'a kick at the ball: the volley in the air, the kicks in the air but those below',
    fits: ({ dx, dz }) => abs(dx) <= HIT_DX && dz >= HIT_DZ_MIN && dz <= HIT_DZ_MAX,
    shapes: () => either(HIT_DX, [HIT_DZ_MIN, HIT_DZ_MAX]),
  },
  // ctx.t: the tick of the kick the hit comes on.
  overhead: {
    note: 'the overhead kick in the air, tick by tick',
    fits: ({ ahead, dz }, { t }) => {
      if (dz < overheadLow(t, ahead > OVERHEAD_NEAR)) return false;
      if (t === 4 && dz > OVERHEAD_T4_DZ_MAX) return false;
      if (ahead >= 0) {
        if (t > 4 && ahead <= OVERHEAD_LOW_AHEAD && dz <= OVERHEAD_LOW_AHEAD_DZ_MAX) return true;
        return ahead <= (t <= 4 ? OVERHEAD_AHEAD_EARLY : OVERHEAD_AHEAD)
          && dz <= (ahead > OVERHEAD_NEAR ? farTop(t) : OVERHEAD_DZ_MAX);
      }
      return -ahead <= OVERHEAD_BEHIND && dz <= (-ahead <= OVERHEAD_NEAR_BEHIND ? OVERHEAD_DZ_MAX : OVERHEAD_BEHIND_DZ_MAX);
    },
    shapes: ({ t }) => {
      const low = overheadLow(t, false);
      const farLow = overheadLow(t, true);
      const cap = (max) => (t === 4 ? Math.min(max, OVERHEAD_T4_DZ_MAX) : max);
      const front = t <= 4 ? OVERHEAD_AHEAD_EARLY : OVERHEAD_AHEAD;
      return [
        { ahead: [0, Math.min(front, OVERHEAD_NEAR)], dz: [low, cap(OVERHEAD_DZ_MAX)] },
        ...(front > OVERHEAD_NEAR ? [{ ahead: [OVERHEAD_NEAR, front], dz: [farLow, cap(farTop(t))] }] : []),
        ...(t > 4 ? [{ ahead: [OVERHEAD_NEAR, OVERHEAD_LOW_AHEAD], dz: [farLow, OVERHEAD_LOW_AHEAD_DZ_MAX] }] : []),
        { ahead: [-OVERHEAD_NEAR_BEHIND, 0], dz: [low, cap(OVERHEAD_DZ_MAX)] },
        { ahead: [-OVERHEAD_BEHIND, -OVERHEAD_NEAR_BEHIND], dz: [low, cap(OVERHEAD_BEHIND_DZ_MAX)] },
      ];
    },
  },
  bicycle: {
    note: 'the bicycle kick: a ball some way off to either side',
    fits: ({ dx, dz }) => abs(dx) >= BICYCLE_DX_MIN && abs(dx) <= HIT_DX && dz >= HIT_DZ_MIN && dz <= BICYCLE_DZ_MAX,
    shapes: () => [
      { ahead: [-HIT_DX, -BICYCLE_DX_MIN], dz: [HIT_DZ_MIN, BICYCLE_DZ_MAX] },
      { ahead: [BICYCLE_DX_MIN, HIT_DX], dz: [HIT_DZ_MIN, BICYCLE_DZ_MAX] },
    ],
  },
  volleyShotAir: {
    note: 'the volley shot in the air: high, and behind him too',
    fits: ({ dx, dz }) => abs(dx) <= AIR_VOLLEY_DX && dz >= HIT_DZ_MIN && dz <= AIR_VOLLEY_DZ_MAX,
    shapes: () => either(AIR_VOLLEY_DX, [HIT_DZ_MIN, AIR_VOLLEY_DZ_MAX]),
  },
  // ctx.backward: diving the other way from the way he faces; ctx.rising: not coming down yet.
  dive: {
    note: 'a dive; diving backwards it meets a ball well ahead of where he faces',
    fits: ({ dx, ahead, dz }, { backward, rising = false }) => (backward
      ? ahead >= 0 && ahead <= BACK_DIVE_AHEAD && dz >= DIVE_DZ_MIN && dz <= BACK_DIVE_DZ_MAX
      : (abs(dx) <= DIVE_DX && dz >= DIVE_DZ_MIN && dz <= DIVE_DZ_MAX) || (rising && abs(dx) <= DIVE_FAR_DX && abs(dz) <= DIVE_FAR_DZ)),
    shapes: ({ backward, rising = false }) => (backward
      ? [{ ahead: [0, BACK_DIVE_AHEAD], dz: [DIVE_DZ_MIN, BACK_DIVE_DZ_MAX] }]
      : [...either(DIVE_DX, [DIVE_DZ_MIN, DIVE_DZ_MAX]), ...(rising ? either(DIVE_FAR_DX, [-DIVE_FAR_DZ, DIVE_FAR_DZ]) : [])]),
  },
  // ctx.kind: the kick (volley, volleyShot, overheadShot); ctx.t: its tick.
  strike: {
    note: 'a kick from the ground, until it meets the ball',
    fits: ({ dx, ahead, dz }, { kind, t }) => {
      const reach = STRIKES[kind];
      if (t < reach.aheadFrom && ahead > STRIKE_NEAR) return false;
      return abs(dx) <= (t >= reach.farFrom ? reach.farDx : reach.dx) && dz >= reach.minZ && dz <= reach.maxZ;
    },
    shapes: ({ kind, t }) => {
      const reach = STRIKES[kind];
      const d = t >= reach.farFrom ? reach.farDx : reach.dx;
      return [{ ahead: [-d, t < reach.aheadFrom ? Math.min(STRIKE_NEAR, d) : d], dz: [reach.minZ, reach.maxZ] }];
    },
  },
  // ctx.rising: the ball; ctx.pushing: on the push itself. z here: where the ball moves next.
  body: {
    note: 'lying and pushing along he knocks the ball on',
    fits: ({ ahead, z }, ctx) => abs(ahead) <= BODY_DX && z <= (ahead < 0 ? Math.min(BODY_Z.behind, bodyZ(ctx)) : bodyZ(ctx)),
    shapes: (ctx) => [
      { ahead: [-BODY_DX, 0], z: [-Infinity, Math.min(BODY_Z.behind, bodyZ(ctx))] },
      { ahead: [0, BODY_DX], z: [-Infinity, bodyZ(ctx)] },
    ],
  },
  keepUp: {
    note: 'A keeping the ball up, as it comes down low enough (it must be falling)',
    fits: ({ dx, z }) => abs(dx) <= KEEP_UP_DX && z <= KEEP_UP_Z,
    shapes: () => [{ ahead: [-KEEP_UP_DX, KEEP_UP_DX], z: [-Infinity, KEEP_UP_Z] }],
  },
  // z here: where the ball moves next.
  swing: {
    note: 'A without the ball swings at a low one, also well ahead',
    fits: ({ ahead, z }) => ahead >= -SWING_BEHIND && ahead <= SWING_AHEAD && z <= SWING_Z,
    shapes: () => [{ ahead: [-SWING_BEHIND, SWING_AHEAD], z: [-Infinity, SWING_Z] }],
  },
  header: {
    note: 'A heading up a ball that has come down to him (it must be falling)',
    fits: ({ dx, z }) => abs(dx) <= KEEP_UP_DX && z <= HEADER_Z,
    shapes: () => [{ ahead: [-KEEP_UP_DX, KEEP_UP_DX], z: [-Infinity, HEADER_Z] }],
  },
  keepUpChoice: {
    note: 'A goes for keeping it up at a ball in the air above him (unless it is to be volleyed)',
    fits: ({ dx, z }) => z >= 1 && abs(dx) <= KEEP_UP_DX,
    shapes: () => [{ ahead: [-KEEP_UP_DX, KEEP_UP_DX], z: [1, Infinity] }],
  },
  juggle: {
    note: 'running under a falling ball knocks it up again (judged before either moves)',
    fits: ({ dx, ahead, z }) => z >= 1 && ((z <= JUGGLE_MAX_Z && abs(dx) <= JUGGLE_DX) || (z <= JUGGLE_LOW_Z && ahead >= 0 && ahead <= JUGGLE_LOW_AHEAD)),
    shapes: () => [{ ahead: [-JUGGLE_DX, JUGGLE_DX], z: [1, JUGGLE_MAX_Z] }, { ahead: [0, JUGGLE_LOW_AHEAD], z: [1, JUGGLE_LOW_Z] }],
  },
  carry: {
    note: 'a ball in flight met in the air goes with him (judged before either moves)',
    fits: ({ ahead, dz, z }) => z >= 1 && ahead >= -CARRY_BEHIND && ahead <= CARRY_AHEAD && dz >= CARRY_DZ_MIN,
    shapes: () => [{ ahead: [-CARRY_BEHIND, CARRY_AHEAD], dz: [CARRY_DZ_MIN, Infinity], z: [1, Infinity] }],
  },
  // ctx.air: in the air (from where he is) or on the ground (whole pixels, before either moved).
  take: {
    note: 'how far to the side the ball is taken (how high: practice.js, by how it comes)',
    fits: ({ dx }, { air }) => abs(dx) <= (air ? CAPTURE_DX : GROUND_CAPTURE_DX),
    shapes: ({ air }) => [{ ahead: [-(air ? CAPTURE_DX : GROUND_CAPTURE_DX), air ? CAPTURE_DX : GROUND_CAPTURE_DX] }],
  },
  // ctx.trapping: already trapping it (then no limit).
  trap: {
    note: 'trapping a ball coming down at his feet (judged before either moves)',
    fits: ({ dx, z }, { trapping }) => trapping || (z >= 1 && z <= TRAP_MAX_Z && abs(dx) <= TRAP_DX),
    shapes: ({ trapping }) => [trapping ? {} : { ahead: [-TRAP_DX, TRAP_DX], z: [1, TRAP_MAX_Z] }],
  },
  // rel.dz here: the ball's (lying) height from him, minus his height.
  mount: {
    note: 'dropping onto a ball lying below lands on it',
    fits: ({ dx, dz }) => abs(dx) <= MOUNT_DX && dz < 0 && dz > -MOUNT_Z,
    shapes: () => either(MOUNT_DX, [-MOUNT_Z, 0]),
  },
};

// Where the ball is from the player, for the rules; the options give other positions (a reach
// judged from where either was before they moved).
export function relation(p, b, { x = p.x, z = p.z, ballX = b.x, ballZ = b.z } = {}) {
  const dx = ballX - x;
  return { dx, ahead: p.facing === 'left' ? -dx : dx, dz: ballZ - z, z: ballZ };
}
