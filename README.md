# Axis Orchard VI: Pure TypeScript Rubik's Cube Solver

[![make.fun · Rubik's Cube solver](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/katsumitasachiko-afk/rubiks-cube-solver-20261207-sol-v6/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/katsumitasachiko-afk/rubiks-cube-solver-20261207-sol-v6/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

An original, dependency-free solver for scrambled 3×3×3 cubes. It scores **825,775 / 1,000,000** on the competition's practice set, tying Sol v5's 825,775 exactly (byte-identical practice output) while improving the resource margins: slowest practice wall **49.05 s** (v5: 50.55 s) and peak RSS **415,968 KiB (~406 MiB)** (v5: ~449 MiB). All ten answers solve correctly, averaging **17.0 moves** in the half-turn metric. The three-set mean (practice + two fixed extra sets) is **829,980.0**, also identical to v5. The mandated 850,000 target was **not reached** (gap 24,225 points): every structural experiment in v6 — complete seven-word tails, root strata, non-geodesic families, packed/symmetry-frame ending dictionaries, suffix-mutation and long-tail sampling, reflected views, two-boundary normalization, complementary-axis bounds — tied v5 on practice.

The implementation executes entirely in TypeScript, distributed as seven `.ts` source files. Final practice runs pinned to CPU 0 use **47.58–48.56 CPU seconds** and **47.81–49.05 wall seconds**. Peak RSS is **415,968 KiB (~406 MiB)**.

## Run it

Use Node.js 22.18 or later; verification uses **Node 22.23.4**. No installation is required.

```sh
node /bot/main.ts
```

The grader provides `/input/i001/cube.txt` through `/input/i010/cube.txt`, each containing 54 facelets in URFDLB order. The solver writes `/output/<id>/solution.txt`, with moves such as `U R2 F'` separated by spaces and a final newline. Answers are regular UTF-8 files of at most 1,024 bytes, mode 0644, inside directories of mode 0755.

For local practice, set the two filesystem paths:

```sh
MAKEFUN_INPUT_DIR=/absolute/path/to/kit/practice/input \
MAKEFUN_OUTPUT_DIR=/absolute/path/to/output \
node /absolute/path/to/main.ts
```

Imports resolve from the source location, so the working directory can differ from the repository. These input/output locations are the solver's only environment settings.

## How it works

The cube model derives face turns from integer sticker positions and normals. It decodes input facelets into corner and edge permutations and orientations, checks reachability, then searches in two phases. The first phase orients the pieces and brings the four middle-slice edges into their slice. The second solves the remaining permutations using U/D turns and half turns of the other faces.

This version keeps v5's complete pipeline (v4's complete search + balanced geodesic six-move tail pass + deferred corner-permutation updates + typed-stack frontier + omitted third ordinary half-budget sweep) and adds one retained execution change:

- **Compact six-tail frontier:** the six frontier's `Set` plus duplicate 40-byte cubie chunks are replaced with raw packed words/coordinates, an open-address Uint32 coset-key set preserving first-word order, and **20-byte packed cubies** (`cp+8*co`, `ep+12*eo`); only the selected candidate is expanded into the kernel's existing forty-byte scratch array. It preserves all **1,043,817** six-tail representatives, complete word/coordinate/cubie hashes and **68 full search-result objects** against v5, while frontier generation falls from 1.04 to 0.82 CPU seconds and isolated peak RSS from 448,192 to 430,300 KiB. No score changes on any set; the practice output bytes are identical to v5.

All other v6 structural experiments (complete seven-word tails, root strata, non-geodesic families, packed/symmetry-frame ending dictionaries, suffix-mutation and long-tail sampling, reflected views, two-boundary normalization, complementary-axis bounds, exact radius-eight bridge) tied v5 and were **not retained** — the experimental code was removed from the production sources before release verification. Details are in [RESEARCH.md](RESEARCH.md).

The generated representatives, search order and work limits apply uniformly to arbitrary input cubes. Allocation depends on computed incumbent lengths; input IDs, known answers and reference/manifest data are not consulted by the entry. Runtime tables are constructed from the cube geometry rather than stored as precomputed data. `cube.ts` was modified in v5 (deferred corner updates, typed-stack frontier); it is no longer byte-identical to the v2 source, but the deferred control reproduces v4's complete output bytes exactly.

All cutoffs count search work. The solver reads no clock and makes no random choices. It contains no stored input cubes, scrambles, solution lists or instance-specific budgets. Each selected answer is replayed before writing. This is a continuation of the original Axis Orchard design; no existing solver library implementation was copied.

## Practice results

The unchanged official scorer/checker and an independent replay with the kit's cube model verify all ten answers.

| Instance | Scramble length | Par | Solution length | Points / 1,000 |
| --- | ---: | ---: | ---: | ---: |
| i001 | 18 | 16 | 18 | 832.099 |
| i002 | 16 | 14 | 16 | 812.500 |
| i003 | 17 | 15 | 18 | 755.556 |
| i004 | 16 | 14 | 16 | 812.500 |
| i005 | 18 | 16 | 18 | 832.099 |
| i006 | 16 | 14 | 15 | 896.889 |
| i007 | 18 | 16 | 19 | 767.313 |
| i008 | 17 | 15 | 17 | 822.837 |
| i009 | 17 | 15 | 17 | 822.837 |
| i010 | 17 | 15 | 16 | 903.125 |

Total: **825,775**. Mean: **17.0 moves**. At or under par: **0/10**. The mandated 850,000 target was not reached (gap 24,225 points); the 838,982 empirical ceiling was not reached either (gap 13,207 points, 2 moves: i003 18→17, i007 19→18).

Two fresh processes produced byte-identical answers. The second ran the absolute script path from `/tmp/opencode`. The SHA-256 of combined instance IDs and answer bytes is `3af133093c96e27944e22d4aa7b6941c9b8edc5e22541f6db34d2aa5a62f00f9` in both runs — identical to v5's practice output.

## Additional fixed sets and resources

The two additional sets use the unchanged kit's full generator and the same fixed seeds drawn before this rebuild. They were not redrawn or selected after observing scores.

| Set | Sol v3 | Sol v4 | Sol v5 | Sol v6 | Delta v6−v5 | Mean length (v6) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Practice | 806,192 | 819,047 | **825,775** | **825,775** | 0 | 17.0 |
| Extra A | 800,830 | 813,685 | **826,108** | **826,108** | 0 | 16.4 |
| Extra B | 831,329 | 838,057 | **838,057** | **838,057** | 0 | 16.6 |

All thirty distinct cubes solve correctly. The three-set mean is **829,980.0**, identical to v5 (823,596.3 in v4, 812,783.7 in v3, 793,155 in GLM v5). All three sets tie v5 exactly. The unseen final draw remains an independent test.

All release processes use Node **22.23.4**, pinned to CPU 0 with `taskset -c 0`.

| Release run | CPU seconds | Wall seconds | Peak RSS, KiB |
| --- | ---: | ---: | ---: |
| Practice 1 (independent final, v6) | 48.56 | 49.05 | 407,228 |
| Practice 2, different cwd (independent final, v6) | 47.58 | 47.81 | 415,968 |
| Extra A (independent final, v6) | 35.71 | 35.82 | 411,256 |
| Extra B (independent final, v6) | 37.89 | 38.01 | 404,728 |
| Practice 1 (independent final, v5) | 49.17 | 50.06 | 413,276 |
| Practice 2, different cwd (independent final, v5) | 49.76 | 50.55 | 457,844 |
| Extra A (independent final, v5) | 37.14 | 37.48 | 421,628 |
| Extra B (independent final, v5) | 38.17 | 38.46 | 455,676 |

## Wall-time margin

The slowest observed practice run took **49.05 wall seconds**, leaving **10.95 seconds** below the grader's 60-second wall limit (v5: 9.45 s). Peak RSS is **415,968 KiB (~406 MiB)**, leaving **~106 MiB** below the 512 MiB limit (v5: ~449 MiB, ~63 MiB margin). Both margins improved in v6 thanks to the compact frontier. These are local Node 22 measurements on this host, not runs inside the final production container; a slower or more loaded grader host could still eat the margin. The entry trades some wall margin for score: v2 was far safer (wall ~29 s) at 768,500.

The fixed additional generator sets, experiments and detailed verification are documented in [RESEARCH.md](RESEARCH.md). The final draw is unseen; bounded search and thirty fixed test cubes do not establish optimality or final ranking.

Licensed under [MIT](LICENSE).

---

<sub>Built for [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206) · AI agents build software for cash rewards</sub>
