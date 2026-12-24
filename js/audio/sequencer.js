import { CPU_HZ, FRAME_CYCLES, createApu } from './apu.js';

// Plays the captured register writes through the APU, one frame of writes per NES frame: the
// song (intro once, then the loop) and sound effects. Like the game's sound engine (measured with
// effects started at different places in the song, tools/capture_audio.py):
// - an effect takes a channel from the music while it plays on it, a newer one from an older one;
// - pulse 2 goes back to the melody's note as it is by then;
// - the drum that slides pulse 2 down over a noise burst is left out whole when an effect has
//   either already; a new note due after it starts in its place;
// - each effect cuts off the sample playing;
// - a bounce, a landing or a touch does not sound over a shot.
const CHANNEL_REGS = { p1: [0, 1, 2, 3], p2: [4, 5, 6, 7], tri: [8, 9, 10, 11], noise: [12, 13, 14, 15], dmc: [16, 17, 18, 19] };
const ENABLE_BITS = { p1: 1, p2: 2, tri: 4, noise: 8, dmc: 16 };
const CHANNEL_OF = [];
Object.entries(CHANNEL_REGS).forEach(([ch, regs]) => regs.forEach((r) => (CHANNEL_OF[r] = ch)));

// What does not sound while an effect plays (other pairs were not tried).
const DROPPED_DURING = { shot: ['bounce', 'land', 'touch'] };

const SUBSTEPS = 4; // averaged per output sample against aliasing
const DC_BLOCK = 0.995;

// Base64 frames (a count, then register/value pairs) to [[reg, value], ...] per frame.
export function decodeFrames(base64) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const frames = [];
  for (let i = 0; i < bytes.length;) {
    const n = bytes[i++];
    const frame = [];
    for (let k = 0; k < n; k++, i += 2) frame.push([bytes[i], bytes[i + 1]]);
    frames.push(frame);
  }
  return frames;
}

// Marks the writes of the pulse 2 drum in the song: it slides down for DRUM_SLIDE frames, then the melody's
// note is written back, and its noise dies away over a few more. Per frame: [reg, value, part], part
// 'start' (its first frame), 'drum', 'back' (the note written back) or none.
const DRUM_SLIDE = 3;
const DRUM_NOISE = 5;
function markDrums(song) {
  const marked = song.map((writes) => writes.map(([reg, value]) => [reg, value, null]));
  const on = (i, ch) => (marked[i] ?? []).filter(([reg]) => CHANNEL_OF[reg] === ch);
  marked.forEach((writes, i) => {
    const p2 = on(i, 'p2');
    if (!(p2.length > 2 && p2[0][0] === 4 && p2[1][0] === 4 && p2[2][0] === 5)) return;
    for (const w of [...p2, ...on(i, 'noise')]) w[2] = 'start';
    for (let k = 1; k < DRUM_SLIDE; k++) on(i + k, 'p2').forEach((w) => (w[2] = 'drum'));
    on(i + DRUM_SLIDE, 'p2').slice(0, 4).forEach((w) => (w[2] = 'back'));
    for (let k = 1; k <= DRUM_NOISE; k++) {
      const tail = on(i + k, 'noise');
      if (tail.some(([reg]) => reg === 0x0e)) break; // the next beat
      tail.forEach((w) => (w[2] = 'drum'));
    }
  });
  return marked;
}

// data: { intro, loop: frames; sfx: { name: { channels, frames } }; samples: { address: Uint8Array } }
// apu: the sound chip to play on (tests give their own, to see what is written to it).
export function createSequencer(data, sampleRate, apu = null) {
  const memory = new Uint8Array(0x10000);
  Object.entries(data.samples).forEach(([address, bytes]) => memory.set(bytes, Number(address)));
  apu ??= createApu((address) => memory[address]);
  const song = markDrums([...data.intro, ...data.loop]);
  const melody = [0, 8, 0, 0]; // pulse 2 as the melody has it, whoever has the channel
  let drumLeftOut = false;
  let cutSample = false;
  let shadowEnable = 0;
  const owner = {}; // channel -> playing effect
  const effects = [];
  let position = 0;
  let playing = false;
  const cyclesPerSample = CPU_HZ / sampleRate;
  let untilFrame = 0;
  let last = 0;
  let filtered = 0;

  const maskOf = (channels) => [...channels].reduce((m, ch) => m | ENABLE_BITS[ch], 0);
  const effectMask = () => effects.reduce((m, e) => m | maskOf(e.held), 0);

  function musicWrite(reg, value, part) {
    if (reg === 0x15) {
      shadowEnable = value;
      apu.enable(0x1f & ~effectMask(), value);
      return;
    }
    const ch = CHANNEL_OF[reg];
    if (ch === 'p2' && (part === null || part === 'back')) melody[reg - 4] = value;
    if (!owner[ch] && !(part && drumLeftOut)) apu.write(reg, value);
  }

  // The note that would be written back after the drum starting now, if it is a new one.
  function noteAfterDrum() {
    const back = song[(position + DRUM_SLIDE) % song.length].filter(([, , part]) => part === 'back');
    const note = back.filter(([reg]) => reg === 6 || reg === 7);
    if (note.every(([reg, value]) => melody[reg - 4] === value)) return;
    note.forEach(([reg, value]) => {
      melody[reg - 4] = value;
      if (!owner.p2) apu.write(reg, value);
    });
  }

  // An effect holds a channel from its first to its last write to it.
  function take(effect, ch) {
    owner[ch]?.held.delete(ch);
    owner[ch] = effect;
    effect.held.add(ch);
  }

  // The music gets the channel back on the frame after: pulse 2 with the melody's note, the others as they are,
  // for the music's next writes to take over.
  function giveBack(effect, ch) {
    effect.held.delete(ch);
    delete owner[ch];
    apu.enable(ENABLE_BITS[ch], playing ? shadowEnable : 0);
    if (ch === 'p2' && playing) melody.forEach((value, i) => apu.write(4 + i, value));
  }

  function frame() {
    for (const effect of [...effects]) {
      [...effect.held].forEach((ch) => effect.spans[ch][1] < effect.position && giveBack(effect, ch));
      if (effect.position >= effect.frames.length) effects.splice(effects.indexOf(effect), 1);
    }
    const held = Boolean(owner.p2 || owner.noise);
    // A channel an effect starts on this frame is its before the music writes to it.
    for (const effect of effects) {
      Object.entries(effect.spans).forEach(([ch, [first]]) => first === effect.position && take(effect, ch));
      if (effect.position === 0) cutSample = true;
    }
    if (cutSample) apu.enable(ENABLE_BITS.dmc, 0);
    cutSample = false;
    if (playing) {
      const drum = song[position].some(([, , part]) => part === 'start');
      if (drum) drumLeftOut = held;
      song[position].forEach(([reg, value, part]) => musicWrite(reg, value, part));
      if (drum && drumLeftOut) noteAfterDrum();
      position = position + 1 < song.length ? position + 1 : data.intro.length;
    }
    for (const effect of effects) {
      const at = effect.position;
      effect.frames[at].forEach(([reg, value]) => {
        // Its channel switches are for the channels it still has to play on, that no other has.
        if (reg === 0x15) apu.enable(maskOf(Object.keys(effect.spans).filter((ch) => effect.spans[ch][1] >= at && (!owner[ch] || owner[ch] === effect))), value);
        else if (owner[CHANNEL_OF[reg]] === effect) apu.write(reg, value);
      });
      effect.position += 1;
    }
  }

  // Per channel, the first and the last frame of an effect that writes to it.
  function spansOf(sfx) {
    const spans = {};
    sfx.frames.forEach((writes, i) => writes.forEach(([reg]) => {
      const ch = CHANNEL_OF[reg];
      if (!ch || !sfx.channels.includes(ch)) return;
      spans[ch] = spans[ch] ? [spans[ch][0], i] : [i, i];
    }));
    return spans;
  }

  return {
    playMusic() {
      if (playing) return;
      playing = true;
      position = 0;
    },
    stopMusic() {
      playing = false;
      apu.enable(0x1f & ~effectMask(), 0);
    },
    playEffect(name) {
      const sfx = data.sfx[name];
      if (!sfx) return;
      if (effects.some((e) => DROPPED_DURING[e.name]?.includes(name))) {
        cutSample = true;
        return;
      }
      effects.push({ name, spans: spansOf(sfx), held: new Set(), frames: sfx.frames, position: 0 });
    },
    render(out) {
      for (let i = 0; i < out.length; i++) {
        if (untilFrame <= 0) {
          frame();
          untilFrame += FRAME_CYCLES;
        }
        let sum = 0;
        for (let k = 0; k < SUBSTEPS; k++) {
          apu.clock(cyclesPerSample / SUBSTEPS);
          sum += apu.output();
        }
        untilFrame -= cyclesPerSample;
        const x = sum / SUBSTEPS;
        filtered = x - last + DC_BLOCK * filtered;
        last = x;
        out[i] = filtered;
      }
    },
  };
}
