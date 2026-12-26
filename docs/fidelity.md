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

None known: every plan of `tools/simulate.py` with its first 460 random ones, those of
`tests/plans.mjs` played a frame later, and every recorded scenario go as on the original, by position
and pose, and by sound in the plans whose sounds were logged. What no plan has come across yet may
still differ: of the last 200 random plans, played only once the others all went as they should, 8
found something.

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
| `lie-roll`, `lie-roll-left`, `lie-u-*` | Up or Down held after a dive | he stops and rolls into the depth, over and over while it is held (the game had neither the move nor its two poses) |
| `lie-diagonal` | A direction with Up or Down after a dive | he pushes along diagonally: sideways 0.71 of the speed (the game used to push at full speed) |
| `lie-a-*`, `lie-b-*`, `lie-ab-*`, `lie-lb-*` | A, B and A+B lying after a dive or getting up | he kicks, dives again or jumps, by the tick of the press; a press on the tick after he starts sliding or getting up is lost, as the pad is read a tick late there |
| `lie-r-142`, `lie-roll`, random plans | A ball within 24 px of him as he pushes along or rolls | he knocks it up a little and on the way he goes, every other tick (the game used to let it pass) |
| `kick-high`, `kick-high-a-*` | A at a ball high above, going straight up or down | a header, with two poses the game did not have; it sends the ball up from up to 32 px (the game used to go for keeping it up) |
| `kick-b-a-*`, `lift-a-2`, `lift-a-3` | A pressed during B's volley before it meets the ball, or during a lift | breaks it off for the kick A gives (the game used to finish it first) |
| `kick-a-b-*`, `kick-high-b-*` | B at a low ball ahead of him, or a high one | the overhead kick meets it only once the leg is out, the volley from its fourth tick on (the game used to hit it up to four ticks early) |
| `kick-high-a-36` to `-39`, `kick-high-b-36`, `-39` | A or B while trapping a ball | he passes or shoots it as it drops to his feet (the game used to go on trapping) |
| `air-a-*` | A in a jump with the ball, Up or Down held | a pass into the depth or an aimed lob as on the ground, 1 px/tick less up (the game used to pass straight on) |
| `air-b-*` | B in a jump with Up or Down held | the volley to the right whatever the direction, with the ball or without (the game used to do the overhead or the bicycle kick) |
| `head-ride` (tests/plans.mjs), `take-*`, `lie-ab-142`, random plans | A ball in flight met in a jump | goes on with him, at his feet if level with him or lower, else as high on him as it was, up to his head; it is his to kick there, and landing he traps it (the game used to catch it low ahead of him or balance it on his head only) |
| random plans | A shot that has not touched the ground yet, also off a wall | cannot be trapped, juggled or carried (the game used to trap it) |
| `airhit-*`, random plans | Trapping: the way the ball is drawn, a run out of it, a kick out of it | the ball is drawn to where he was going; a double tap starts a run with it; a kick started while it is still at his thigh volleys it |
| random plans | Kicks without the ball | A swings at a ball up to 26 px ahead; B again with a direction during the overhead kick, or after a shot, dives; with Up or Down held B does not dive |
| random plans | Presses while he lands, or in the last ticks of a move | pressed as he touches down counts for the ground; on the last tick of landing it waits until he is up; pressed and let go early in a move it is forgotten |
| random plans | A+B | jumps out of a skid too, and wins over the kick on the tick that would go; with the ball and any direction it flicks |
| random plans | The other direction during a boost | turns the boost round at once (the game used to skid) |
| random plans | A run with no direction held | goes on until the wall (the game used to end it in a skid after 15 ticks) |
| `run-juggle` (tests/plans.mjs), random plans | Juggling on the run | as he slows to a walk the ball stays with him; it cannot be trapped until it could be knocked up again; knocked up on the tick he would skid, he runs on |
| `airhit-0-*` | The overhead kick's reach over 11 px ahead | highest, 11.25 px up, with the leg right up, ticks 7 to 10: this settles the recorded hit 12.3 px ahead and 11.2 px up, which disagreed with the plans |
| `ball-walk-left-d-b` | The original's fractions of a pixel | a bounce rounds half up; a ball turns at a wall before it bounces; speeds with Up or Down are cut by shifts; riding the ball and taking it keep both fractions |
| `tests/audio.test.mjs` | Sound effects over the music | pulse 2 goes back to the note the melody has by then (the game used to play one fixed note after every bounce and jump); a drum an effect gets in the way of is left out whole; a shot leaves pulse 2 to the melody; an effect cuts off the sample playing; a bounce, a landing or a touch is not heard over a shot |
| `tests/interaction.test.mjs`, every plan | Which sounds, and when | logged over all the plans: a touch as the ball meets his foot, thigh, head or body (a tick before it shows), a trick as he starts a flick or stops in a feint, a sound of its own for dropping onto the ball, a last bounce as the ball settles, two taps every 8 ticks as he runs with it; taking the ball is silent (the game used to have none of the first three, played the taps when he took the ball and a kick for keeping it up) |
| `random-53` (frame 1669) | Dropping onto the ball fast | he lands on it from less than 15 px up (the game used to miss at 14) |
| `lob-*`, `ball-walk-left-u-a`, `up-down-ball-kick` | A pass aimed at the far side | its direction from the original's table of 32 angles and its time in flight by the original's steps, read off its code (the game used to aim exactly, a pixel or two apart at the end of a long one) |
| `mount-walk-84` | A+B with a direction on the tick he comes to a ball | he takes it and flicks it (the game used to jump with it) |
| `lie-lb-163`, `random-35`, `random-50`, `random-51` | A direction pressed on the same tick as A or B as he lands or ends a move | he turns; with A+B he does not (the game had it the other way round) |
| `random-8`, `random-11`, `random-6` | Which way he faces after dropping onto the ball, for A+B in the air and lifting out of a trap | the way held; the way held until then; the way he was going into the trap (the game used to leave him as he was) |
| `random-9`, `random-27`, `random-43` | A let go early, in the last ticks of an overhead kick or sliding | still kicks (the game used to forget it, or push along if a direction was held) |
| `air-a-*`, `trap-ab` (frame 136), `random-1` | Poses: a kick in a jump, the start of a skid, a run out of a trap, stopped by a wall in a boost | the leg goes out and back a tick later; the running pose is held; the running pose at once; the walk starts half a step later |
| every plan | The player as a whole | the original's own machine, read off its code: the pad is read into a state he is to go into, which breaks off the present one only by its priority; a state begun by the end of another shows a tick later, and what is asked for on that tick waits one more. This settles the last differences in timing: kicks a tick late, boosts and skids at a wall, presses as he lands |
| every plan | Where he meets the ball | the original's boxes, in whole pixels, judged at the end of the tick; what comes of it shows on the next (the limits used to be fitted to measured hits and misses) |
| `both-ways-*` | Left and right, or up and down, held together (a keyboard can, a pad cannot) | counts as Up alone (the game used to take it for no direction) |
| `random-4` (frame 1711) | Two directions pressed at once, then one of them again | a double tap only if that one was pressed the time before too |
| `random-3`, `random-44` | A ball turning at the left wall | thrown up again on every tick it is still past the wall, as at the right one |
| `random-17`, `random-36` | A shot right at the wall | the head start of its first tick comes after the wall is judged, so it goes further past it |
| `random-21` (frame 379) | The ball he juggles coming down as he lets go of it | it does not bounce until the tick after next |
| `mount-walk-84` | A flick | the ball slows down in going up from its second tick on |
| `tools/export_trace.py` | The state of a tick | read a frame later than its input, when all of it has been written (some differences were the exporter's) |
| `random-79`, `random-68` | B with a ball trapped at the thigh; A in a jump with one high above him | the volley goes on its second tick; he goes up with the ball and kicks it on the ninth |
| `random-128`, `random-150` | Jumping off the ball | it stays his for a tick or two more, so A kicks it off with him |
| `random-118`, `random-156` | A ball juggled or tossed up past a wall | goes on with him: the wall does not turn it until he lets go of it |
| `random-385` | A pass aimed at the far side from close to its line (x under 32) | slower, 5 px/tick |
| `random-446` | Coming down from the bicycle kick | reaches less far ahead than behind |
| `random-432` | A at a lifted ball that has just come down | he swings at it, he does not keep it up |
