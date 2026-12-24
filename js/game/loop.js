const FRAME_MS = 1000 / 60;
const MAX_CATCH_UP_FRAMES = 6;
// A display frame this near a whole number of game frames, or a half, counts as exactly that: on a
// 60 Hz screen the times are a little off either way, and adding them up would now and then skip a
// frame and double the next.
const SNAP = 0.05;

// Tells how many game frames are due at each display frame, for a fixed 60 Hz.
export function createPacer(start) {
  let last = start;
  let pending = 0;
  return (now) => {
    const passed = Math.max(0, now - last) / FRAME_MS;
    const near = Math.round(passed * 2) / 2;
    pending = Math.min(pending + (Math.abs(passed - near) < SNAP ? near : passed), MAX_CATCH_UP_FRAMES);
    last = now;
    const due = Math.floor(pending);
    pending -= due;
    return due;
  };
}

// Calls onFrame at a fixed 60 Hz, like the NES, independent of the display refresh rate.
export function startLoop(onFrame) {
  const framesDue = createPacer(performance.now());

  function step(now) {
    for (let due = framesDue(now); due > 0; due -= 1) onFrame();
    requestAnimationFrame(step);
  }

  requestAnimationFrame(step);
}
