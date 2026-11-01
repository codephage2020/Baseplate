# ascii-sharks

Vendored from https://github.com/stackedlol/ascii-sharks (no license file in the repository).

Local change: `engine.ts` ignores the webfont load's promise so the project typecheck stays quiet. The black frame fill stays; clearing it instead left every previous glyph on screen. `world.ts` has keep-out areas (`KeepOut`, the page's marks over the water) that fish are pushed out of, sharks steer around from a little ahead and hunt no fish near; `engine.ts` and `react.tsx` take them, in client px, as `keepOut`. The water can be set while it swims (`OceanEngine.setOptions`, `options` in `react.tsx`): `World.setFishScale` changes the population, the sharks' too (fish it adds swim in from an edge, sharks from either side; specs past those given come round again), `World.splash` takes a strength, and the renderer's `surface` scales the wakes.
