// Where he meets the ball (js/game/reach.js): the edges of the boxes, and what the inspector draws of
// them agreeing with what they decide. That they are the original's is checked by its RAM dumps
// (tools/compare_sim.mjs).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOXES, KICK_BOXES, boxOf, inBox, reachOf } from '../js/game/reach.js';
import { STATES, createPlayer } from '../js/game/player.js';

const player = (facing) => ({ ...createPlayer(100.5), z: 40.25, facing });
// The ball's foot so many whole px ahead of him and up.
const ballAt = (p, ahead, dz) => ({ x: 100.75 + (p.facing === 'left' ? -ahead : ahead), z: 40.5 + dz, under: 0 });

// [box, ahead, up, met or not]
const EDGES = [
  ['body', 15, 0, true], ['body', 16, 0, false], ['body', -15, 31, true], ['body', 0, 32, false], ['body', 0, -15, true], ['body', 0, -16, false],
  ['jump', 0, -14, true], ['jump', 0, -15, false],
  ['overhead', 23, 11, true], ['overhead', 24, 11, false], ['overhead', -15, 11, true], ['overhead', 0, 12, false],
  ['swing', 23, 0, true], ['swing', 24, 0, false], ['volley', 19, 31, true], ['volley', -12, 31, false],
];
for (const [name, ahead, dz, met] of EDGES) {
  test(`${name}: a ball ${ahead} px ahead, ${dz} px up is ${met ? 'met' : 'missed'}`, () => {
    for (const facing of ['left', 'right']) {
      const p = player(facing);
      assert.equal(inBox(p, ballAt(p, ahead, dz), name), met, facing);
    }
  });
}

test('every box has a note, and every kick one of them on each tick', () => {
  for (const [name, { note }] of Object.entries(BOXES)) assert.ok(note, name);
  for (const [state, boxes] of Object.entries(KICK_BOXES)) {
    assert.ok(STATES[state], state);
    for (const [, name] of boxes) assert.ok(name === null || BOXES[name], `${state}: ${name}`);
  }
  for (const state of Object.keys(STATES)) {
    const name = boxOf({ ...createPlayer(0), state, t: 5 });
    assert.ok(name === null || BOXES[name], `${state}: ${name}`);
  }
});

test('what is drawn of a box is what it decides', () => {
  for (const name of Object.keys(BOXES)) {
    const { ahead: [near, far], dz: [low, high] } = reachOf(name);
    for (const facing of ['left', 'right']) {
      const p = player(facing);
      for (let ahead = -40; ahead <= 40; ahead++) {
        for (let dz = -30; dz <= 45; dz++) {
          const drawn = ahead >= near && ahead <= far && dz >= low && dz <= high;
          assert.equal(inBox(p, ballAt(p, ahead, dz), name), drawn, `${name}, ${facing}, ${ahead} ahead, ${dz} up`);
        }
      }
    }
  }
});
