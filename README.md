# goal3-warmup-web ⚽

[![Play the demo](https://img.shields.io/badge/%E2%96%B6%20play-demo-155fd9?style=flat-square)](https://mperor.github.io/goal3-warmup-web/)
[![Version](https://img.shields.io/github/v/tag/mperor/goal3-warmup-web?style=flat-square&label=version&color=155fd9)](https://github.com/mperor/goal3-warmup-web/tags)
[![Pages](https://img.shields.io/github/actions/workflow/status/mperor/goal3-warmup-web/pages.yml?branch=master&style=flat-square&label=pages)](https://github.com/mperor/goal3-warmup-web/actions/workflows/pages.yml)
[![Tests](https://img.shields.io/github/actions/workflow/status/mperor/goal3-warmup-web/test.yml?branch=master&style=flat-square&label=tests)](https://github.com/mperor/goal3-warmup-web/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-155fd9?style=flat-square)](LICENSE)
![No dependencies](https://img.shields.io/badge/dependencies-none-155fd9?style=flat-square)
![Keyboard, gamepad, touch](https://img.shields.io/badge/controls-keyboard%20%C2%B7%20gamepad%20%C2%B7%20touch-155fd9?style=flat-square)

![The warm-up screen, as the page draws it](preview.png)

The ball-practice warm-up screen of *Kunio-kun no Nekketsu Soccer League* (くにおくんの熱血サッカーリーグ,
Technōs Japan, Famicom, 1993; known as *Goal 3*), rebuilt for the web as a fan tribute. The player
and the ball follow the original's rules, checked frame by frame against recordings of the original
running in an emulator, and the music and sound effects are played by an emulated NES sound chip.

**🎮 Play it: https://mperor.github.io/goal3-warmup-web/**

Plain HTML, CSS and JavaScript modules: no build step, no dependencies.

## ▶️ Running

The page loads JavaScript modules and an audio worklet, which browsers do not allow from `file://`.
Serve the folder over HTTP, for example:

```sh
npx serve .
# or
py -m http.server
```

and open the address it prints. Every push to `master` publishes the page on GitHub Pages
(`.github/workflows/pages.yml`).

## 🕹️ Controls

| Key        | Famicom | Action                     |
|------------|---------|----------------------------|
| Left Right | ←→      | move (tap twice: run)      |
| Up Down    | ↑↓      | move up and down the pitch |
| X          | A       | pass, kick                 |
| Z          | B       | shoot, dive                |
| Space      | A+B     | jump                       |
| Esc        |         | the menu window            |
| M          |         | sound on / off             |

A gamepad works too: the d-pad or the left stick, A on the right face button, B on the bottom one,
START for the menu window (a browser may still want a key press, click or touch before it plays
sound). On a touch screen the page shows a d-pad, B, A, A+B and START (only START opens the menu
there, so a stray touch on the scene does not), with a short buzz on A and B where the phone can
(a switch in the menu). Phones are best held sideways; where the browser allows it the menu has a
full screen switch, and added to the home screen the page opens full screen and sideways
(`manifest.webmanifest`; on an iPhone the only way to lose the browser's bars).

## 🗂️ Layout

```
index.html, css/       the scene
js/game/               player and ball logic, input, the fixed-step loop, rendering
js/audio/              NES sound chip (APU) emulation in an AudioWorklet, the captured song and effects
js/art/                sprites, the title logo and the press-start prompt as pixel data
js/pixel-*.js          bitmap text and pixel art rendering
js/touch.js            touch controls and full screen
js/scale.js            snaps the scale to whole screen pixels
fonts/                 local fonts (SIL OFL 1.1)
docs/architecture.md   how the game logic is built, where it is going and the steps there
docs/fidelity.md       where the game is known to differ from the original, with plans to see it
docs/reference/        reference images and the Mesen movie the tools start from
tools/                 the tools that capture data from the original and check the game against it
```

## 🧪 Tests

```sh
node --test "tests/*.test.mjs"
```

Node.js 22 (or 21+), no dependencies; GitHub Actions runs them on every pull request. They need
neither the ROM nor the recordings:

| File                          | What it checks                                                              |
|-------------------------------|-----------------------------------------------------------------------------|
| `tests/golden.test.mjs`       | the plans of `tests/plans.mjs` (every mode, sound and action but one) against the traces in `tests/golden/`, tick by tick |
| `tests/invariants.test.mjs`   | 300 seeded random plans against rules that always hold (on the screen, one relation with the ball at a time, ...) |
| `tests/interaction.test.mjs`  | what a press does with the ball, and its sounds                             |
| `tests/audio.test.mjs`        | the sound effects over the music, against what the original writes to its sound chip |
| `tests/ball.test.mjs`         | the ball's physics against the original's numbers                           |
| `tests/reach.test.mjs`        | each reach rule (`js/game/reach.js`) against the hits and misses measured on the original, and its boxes against what it decides |
| `tests/preload.test.mjs`      | the `modulepreload` list in `index.html`                                    |

A change to the game's behaviour shows in the golden traces; when it is meant, write them anew with
`UPDATE_GOLDEN=1 node --test "tests/*.test.mjs"`, and the diff of `tests/golden/` shows what changed.
`tools/check_replay.mjs` and `tools/compare_sim.mjs` (below) still judge against the original.

## 🛠️ Tools

The data in `js/art/` and `js/audio/sound-data.js` is generated from the original game, and the game
logic is compared with it. None of this is needed to run the page. The tools need Node.js 18+,
Python 3.10+ (stdlib only), [Mesen 2.2.1](https://www.mesen.ca/) and **your own dump of the
original cartridge** at `rom/nsl-jp.nes` (git-ignored; no ROM is part of this repository).
`tools/record_gif.mjs`, `tools/render_audio.mjs`, `tools/gen_favicon.mjs` and `tools/check_preload.mjs` only need Node.js, `tools/inspector/` a browser.

| Tool                         | What it does                                                                 |
|------------------------------|------------------------------------------------------------------------------|
| `tools/simulate.py`          | plays input plans on the original in Mesen (headless), from `docs/reference/movies/nsl-jp.mmo` |
| `tools/compare_sim.mjs`      | runs the same plans through the game logic and reports where they differ     |
| `tools/capture_audio.py`     | captures the music and effects from the original, writes `js/audio/sound-data.js` |
| `tools/render_audio.mjs`     | renders the captured sound to WAV files, to listen outside the browser       |
| `tools/mesen/*.lua`          | Mesen scripts: frame dumps of RAM and OAM, PPU snapshots, sound chip logs    |
| `tools/export_trace.py`      | exports frame dumps in `tools/data/` as JSON for `tools/check_replay.mjs`   |
| `tools/check_replay.mjs`     | replays recorded play sessions through the game logic and compares with RAM  |
| `tools/gen_sprites.py`       | builds `js/art/sprites.js` from the frame dumps and a PPU snapshot           |
| `tools/gen_favicon.mjs`      | draws the favicon and the home screen icons (`icons/`) from the ball sprite  |
| `tools/inspector/`           | a page to look into the game: a plan (from `tests/plans.mjs`, edited, or recorded from the keyboard) frame by frame with the whole state and the buttons, poses and sounds around it; marks with notes on what looks wrong, copied out as a report or a test plan; every action, animation and pose; serve the repository and open `/tools/inspector/` (not published) |
| `tools/check_preload.mjs`    | keeps the `modulepreload` list in `index.html` in step with the imports (`--write` to update; the Pages workflow checks it) |
| `tools/record_gif.mjs`       | records a GIF of the screen from the game logic on a scripted input plan; with `--preview`, `preview.png` |

The play-session recordings in `tools/data/` are local and not committed; record your own with
`tools/mesen/frame-dump.lua` and `tools/mesen/export-screen.lua` (see `tools/recording.py`).
Generated files go to `tools/.cache/` (git-ignored).

## ⚖️ Legal

This is a non-commercial fan project, not affiliated with or endorsed by the rights holders.
*Kunio-kun no Nekketsu Soccer League* and its characters, graphics, music and sound belong to
their owners; the Kunio-kun series has belonged to Arc System Works since 2015.

The following is derived from the original game and is **not** covered by this project's license:

- `js/art/sprites.js`: the player, ball and shadow sprites
- `js/art/title-logo.js`, `js/art/press-start.js`: the title logo and prompt, traced from the original screen
- `js/audio/sound-data.js`: the music and sound effects, as sound chip register writes
- `docs/reference/`: screenshots of the original and an input recording for it
- `preview.png`, the picture shown with links to the page: drawn with the sprites and art above
- `favicon.svg`, `favicon.png` and `icons/`: drawn from the ball sprite
- the title text and the copyright line of the original's title screen in `index.html`

If you hold rights to this material and want it removed, please open an issue.

The source code is under the [MIT License](LICENSE). The fonts in `fonts/` are
[DotGothic16](https://github.com/fontworks-fonts/DotGothic16) (cut down to the characters used) and
[Press Start 2P](https://github.com/google/fonts/tree/main/ofl/pressstart2p) (unmodified), both under the
SIL Open Font License 1.1 (`fonts/OFL-*.txt`).
