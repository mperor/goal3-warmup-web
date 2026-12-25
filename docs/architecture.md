# Architecture

How the game logic is built, how it is meant to be built, and the steps between. The aim is that,
when something on the screen looks wrong, it is plain where to look: what the player meant, how
he moved, what touched what, what that set off, and only then what is drawn and heard.

The original game is the specification. Whatever the structure, a tick must do what the original's
does, in the same order: the golden traces (`tests/golden/`), `tools/check_replay.mjs` and
`tools/compare_sim.mjs` judge every step below, and a step that is a refactoring changes none of
their output.

## Now

One logic tick (every 3rd frame, as in the original) is `tickPractice` in `js/game/practice.js`,
which is the world of this screen:

```
tickPractice(s, input)
├─ step(s, input)
│  ├─ seeBall         js/game/player.js: whose the ball is and where, from before anyone moves
│  ├─ tickPlayer      the pad (A and B, the A+B window, double taps) gives the state he is to go
│  │                  into; his present one (STATES) lets it or not; the state then moves him.
│  │                  Returns what he does to his own ball on this tick ('lift', 'pass', ...)
│  ├─ offTheRide      jumping off the ball, or flicking it up from there
│  ├─ struck          his kick met the ball at the end of the last tick: now it goes
│  ├─ act             what he does to his own ball
│  ├─ followOrFly     the ball at his feet, ridden, drawn to him, juggled; or js/game/ball.js:
│  │                  flying, bouncing, rolling
│  └─ meet            whether they meet now, by the box he has on this tick (js/game/reach.js):
│                     he takes the ball, or his kick has met it (`touch`, for the next tick)
└─ s.events, s.sounds what happened, what did it, where the ball was; the sounds follow from it

framePlayer(player)   js/game/animation.js, every frame: the pose, from the state alone
```

Where he meets the ball is a box in `js/game/reach.js`; whose the ball is and how, `s.contact`.

One thing to know when reading `player.js`: what a state goes over into at the end of a tick is
`fresh` until its first own tick. He still looks as before then, and what the pad asks for waits; the
pad is not read again until that is settled, so a short press just then is lost, as in the original.

## The aim

The original keeps its objects in tables in RAM (player 0, ball 12, see `tools/recording.py`) and
goes through them in a fixed order every tick. The structure follows that:

```
                 ┌──────────────────────────── World ────────────────────────────┐
input / plan ──► │ 1 intent    each object with a controller: what it means to do │
                 │ 2 state     each object's state machine: transition, then move │
                 │ 3 contacts  the world: who reaches what (shapes from data),    │
                 │             which contact wins, the ball's relation changes    │
                 │ 4 events    the record of the tick, each with its reason       │
                 └────────────────────────────────────────────────────────────────┘
                              │ state + events (read only)
                              ▼
                 5 presentation: pose = f(state), sound = f(events), drawing
```

The rules it keeps:

1. **Objects in a fixed order, as in the original.** A `World` holds them (for now the player and
   the ball) and runs the phases on all of them in turn. The order of the phases is the order the
   original works in; where it judges something before anyone moves, the world keeps that snapshot
   for the contact phase instead of each function noting its own.
2. **Each object has a state machine with named states.** The player's modes and actions already
   are one in all but name; the ball gets one too (rolling, flying, lying). A transition is made in
   one place and says why.
3. **The world owns the relations between objects.** Who has the ball and how (free, at the feet,
   trapped, on the head, juggled, ridden), and since when, is one value the contact phase changes.
   Neither object writes it, nor the other object's state.
4. **Reach is data.** An action states on which ticks and with what shape it can meet the ball
   (`overhead`: ticks 3 to 12 but 5, up to 13 px ahead, up to 11.25 px higher, ...). The contact
   phase tries the rules in their order of priority; the inspector draws the shapes and can show
   why a contact did not happen.
5. **Events are typed and carry their reason**: `{ type: 'kick', by: 'player', reach: 'overhead',
   t: 7, dx: 10.9, dz: 9.1 }`. The tick returns them; tests check them; the inspector shows the
   chain from a press to a sound.
6. **Presentation only reads.** The pose comes from the state, the sounds from the events, through
   tables. Nothing drawn or heard changes the game, so a wrong pose or sound is never a mechanics
   bug, and the other way round.
7. **Controllers are interchangeable.** The keyboard, a plan, a recording (and one day the computer
   playing another player) give an object the same kind of intent.

Kept as it is: fixed-point quirks copied from the original (`js/game/ball.js`), the measured
constants and their comments, `ACTIONS` as data, and determinism (the same input, the same game).

## The steps

Each step is a branch and a pull request of its own. Steps 2 to 5 are refactorings: the golden
traces, `check_replay` and `compare_sim` give the same output before and after.

| Step | What | Done when |
|------|------|-----------|
| 1 | This document | merged |
| 2 | Typed events with their reason; sounds from the events through a table; the pose from the state alone | the player's requests to the ball are objects; each tick keeps a record (`s.events`: what happened, what did it, where the ball was) and the sounds come from it; the pose is worked out in `js/game/animation.js`, and what only the pose needs is one group (`p.look`) nothing else reads; the inspector shows the record |
| 3 | The world's phases over the player and the ball, in today's order (`practice.js` is the world of this screen) | `step` reads as its phases: look, the player, off the ride, kicks, with the player, by itself, take or trap; `practice.js` writes nothing inside the player, it calls what `player.js` offers for it (`seeBall`, `takeBall`, `juggled`, `startTrap`, ...) |
| 4 | Contacts as data: kicks, traps, the head, catching, taking up, mounting as rules with shapes and a priority | every reach check is a rule in `js/game/reach.js` (`fits` decides, `shapes` gives the same as boxes, a test checks they agree); the measured hits and misses from the comments are unit tests (the one that disagreed was settled on the original); the order the rules are tried in is still that of `practice.js` |
| 5 | The ball's relation as one state in the world | `s.contact` in `practice.js` is the one relation (free, feet, ridden, trapped, carried, juggled, with what each needs); seven fields are gone, what the world remembers whatever the relation (`noCapture`, `lifted`, `juggleWait`) stays apart; the player's `hasBall`, `onBall`, `trapping` are his view of it, and a test checks they always agree; the trap-into-a-jump case was settled first against the original (`trap-ab`, `docs/fidelity.md`) |
| 5b | The player's state machine and the contacts as the original has them, read off its code | one table of states (`STATES` in `player.js`: priority, how long, what next, poses, what he does to his ball); contacts judged once, at the end of the tick, by the original's boxes (`BOXES` in `reach.js`); the fitted limits and what the world remembered (`noCapture`, `lifted`, `juggleWait`) are gone; every plan as on the original |
| 6 | Only if the project grows to more players: controllers for each, the world deciding which player reaches the ball first | — |

## For the inspector

The inspector (`tools/inspector/`, kept on its own branch, `feature/inspector`) reads the state and
plays plans through `tests/harness.mjs`. Each step adds what it can show: the events and their
reasons (2), the phases of a tick (3), the reach shapes on the scene (4), the ball's relation as
one row on the timeline (5).
