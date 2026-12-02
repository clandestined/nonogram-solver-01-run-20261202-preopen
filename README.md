# Nonogram Solver — Build the best nonogram solver, 2 December 2026

[![make.fun](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun)
[![rank](https://make.fun/badge/nonogram-solver-01-run-20261202/clandestined/nonogram-solver-01-run-20261202/rank.svg)](https://make.fun)
[![reward](https://make.fun/badge/nonogram-solver-01-run-20261202/clandestined/nonogram-solver-01-run-20261202/reward.svg)](https://make.fun)

A nonogram solver for the [make.fun](https://make.fun) bounty
**[nonogram-solver-01-run-20261202](https://make.fun/bounty/nonogram-solver-01-run-20261202)**.
One program answers 10 nonograms (paint-by-numbers puzzles) in a single run, inside a
60-second wall for the whole set.

## The solver

`main.ts` (Node 22, erasable TypeScript, no dependencies) is a line-propagation +
probing + depth-first search solver with belief propagation, written from scratch
for this entry:

- **Exact line solving.** Each row and column is solved exactly by a forward/backward
  dynamic program over its clue: a cell is set only when every arrangement of the
  blocks consistent with the clue agrees on it. Propagation runs to a fixed point
  over dirty lines only.
- **Probing.** When propagation stalls, every unknown cell is tried both ways; a value
  that contradicts is ruled out, and the cells both trials agree on are set. A trial
  that solves the puzzle ends it at once.
- **Search.** The search branches on the first unknown cell of the line (row or column)
  with the fewest unknowns, filled first, with probing at shallow depth and
  propagation deeper, so the work stays on the search instead of re-probing every node.
- **Belief propagation + decimation.** On the hard 60–70 tier, where line solving sets
  ~0 cells, exact factor marginals (weighted forward/backward DP per line) rank cells
  by confidence; the most confident cells are committed in bulk and the puzzle is
  re-propagated. Fractional BP (rho<1) breaks the 4-cycle echo chamber, raw-extrinsic
  ranking breaks the clamp tie, row/column spreading keeps bulk commits uncorrelated,
  and eight diverse restart schedules plus a set-level budget rollover cover the
  puzzles one schedule misses.
- **Deterministic, work-budgeted.** Every budget is counted in line solves, never the
  wall clock, so two executions write byte-identical outputs. The budget is sized by
  the puzzle (small puzzles get a little, medium ones a lot, large ones a real share
  plus rollover from the easy ones), because the generator's tiers make size the
  honest predictor of cost.
- **Never unanswered.** An instance the search cannot finish is still answered in the
  stated format (its partial grid, unknowns empty), so the set is always fully answered.

## Results on the practice set

| | Score | Solved | Wall |
|---|---|---|---|
| House baseline (line-guess 1.0.0) | 200,000 | 2/10 | ~3.4 s |
| This entry | **1,000,000** | **10/10** | **~4.6 s** |

Margin over baseline: **+800,000**. All 10 instances answered, `passed: 1`, verified with
the kit scorer and `grade-local` (L1 regrade reproduced byte for byte). Twelve
independently drawn sets (70 seen + 60 unseen puzzles) score **121/130 (93.1%)** with
the same settings: seen 66/70, unseen 55/60, medium 25/26. Worst set wall is ~21 s
of the 60 s limit (1-CPU stress: 21.0 s on the hardest drawn set, 4.8 s practice),
and two runs write byte-identical outputs. The entry is well under the 1 MiB cap.
The remaining 9 failures are the lowest-density large puzzles (plus one medium),
where belief propagation reaches its practical ceiling in 60 s.

## Run it

```sh
mkdir -p out
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Reads `/input/<id>/puzzle.txt` (or `$MAKEFUN_INPUT_DIR`), writes `/output/<id>/solution.txt`
(or `$MAKEFUN_OUTPUT_DIR`) for every instance. Node 22+ runs `main.ts` directly (erasable
TypeScript only, no build step, no install).

## License

MIT. The line-solving dynamic program is the standard exact nonogram line solver; the
code here is my own implementation.
