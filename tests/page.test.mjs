// What stands between the page and the game: the pacing, the keys, the sound's coming and going.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { createSound } from '../js/audio/sound.js';
import { createInput } from '../js/game/input.js';
import { createPacer } from '../js/game/loop.js';

// Game frames due at each of n display frames at hz, the times off by up to jitter ms.
function pace(hz, n, { jitter = 0, start = 0 } = {}) {
  const due = createPacer(0);
  return Array.from({ length: n }, (_, i) => due(start + ((i + 1) * 1000) / hz + (i % 2 ? jitter : -jitter)));
}
const sum = (list) => list.reduce((a, b) => a + b, 0);

test('on a 60 Hz screen every display frame is one game frame, whatever the start and small jitter', () => {
  for (const hz of [59.94, 60, 60.05]) {
    for (let start = 0; start < 17; start += 0.5) {
      const frames = pace(hz, 600, { start, jitter: 0.2 }).slice(2);
      assert.ok(frames.every((n) => n === 1), `${hz} Hz from ${start} ms`);
    }
  }
});

test('on other screens the game still runs at 60 Hz', () => {
  for (const hz of [30, 50, 75, 90, 120, 144, 165, 240]) {
    const frames = sum(pace(hz, hz * 10));
    assert.ok(Math.abs(frames - 600) <= 2, `${hz} Hz: ${frames} frames in 10 s`);
  }
});

test('after a long stop it catches up a few frames at most', () => {
  const due = createPacer(0);
  assert.equal(due(10000), 6);
  assert.equal(due(9000), 0);
});

// A keyboard: press and release send an event, and tell whether the page took it from the browser.
function keyboard() {
  const target = new EventTarget();
  const send = (type, code, mods = {}) => {
    const event = Object.assign(new Event(type, { cancelable: true }), { code, ...mods });
    Object.defineProperty(event, 'target', { value: {} });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };
  return {
    input: createInput({ target }), target,
    press: (code, mods) => send('keydown', code, mods), release: (code, mods) => send('keyup', code, mods),
  };
}

test('a tap shorter than a logic tick still reaches the next one, once', () => {
  const { input, press, release } = keyboard();
  assert.equal(press('KeyX'), true);
  release('KeyX');
  assert.equal(input.snapshot().a, true);
  assert.equal(input.snapshot().a, false);
});

test("the browser's shortcuts are left to it", () => {
  const { input, press } = keyboard();
  for (const mod of ['altKey', 'ctrlKey', 'metaKey']) assert.equal(press('ArrowLeft', { [mod]: true }), false);
  assert.equal(input.snapshot().left, false);
});

test('a key let go with a modifier down, or as the window loses focus, does not stay held', () => {
  const { input, press, release, target } = keyboard();
  press('ArrowLeft');
  assert.equal(input.snapshot().left, true);
  release('ArrowLeft', { altKey: true });
  assert.equal(input.snapshot().left, false);
  press('ArrowRight');
  target.dispatchEvent(new Event('blur'));
  assert.equal(input.snapshot().right, false);
});

afterEach(() => {
  delete globalThis.window;
  delete globalThis.AudioContext;
});

test('sound paused or interrupted is resumed; none is started by resume alone', () => {
  let context = null;
  globalThis.AudioContext = class {
    constructor() {
      context = this;
      this.state = 'running';
      this.resumed = 0;
      this.audioWorklet = { addModule: () => new Promise(() => {}) };
    }
    createGain() { return { gain: { value: 0 }, connect() {} }; }
    suspend() { this.state = 'suspended'; }
    async resume() {
      this.resumed += 1;
      this.state = 'running';
    }
  };
  globalThis.window = { AudioContext: globalThis.AudioContext, AudioWorkletNode: class {} };
  const sound = createSound();
  sound.resume();
  assert.equal(context, null);
  sound.start();
  sound.resume();
  assert.equal(context.resumed, 0, 'already running');
  sound.pause();
  sound.resume();
  assert.equal(context.resumed, 1);
  context.state = 'interrupted';
  sound.start();
  assert.equal(context.resumed, 2);
});
