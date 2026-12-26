// Where the player meets the ball: the original's boxes, read off its code and checked against every
// contact in the RAM dumps of tools/simulate.py.
//
// The original judges a contact at the end of a tick, after both have moved, in whole pixels, by what
// each is doing then; what comes of it shows on the next tick (js/game/practice.js).
//
// A box: how far it goes behind him and ahead of him (by the way he faces), up from his feet and down
// below them (a negative `down`: it only starts so far above them). The ball is BALL_HALF either way
// from its middle and BALL_HEIGHT high.

import { STATES } from './player.js';

const BALL_HALF = 8;
const BALL_HEIGHT = 16;

export const BOXES = {
  body: { note: 'standing, walking, running, getting up', behind: 8, ahead: 8, up: 32, down: 0 },
  jump: { note: 'in a jump, but for a kick', behind: 8, ahead: 8, up: 32, down: -1 },
  volleyBack: { note: 'a volley, the leg drawn back', behind: 12, ahead: 4, up: 32, down: -24 },
  volley: { note: 'a volley, the leg out', behind: 4, ahead: 12, up: 32, down: -24 },
  overheadBack: { note: 'an overhead kick, the leg drawn back', behind: 12, ahead: 2, up: 12, down: -4 },
  overheadUp: { note: 'an overhead kick, the leg coming up', behind: 8, ahead: 2, up: 12, down: -4 },
  overhead: { note: 'an overhead kick, the leg out', behind: 8, ahead: 16, up: 12, down: -4 },
  foot: { note: 'keeping the ball up, a swing before the leg is out', behind: 8, ahead: 8, up: 12, down: 0 },
  swing: { note: 'a swing at a ball that is not his, the leg out', behind: 8, ahead: 16, up: 12, down: 0 },
  head: { note: 'the header', behind: 8, ahead: 8, up: 32, down: -24 },
  bicycleBack: { note: 'the bicycle kick, before the turn', behind: 8, ahead: 8, up: 24, down: -16 },
  bicycle: { note: 'the bicycle kick, turning', behind: 0, ahead: 16, up: 24, down: -16 },
  bicycleOver: { note: 'the bicycle kick, over his head', behind: 8, ahead: 8, up: 32, down: -16 },
  bicycleDown: { note: 'the bicycle kick, coming down from it', behind: 16, ahead: 8, up: 24, down: -16 },
  bicycleLate: { note: 'the bicycle kick, at the end', behind: 16, ahead: 0, up: 24, down: -16 },
  dive: { note: 'a dive, going up', behind: 4, ahead: 18, up: 20, down: -12 },
  low: { note: 'a dive, coming down; pushing himself along', behind: 0, ahead: 16, up: 12, down: 0 },
  lying: { note: 'lying, or rolling into the depth', behind: 16, ahead: 16, up: 16, down: 0 },
};

// The box of each kick, by its tick: [from this tick on, the box]. The others, and those at his own
// ball, meet nothing.
const VOLLEY = [[1, 'volleyBack'], [4, 'volley']];
const AIR_VOLLEY = [[2, 'volleyBack'], [9, 'volley']];
const KEEP_UP = [[1, 'foot'], [5, null]];
export const KICK_BOXES = {
  groundVolley: VOLLEY,
  volleyShot: VOLLEY,
  groundOverhead: [[1, 'overheadBack'], [4, 'overheadUp'], [5, 'overhead']],
  swing: [[1, 'foot'], [5, 'swing']],
  keepUp: KEEP_UP,
  keepUpBehind: KEEP_UP,
  header: [[4, 'head'], [6, null]],
  volley: AIR_VOLLEY,
  volleyShotAir: AIR_VOLLEY,
  overhead: [[3, 'overheadBack'], [6, 'overheadUp'], [7, 'overhead']],
  bicycle: [[3, 'bicycleBack'], [7, 'bicycle'], [8, 'bicycleOver'], [10, 'bicycleDown'], [12, 'bicycleLate'], [13, null]],
};
const OTHER_BOXES = { jump: 'jump', fall: 'jump', lie: 'lying', roll: 'lying', push: 'low' };
// States with none of these, in which he meets nothing.
const NOTHING = ['trap', 'juggle', 'feint', 'flick', 'lift'];

// The name of the player's box at the end of a tick, or null when he meets nothing.
export function boxOf({ state, t, fresh, vz }) {
  if (KICK_BOXES[state]) return KICK_BOXES[state].reduce((name, [from, box]) => (t >= from ? box : name), null);
  if (state === 'dive') return vz >= 0 ? 'dive' : 'low';
  if (STATES[state].ball || (NOTHING.includes(state) && !fresh)) return null;
  return OTHER_BOXES[state] ?? 'body';
}

// Where the ball is from the player, in whole pixels: ahead of him (behind: below 0) and up. A ball
// that has just come down is still a little below the ground there.
export function relation(p, b) {
  const dx = Math.floor(b.x) - Math.floor(p.x);
  return { dx, dz: Math.floor(b.z) - b.under - Math.floor(p.z) };
}

export function inBox(p, b, name) {
  const box = BOXES[name];
  const { dx, dz } = relation(p, b);
  // The way he faces, straight above counts as to his right.
  const right = p.facing === 'left' ? box.behind : box.ahead;
  const left = p.facing === 'left' ? box.ahead : box.behind;
  return (dx >= 0 ? dx < BALL_HALF + right : -dx < BALL_HALF + left)
    && (dz > 0 ? dz < box.up : -dz < BALL_HEIGHT + box.down);
}

// Where the middle of the ball's foot has to be for it, from the player: { ahead: [min, max], dz:
// [min, max] } in whole pixels, both included (for the inspector to draw; tests/reach.test.mjs
// checks that it says the same as inBox).
export function reachOf(name) {
  const { behind, ahead, up, down } = BOXES[name];
  return { ahead: [1 - BALL_HALF - behind, BALL_HALF + ahead - 1], dz: [Math.min(1, 1 - BALL_HEIGHT - down), up - 1] };
}
