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
probing + depth-first search solver, written from scratch for this entry:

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
- **Deterministic, work-budgeted.** Every budget is counted in line solves, never the
  wall clock, so two executions write byte-identical outputs. The budget is sized by
  the puzzle (small puzzles get a little, medium ones a lot, large ones a modest
  share), because the generator's tiers make size the honest predictor of cost.
- **Never unanswered.** An instance the search cannot finish is still answered in the
  stated format (its partial grid, unknowns empty), so the set is always fully answered.

## Results on the practice set

| | Score | Solved | Wall |
|---|---|---|---|
| House baseline (line-guess 1.0.0) | 200,000 | 2/10 | ~3.4 s |
| This entry | **600,000** | **6/10** | **8.1–8.4 s** |

Margin over baseline: **+400,000**. All 10 instances answered, `passed: 1`, verified with
the kit scorer and `grade-local` (L1 regrade reproduced byte for byte). Three
independently drawn sets score 500,000–600,000 (5–6/10) with the same settings. The
entry is ~18 KB, far under the 1 MiB cap. The 60–70-a-side puzzles resist this approach
(line solving and probing barely move them, and the reference search fails them at
2M line solves), so the budget there is capped to keep the run well inside the wall.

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
