# Lantern Tide — a dusk fishing game

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/muse-gs32/lantern-tide/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/muse-gs32/lantern-tide/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

Fish the last light off an old dock. Charge the cast, drop the bobber over
deep water, strike the instant it dives, then play the line against a
thrashing fish — reel hard, but ease off when it surges or the line snaps.
Every catch is weighed, priced and written into the day's log; when dark
falls, the dock shop turns the day's coins into better tackle for tomorrow.

![Reeling in a Moonfin](screenshots/2-reeling.jpg)
![The dock shop at dark](screenshots/4-shop.jpg)

## Play

Serve the repo root (`node serve.ts`, then open http://localhost:8080) or
open `game/index.html` in a desktop browser — no network, no build step.
Add `?seed=123` to the URL for a shared, reproducible lake.

- **Hold** mouse / `Space` to charge the cast, **release** to throw.
  Far casts reach deep water, where the heavy, valuable fish live.
- Watch the bobber: nibbles tease, then it dives — **click / Space** to strike.
- **Hold** to reel, **release** when the fish surges. Keep line tension
  out of the red or it snaps; let the fish run too long and it shakes free.
- `A` / `D` walk the dock · `Esc` reels in early · `P` pause · `M` sound.
- At dark, buy upgrades (keys `1`–`4`) and press `Enter` for the next day.

## What's inside

- **12 original species** — from Silver Minnows to the crowned Dusk King
  Carp — each with its own depth band, temperament, fight strength,
  procedurally painted pattern (stripes, spots, ember blotches, glow
  stripes, sturgeon plates) and market value.
- **A real fishing loop** — charge-and-release casting with a landing
  preview, shy fish that must be lured to the bait, teasing nibbles, a
  split-second strike window, and a tension-based reeling duel with
  telegraphed surges.
- **Day structure** — 150 seconds of fading light, a daily coin quota,
  a catch log that shows what the day was worth, and a shop with four
  upgrade lines (rod, braided line, glow bait, bright lantern), three
  levels each, that visibly change how the next day plays.
- **A living lake** — dusk gradient sky, moon and star field, pine
  treeline, drifting mist, sunset and moon glitter on the water, light
  shafts, swaying weed beds, bubbles, fireflies, ripples and splashes,
  all drawn on one canvas with zero image assets.
- **Synthesized sound** — WebAudio cast whoosh, splashes, bite chime,
  reel clicks, line strain and catch jingles over a soft lake bed;
  no audio files.
- Seeded RNG, keyboard + mouse, offline static files only.

Built for the make.fun bounty "Make the best fishing game"
(`best-fishing-game-20261213-1200`):
https://make.fun/bounty/best-fishing-game-20261213-1200

## License

MIT — see `LICENSE`.
