// Input plans for the golden traces (tests/golden.test.mjs): one situation each, after the plans
// of tools/simulate.py. Frames from the first frame of the screen; the player starts at x 121
// facing right with the ball at his feet. Together they go through every sound and every
// state but the ground volley (a high ball coming in from the side, which check_replay covers).
import { doubleTap, tap } from './harness.mjs';

export const PLANS = {
  idle: [300, []],
  'walk-both-ways': [400, [[20, 80, 'R'], [120, 200, 'L'], [240, 260, 'R']]],
  'run-skid-turn': [400, [[10, 20, 'L'], ...doubleTap(60, 'L'), [72, 95, 'L'], [95, 125, 'R'], ...doubleTap(200, 'R'), [212, 260, 'R']]],
  'run-boost-wall': [420, [...doubleTap(20, 'R'), [32, 76, 'R'], ...doubleTap(80, 'R'), [92, 200, 'R']]],
  'up-down-ball': [700, [[120, 240, 'U'], [300, 420, 'D'], ...doubleTap(480, 'U'), [500, 600, 'U']]],
  feint: [300, [...doubleTap(30, 'U'), [40, 60, 'U'], ...tap(64, 'U', 4), [64, 200, 'U']]],
  'pass-and-take': [500, [...tap(30, 'A'), [200, 330, 'R']]],
  // The direction and Up or Down pressed after the button, held as the ball leaves the foot.
  'pass-turned': [200, [...tap(24, 'A'), [30, 60, 'L']]],
  'pass-late-down': [200, [...tap(24, 'A'), [34, 60, 'D']]],
  'shot-late-down': [200, [...tap(24, 'B'), [28, 36, 'U'], [38, 70, 'D']]],
  'shot-up-and-down': [600, [[20, 200, 'U'], ...tap(60, 'B'), [260, 400, 'L'], [300, 500, 'D'], ...tap(420, 'B')]],
  // On the ground after a dive: rolling into the depth, pushing along diagonally, a dive from there.
  'lie-roll': [400, [...tap(10, 'A'), [97, 106, 'R'], ...tap(100, 'B'), [130, 200, 'U'], [200, 260, 'D']]],
  'lie-diagonal': [300, [...tap(10, 'A'), [97, 106, 'R'], ...tap(100, 'B'), [130, 200, 'LU'], [200, 250, 'RD']]],
  'lie-b-163': [260, [...tap(10, 'A'), [97, 106, 'R'], ...tap(100, 'B'), ...tap(163, 'B')]],
  // B and the other direction on one tick as he gets up: he turns to it.
  'lie-lb-163': [260, [...tap(9, 'A'), [96, 105, 'R'], ...tap(99, 'B'), ...tap(162, 'LB')]],
  // A at a ball high above him, meeting it; A breaking off the volley B started.
  'kick-high-a-24': [260, [...tap(31, 'AB'), ...tap(103, 'A')]],
  'kick-b-a-3': [260, [...tap(31, 'AB'), ...tap(100, 'B'), ...tap(109, 'A')]],
  'lob-up': [300, [[10, 30, 'L'], [100, 280, 'U'], ...tap(130, 'A')]],
  // A ball trapped at the thigh, volleyed from there with B and with A.
  'trap-high-shot': [200, [...tap(31, 'AB'), [114, 123, 'R'], ...tap(129, 'B')]],
  'trap-high-pass': [200, [...tap(31, 'AB'), [114, 123, 'R'], ...tap(129, 'A')]],
  // Met high up in a jump, volleyed there with A; one at his feet with the overhead kick.
  'jump-high-kick': [260, [...tap(31, 'AB'), ...tap(78, 'AB'), ...tap(114, 'A')]],
  'jump-overhead-own': [260, [...doubleTap(20, 'R'), [32, 60, 'R'], ...tap(60, 'AB'), ...tap(72, 'B')]],
  'swing': [200, [...tap(10, 'A'), ...tap(111, 'A')]],
  'keep-up-heel': [260, [...tap(31, 'AB'), [40, 66, 'R'], ...tap(111, 'A')]],
  // The README GIF's moves: lift, keep it up twice, an overhead kick off the wall, a run and a volley.
  juggle: [800, [
    [40, 70, 'R'], ...tap(120, 'AB'), ...tap(208, 'A'), ...tap(327, 'A'), ...tap(389, 'AB'), ...tap(398, 'B'),
    [490, 530, 'R'], ...doubleTap(600, 'L'), [608, 660, 'L'], ...tap(660, 'AB'), ...tap(672, 'RB'),
  ]],
  'jump-with-ball-a': [300, [[20, 60, 'U'], ...tap(30, 'AB'), ...tap(42, 'A')]],
  'jump-with-ball-b': [300, [[20, 60, 'U'], ...tap(30, 'AB'), ...tap(42, 'B')]],
  // Up or Down in a jump with the ball: A passes into the depth, B is a volley whatever the direction.
  'jump-pass-down-right': [260, [[20, 60, 'RD'], ...tap(30, 'AB'), ...tap(42, 'A')]],
  'jump-volley-left-up': [260, [[20, 60, 'LU'], ...tap(30, 'AB'), ...tap(42, 'B')]],
  'run-left-bicycle': [320, [[5, 45, 'R'], ...doubleTap(80, 'L'), [90, 150, 'L'], ...tap(150, 'AB'), ...tap(162, 'LB')]],
  'air-kicks-without-ball': [700, [...tap(10, 'A'), ...tap(90, 'AB'), ...tap(102, 'A'), ...tap(240, 'AB'), ...tap(252, 'LB'), ...tap(390, 'AB'), ...tap(402, 'RB'), ...tap(540, 'AB'), ...tap(552, 'B')]],
  'head-ride': [260, [...tap(31, 'AB'), ...tap(96, 'AB')]],
  // A dive, pushing along on his front, a dive again; the direction held on as each B goes (as the original).
  'dive-crawl-dive': [320, [...tap(10, 'A'), [60, 70, 'L'], [100, 108, 'L'], ...tap(100, 'B'), [144, 154, 'R'], [200, 208, 'R'], ...tap(200, 'B')]],
  'mount-ride-flick': [700, [...tap(10, 'A'), [300, 390, 'R'], ...tap(330, 'AB'), ...doubleTap(420, 'R'), [432, 500, 'R'], ...tap(519, 'RAB', 6)]],
  // A+B with a direction on the tick he comes to the ball: taken, flicked.
  'mount-walk-84': [500, [...tap(10, 'A'), [300, 444, 'R'], ...tap(384, 'AB')]],
  'keep-up-behind': [260, [...tap(31, 'AB'), [45, 69, 'R'], ...tap(138, 'A')]],
  'flick': [200, [[20, 60, 'R'], ...tap(40, 'RAB')]],
  // A ball off the wall trapped at the thigh, then A+B with the way he faces: taken, flicked.
  'trap-ab': [200, [[20, 24, 'L'], [28, 32, 'L'], [32, 81, 'L'], ...tap(32, 'AB'), [37, 40, 'BL'], [84, 88, 'L'], [92, 96, 'L'], [96, 133, 'L'], [133, 137, 'R'], [141, 145, 'R'], [145, 199, 'R'], ...tap(164, 'AB'), ...tap(172, 'A')]],
  'run-juggle': [300, [...tap(31, 'AB'), [40, 50, 'L'], ...doubleTap(100, 'R'), [112, 180, 'R']]],
};
