// Sound effects over the music (js/audio/sequencer.js): what is written to the sound chip, frame by
// frame, against what the original writes (logged with tools/capture_audio.py). Frames are the
// log's: the song starts at 849.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CPU_HZ, FRAME_CYCLES } from '../js/audio/apu.js';
import { SOUND_DATA } from '../js/audio/sound-data.js';
import { createSequencer } from '../js/audio/sequencer.js';
import { decode } from '../js/audio/sound.js';

const START = 849;
const data = decode(SOUND_DATA);

// Plays the song up to `last` with effects started at { frame: name }; returns the writes per frame.
function play(last, effects = {}) {
  const frames = {};
  let now = [];
  const apu = {
    write: (reg, value) => now.push([reg, value]),
    enable: (mask, value) => { if (mask === 0x10 && !(value & 0x10)) now.push(['cut']); },
    clock() {},
    output: () => 0,
  };
  // One sample a frame.
  const sequencer = createSequencer(data, CPU_HZ / FRAME_CYCLES, apu);
  sequencer.playMusic();
  for (let f = START; f <= last; f++) {
    if (effects[f]) sequencer.playEffect(effects[f]);
    now = [];
    sequencer.render(new Float32Array(1));
    frames[f] = now;
  }
  return frames;
}

const on = (writes, first) => writes.filter(([reg]) => reg >= first && reg < first + 4)
  .map(([reg, value]) => `${reg.toString(16)}:${value.toString(16).padStart(2, '0')}`).join(' ');
const pulse2 = (writes) => on(writes, 4);
const noise = (writes) => on(writes, 12);

test('after an effect pulse 2 plays the note the melody has by then', () => {
  assert.equal(pulse2(play(1309, { 1300: 'jump' })[1309]), '4:b1 5:08 6:e5 7:00 4:b1');
  assert.equal(pulse2(play(1333, { 1324: 'jump' })[1333]), '4:b7 5:08 6:aa 7:00 6:aa 4:b7');
  assert.equal(pulse2(play(1194, { 1185: 'jump' })[1194]).slice(0, 9), pulse2(play(1194, { 1186: 'bounce' })[1194]).slice(0, 9));
});

test('the drum on pulse 2 and noise is left out whole while an effect has either', () => {
  assert.equal(noise(play(1326)[1326]), 'c:30 e:46 e:46 f:00 c:37');
  assert.equal(noise(play(1326, { 1324: 'jump' })[1326]), '');
  const kick = play(1058, { 1051: 'kick' });
  for (const f of [1055, 1056, 1057]) assert.equal(pulse2(kick[f]), '', `frame ${f}`);
});

test('a shot leaves pulse 2 to the melody', () => {
  const [plain, shot] = [play(1054), play(1054, { 1021: 'shot' })];
  for (let f = 1021; f <= 1054; f++) assert.equal(pulse2(shot[f]), pulse2(plain[f]), `frame ${f}`);
});

test('a bounce during a shot does not sound, a jump does', () => {
  const plain = play(1110, { 1021: 'shot' });
  assert.equal(noise(play(1110, { 1021: 'shot', 1108: 'bounce' })[1109]), noise(plain[1109]));
  assert.match(pulse2(play(1110, { 1021: 'shot', 1045: 'jump' })[1046]), /^4:f0 4:f0 5:8b/);
});

test('an effect cuts off the sample playing', () => {
  assert.ok(play(1117, { 1117: 'bounce' })[1117].some(([what]) => what === 'cut'));
});

test('once the effects are over the music goes on as without them', () => {
  const plain = play(2200);
  const busy = play(2200, { 1015: 'kick', 1117: 'bounce', 1300: 'jump', 1348: 'land', 1400: 'shot', 1500: 'touch', 1550: 'trick', 1600: 'dribble', 1650: 'mount', 1750: 'bounce' });
  for (let f = 1900; f <= 2200; f++) assert.deepEqual(busy[f], plain[f], `frame ${f}`);
});
