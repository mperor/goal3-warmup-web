# Differences from the original

Where the game is known to do something the original does not, how it was found and how to see
it again. Each has a plan in `tools/simulate.py`: `py tools/simulate.py <plan>` plays it on the
original (Mesen and a ROM dump needed, see the README), `node tools/compare_sim.mjs <plan>` shows
where the game first goes its own way.

A plan's frames count from the first frame of the ball-practice screen. The original reads the
pad on frames 1, 4, 7, ... of it, the tests (`tests/harness.mjs`) on frames 0, 3, 6, ..., so the
same plan meets the ticks a frame apart; `compare_sim` feeds the game the original's ticks, so
what it reports is a real difference.

## Open

| Plan | What happens | The original | The game |
|------|--------------|--------------|----------|
| `random-6` (frame 130), `random-11` (frame 469) | Lifting the ball out of a trap, and after | turns back the other way during the lift | keeps facing the ball |
| `trap-ab` (frame 136) | Turning round at the left wall at the end of a run | the running pose one frame longer | standing |
| — | Left and right held together (a keyboard can, a pad cannot) | slows down (−2.48 px/tick from −3.5) | no direction: runs on |
| — | The overhead kick's reach: a hit recorded 12.3 px ahead and 11.2 px up | (a hit, as recorded) | outside the narrower reach found later with the airhit-* plans (`OVERHEAD_FAR_DZ_MAX` in reach.js); a todo test in `tests/reach.test.mjs` |

## Settled

| Plan | What happens | Now as the original |
|------|--------------|---------------------|
| `trap-ab` (frame 165) | A+B with the way he faces while trapping a ball at the thigh | the trap ends with the ball at his feet and he flicks it, staying down (the game used to jump, leaving the trap flag set in the air with the ball on his head) |
| `random-6` (frame 124), `random-11` (frame 178) | A+B with no direction while trapping, at the thigh or the foot | he lifts it from where it is: it goes on by itself a tick, then up (the game used to jump) |
| `dive-high-ball-far`, `dive-let-go`, `dive-held-on`, `dive-under-high-ball` | B with the way he faces and no ball | he dives if that direction is still held as the kick goes (the tick after B), whatever the ball: high, far or right above him; let go before, he kicks (the game used to read the direction when B was pressed, and never dived at a ball high enough to volley) |
| `pass-up-let-go` | A with the ball and Up or Down | Up or Down is read as the kick goes, not when A was pressed (the game used to lob after Up was let go) |
| `trap-ab` (frame 163), `airhit-3-86`, `airhit-15-86`, `ball-left--ab` | A falling ball trapped while he stands | it goes 0.5 px/tick to the right if it was ahead of him, to the left if behind, whichever way he faced (the game used to pull it the wrong way for most) |
| `pass-turned`, `pass-late-down`, `shot-late-down` | A direction, Up or Down pressed after A or B, before the ball leaves the foot | what is held as the ball goes decides: a pass the other way, a pass or a shot into the depth (the game used to read them as the kick started) |
| `ball-walk-left-d-b` (frame 205) | A ball coming down just faster than 2 px/tick | it bounces, though with no speed up left, and falls once more; at 2 px/tick or less it settles (the game used to settle it a little too early) |
| `shot-curve-let-go`, `shot-curve-again`, `shot-curve-turned` | Up or Down while a shot flies | steers any shot, from the ground or the air, into the depth: 0.5 px/tick more each tick held, up to -3.5 or 4, until it stops hanging or meets a wall (the game used to curve only a shot with his own ball, for a fixed time, held or not) |
