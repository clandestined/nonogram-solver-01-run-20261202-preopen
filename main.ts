// main.ts — nonogram solver for make.fun nonogram-solver-01-run-20261202.
//
// Line propagation + probing + depth-first search. Every budget is counted in line
// solves, never the wall clock, so two executions write the same bytes. The program
// reads /input/<id>/puzzle.txt and writes /output/<id>/solution.txt, one line a row
// of '#' and '.', creating /output/<id>/ itself. An instance it cannot finish is
// still answered in the stated format (its partial grid, unknowns empty), so the
// set stays fully answered.
//
// Usage: node main.ts
// Local: MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const UNKNOWN = 0;
const FILLED = 1;
const EMPTY = 2;

// ---------------------------------------------------------------------------
// The line solver: one line solved exactly.
//
// A line is an Int8Array of UNKNOWN/FILLED/EMPTY against a clue (block lengths).
// The solver weighs every arrangement of the blocks consistent with the clue and
// writes the cells every arrangement agrees on into `out` (UNKNOWN where they
// disagree). It answers false when no arrangement fits (a contradiction).
//
// The weighing is two dynamic programs over the line: fwd[j][i] says the first j
// blocks fit in the cells [0, i), bwd[j][i] says blocks j..k-1 fit in [i, L).
// A cell can be empty when some split of the blocks leaves it out; it can be
// filled when some block's valid placement covers it. Both possible means the
// cell stays unknown; neither means contradiction.
// ---------------------------------------------------------------------------

// Reusable scratch: lines are at most 70 cells, blocks at most 35 a line. The
// buffers are module-level and grown on demand, never re-entrant (solveLine
// never calls itself), so reusing them across calls is safe.
let capL = 70;
let capK = 36;
let fwd = new Uint8Array((capK + 1) * (capL + 1));
let bwd = new Uint8Array((capK + 1) * (capL + 2));
let emptyBefore = new Int32Array(capL + 1);
let filledBefore = new Int32Array(capL + 1);
let fillMark = new Int32Array(capL + 1);
let canEmpty = new Uint8Array(capL);
let fwdStride = capL + 1;
let bwdStride = capL + 2;

function ensureScratch(L: number, k: number): void {
  if (L <= capL && k <= capK) return;
  capL = Math.max(L, capL);
  capK = Math.max(k, capK);
  fwd = new Uint8Array((capK + 1) * (capL + 1));
  bwd = new Uint8Array((capK + 1) * (capL + 2));
  emptyBefore = new Int32Array(capL + 1);
  filledBefore = new Int32Array(capL + 1);
  fillMark = new Int32Array(capL + 1);
  canEmpty = new Uint8Array(capL);
  fwdStride = capL + 1;
  bwdStride = capL + 2;
}

function solveLine(line: Int8Array, clue: number[], out: Int8Array): boolean {
  const L = line.length;
  const k = clue.length;
  ensureScratch(L, k);
  const fs = fwdStride;
  const bs = bwdStride;
  for (let i = 0; i < L; i++) {
    emptyBefore[i + 1] = emptyBefore[i] + (line[i] === EMPTY ? 1 : 0);
    filledBefore[i + 1] = filledBefore[i] + (line[i] === FILLED ? 1 : 0);
  }
  const noEmpty = (a: number, b: number): boolean => emptyBefore[b] - emptyBefore[a] === 0;
  const noFilled = (a: number, b: number): boolean => filledBefore[b] - filledBefore[a] === 0;

  // fwd[j][i]: blocks 0..j-1 fit in [0, i).
  for (let i = 0; i <= L; i++) fwd[i] = noFilled(0, i) ? 1 : 0;
  for (let j = 1; j <= k; j++) {
    const len = clue[j - 1];
    const base = j * fs;
    const prev = (j - 1) * fs;
    fwd[base] = 0; // no block fits in zero cells
    for (let i = 1; i <= L; i++) {
      // cell i-1 left empty and the first j blocks fit before it, or block j-1 ends at i.
      let ok = fwd[base + i - 1] === 1 && line[i - 1] !== FILLED;
      const s = i - len;
      if (!ok && s >= 0 && noEmpty(s, i)) {
        if (j === 1) ok = fwd[s] === 1;
        else ok = s >= 1 && line[s - 1] !== FILLED && fwd[prev + s - 1] === 1;
      }
      fwd[base + i] = ok ? 1 : 0;
    }
  }
  if (fwd[k * fs + L] !== 1) return false;

  // bwd[j][i]: blocks j..k-1 fit in [i, L).
  for (let i = 0; i <= L; i++) bwd[k * bs + i] = noFilled(i, L) ? 1 : 0;
  for (let j = k - 1; j >= 0; j--) {
    const len = clue[j];
    const base = j * bs;
    const next = (j + 1) * bs;
    bwd[base + L] = 0; // a block cannot start past the line's end
    bwd[base + L + 1] = 0;
    for (let i = L - 1; i >= 0; i--) {
      // cell i left empty and blocks j..k-1 fit after it, or block j starts at i.
      let ok = line[i] !== FILLED && bwd[base + i + 1] === 1;
      const e = i + len;
      if (!ok && e <= L && noEmpty(i, e)) {
        if (j === k - 1) ok = bwd[k * bs + e] === 1;
        else ok = e < L && line[e] !== FILLED && bwd[next + e + 1] === 1;
      }
      bwd[base + i] = ok ? 1 : 0;
    }
  }

  // canEmpty[c]: some arrangement leaves cell c empty (a split of the blocks around it).
  for (let c = 0; c < L; c++) {
    if (line[c] === FILLED) {
      canEmpty[c] = 0;
      continue;
    }
    let e = 0;
    for (let j = 0; j <= k; j++) {
      if (fwd[j * fs + c] === 1 && bwd[j * bs + c + 1] === 1) {
        e = 1;
        break;
      }
    }
    canEmpty[c] = e;
  }

  // fillMark: a difference array over the cells some valid block placement covers.
  for (let i = 0; i <= L; i++) fillMark[i] = 0;
  for (let j = 0; j < k; j++) {
    const len = clue[j];
    for (let s = 0; s + len <= L; s++) {
      if (!noEmpty(s, s + len)) continue;
      const left = j === 0 ? fwd[s] === 1 : s >= 1 && line[s - 1] !== FILLED && fwd[j * fs + s - 1] === 1;
      if (!left) continue;
      const e = s + len;
      const right =
        j === k - 1 ? bwd[k * bs + e] === 1 : e < L && line[e] !== FILLED && bwd[(j + 1) * bs + e + 1] === 1;
      if (!right) continue;
      fillMark[s]++;
      fillMark[e]--;
    }
  }

  let run = 0;
  for (let c = 0; c < L; c++) {
    run += fillMark[c];
    const f = run > 0;
    const e = canEmpty[c] === 1;
    if (line[c] === FILLED) {
      out[c] = FILLED;
      continue;
    }
    if (!f && !e) return false;
    out[c] = f && e ? UNKNOWN : f ? FILLED : EMPTY;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Puzzles, grids, verification.
// ---------------------------------------------------------------------------

type Puzzle = { width: number; height: number; rows: number[][]; cols: number[][] };

function readPuzzle(text: string): Puzzle {
  const lines = text.trim().split('\n');
  const [width, height] = lines[0].split(' ').map(Number);
  const clue = (l: string): number[] => (l.trim() === '0' ? [] : l.trim().split(/\s+/).map(Number));
  const rows = lines.slice(1, 1 + height).map(clue);
  const cols = lines.slice(1 + height, 1 + height + width).map(clue);
  return { width, height, rows, cols };
}

/** The block lengths of a line: cells grid[start + i*stride], i in [0, len). */
function lineClue(grid: Int8Array, start: number, len: number, stride: number): number[] {
  const out: number[] = [];
  let runLen = 0;
  for (let i = 0; i < len; i++) {
    if (grid[start + i * stride] === FILLED) runLen++;
    else if (runLen > 0) {
      out.push(runLen);
      runLen = 0;
    }
  }
  if (runLen > 0) out.push(runLen);
  return out;
}

function sameClue(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** Whether a grid with no unknown cell satisfies every clue. */
function verify(puzzle: Puzzle, grid: Int8Array): boolean {
  const W = puzzle.width;
  const H = puzzle.height;
  for (let y = 0; y < H; y++) if (!sameClue(lineClue(grid, y * W, W, 1), puzzle.rows[y])) return false;
  for (let x = 0; x < W; x++) if (!sameClue(lineClue(grid, x, H, W), puzzle.cols[x])) return false;
  return true;
}

function gridText(puzzle: Puzzle, grid: Int8Array): string {
  const out: string[] = [];
  for (let y = 0; y < puzzle.height; y++) {
    let row = '';
    for (let x = 0; x < puzzle.width; x++) row += grid[y * puzzle.width + x] === FILLED ? '#' : '.';
    out.push(row);
  }
  return out.join('\n') + '\n';
}

// ---------------------------------------------------------------------------
// Propagation: line solving to a fixed point, dirty lines only.
// Work is counted in line solves. Returns 'solved' | 'stuck' | 'contradiction'.
// ---------------------------------------------------------------------------

type Settle = { status: 'solved' | 'stuck' | 'contradiction'; work: number };

function propagate(
  puzzle: Puzzle,
  grid: Int8Array,
  budget: number,
  initRowDirty?: Uint8Array,
  initColDirty?: Uint8Array,
): Settle {
  const W = puzzle.width;
  const H = puzzle.height;
  const rowDirty = initRowDirty ?? new Uint8Array(H).fill(1);
  const colDirty = initColDirty ?? new Uint8Array(W).fill(1);
  const rowBuf = new Int8Array(W);
  const rowOut = new Int8Array(W);
  const colBuf = new Int8Array(H);
  const colOut = new Int8Array(H);
  let work = 0;
  for (let more = true; more; ) {
    more = false;
    for (let y = 0; y < H; y++) {
      if (!rowDirty[y]) continue;
      rowDirty[y] = 0;
      let unknown = 0;
      for (let x = 0; x < W; x++) {
        rowBuf[x] = grid[y * W + x];
        if (rowBuf[x] === UNKNOWN) unknown++;
      }
      if (unknown === 0) continue;
      if (++work > budget) return { status: 'stuck', work };
      if (!solveLine(rowBuf, puzzle.rows[y], rowOut)) return { status: 'contradiction', work };
      for (let x = 0; x < W; x++) {
        if (rowOut[x] !== rowBuf[x]) {
          grid[y * W + x] = rowOut[x];
          colDirty[x] = 1;
          more = true;
        }
      }
    }
    for (let x = 0; x < W; x++) {
      if (!colDirty[x]) continue;
      colDirty[x] = 0;
      let unknown = 0;
      for (let y = 0; y < H; y++) {
        colBuf[y] = grid[y * W + x];
        if (colBuf[y] === UNKNOWN) unknown++;
      }
      if (unknown === 0) continue;
      if (++work > budget) return { status: 'stuck', work };
      if (!solveLine(colBuf, puzzle.cols[x], colOut)) return { status: 'contradiction', work };
      for (let y = 0; y < H; y++) {
        if (colOut[y] !== colBuf[y]) {
          grid[y * W + x] = colOut[y];
          rowDirty[y] = 1;
          more = true;
        }
      }
    }
  }
  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) return { status: 'stuck', work };
  return { status: verify(puzzle, grid) ? 'solved' : 'contradiction', work };
}

/** Propagation on a copy with one cell set: the copy and its status. */
function trial(puzzle: Puzzle, grid: Int8Array, cell: number, value: number, budget: number): Settle & { grid: Int8Array } {
  const g = grid.slice();
  g[cell] = value;
  const W = puzzle.width;
  const H = puzzle.height;
  const dr = new Uint8Array(H);
  const dc = new Uint8Array(W);
  dr[(cell / W) | 0] = 1;
  dc[cell % W] = 1;
  const r = propagate(puzzle, g, budget, dr, dc);
  return { grid: g, status: r.status, work: r.work };
}

// ---------------------------------------------------------------------------
// Probing: propagation, then every unknown cell tried both ways. A value that
// contradicts is ruled out (the other is set); the cells both trials agree on
// are set; it repeats until a full pass moves nothing. A trial that solves the
// puzzle ends it at once.
// ---------------------------------------------------------------------------

function probe(puzzle: Puzzle, grid: Int8Array, budget: number): Settle {
  let work = 0;
  let r = propagate(puzzle, grid, budget);
  work += r.work;
  if (r.status !== 'stuck' || work > budget) return { status: r.status, work };
  for (let moved = true; moved; ) {
    moved = false;
    for (let cell = 0; cell < grid.length; cell++) {
      if (grid[cell] !== UNKNOWN) continue;
      const a = trial(puzzle, grid, cell, FILLED, budget - work);
      work += a.work;
      if (a.status === 'solved') {
        grid.set(a.grid);
        return { status: 'solved', work };
      }
      const b = trial(puzzle, grid, cell, EMPTY, budget - work);
      work += b.work;
      if (b.status === 'solved') {
        grid.set(b.grid);
        return { status: 'solved', work };
      }
      if (work > budget) return { status: 'stuck', work };
      if (a.status === 'contradiction' && b.status === 'contradiction') return { status: 'contradiction', work };
      let changed = false;
      if (a.status === 'contradiction') {
        grid.set(b.grid);
        changed = true;
      } else if (b.status === 'contradiction') {
        grid.set(a.grid);
        changed = true;
      } else {
        for (let i = 0; i < grid.length; i++) {
          if (grid[i] === UNKNOWN && a.grid[i] !== UNKNOWN && a.grid[i] === b.grid[i]) {
            grid[i] = a.grid[i];
            changed = true;
          }
        }
        if (changed) {
          r = propagate(puzzle, grid, budget - work);
          work += r.work;
          if (r.status !== 'stuck') return { status: r.status, work };
        }
      }
      if (changed) moved = true;
    }
  }
  return { status: 'stuck', work };
}

// ---------------------------------------------------------------------------
// Depth-first search. The grid handed in is already settled and stuck; the
// search branches on the first unknown cell of the line (row or column) with
// the fewest unknowns, filled first. A child is settled by propagation, and by
// probing while it is shallow (depth 1); deeper nodes propagate only, so the
// work stays on the search instead of re-probing every node.
// ---------------------------------------------------------------------------

function branchCell(puzzle: Puzzle, grid: Int8Array): number {
  const W = puzzle.width;
  const H = puzzle.height;
  let best = -1;
  let bestCount = Infinity;
  for (let y = 0; y < H; y++) {
    let n = 0;
    let first = -1;
    for (let x = 0; x < W; x++) {
      if (grid[y * W + x] === UNKNOWN) {
        n++;
        if (first < 0) first = y * W + x;
      }
    }
    if (n > 0 && n < bestCount) {
      bestCount = n;
      best = first;
    }
  }
  for (let x = 0; x < W; x++) {
    let n = 0;
    let first = -1;
    for (let y = 0; y < H; y++) {
      if (grid[y * W + x] === UNKNOWN) {
        n++;
        if (first < 0) first = y * W + x;
      }
    }
    if (n > 0 && n < bestCount) {
      bestCount = n;
      best = first;
    }
  }
  return best;
}

function dfs(
  puzzle: Puzzle,
  grid: Int8Array,
  budget: number,
  depth: number,
): { solution: Int8Array | null; work: number } {
  let work = 0;
  const cell = branchCell(puzzle, grid);
  if (cell < 0) return { solution: null, work };
  for (const v of [FILLED, EMPTY]) {
    const g = grid.slice();
    g[cell] = v;
    const r = depth + 1 <= 1 ? probe(puzzle, g, budget - work) : propagate(puzzle, g, budget - work);
    work += r.work;
    if (work > budget) return { solution: null, work };
    if (r.status === 'solved') return { solution: g, work };
    if (r.status === 'contradiction') continue;
    const res = dfs(puzzle, g, budget - work, depth + 1);
    work += res.work;
    if (res.solution) return { solution: res.solution, work };
    if (work > budget) return { solution: null, work };
  }
  return { solution: null, work };
}

/** One puzzle within a work budget: probe the root, then search. */
function solvePuzzle(puzzle: Puzzle, budget: number): { grid: Int8Array; solved: boolean; work: number } {
  const grid = new Int8Array(puzzle.width * puzzle.height);
  let work = 0;
  const r = probe(puzzle, grid, budget);
  work += r.work;
  if (r.status === 'solved') return { grid, solved: true, work };
  if (r.status === 'contradiction') return { grid, solved: false, work };
  const res = dfs(puzzle, grid, budget - work, 0);
  work += res.work;
  if (res.solution) return { grid: res.solution, solved: true, work };
  return { grid, solved: false, work };
}

// ---------------------------------------------------------------------------
// Driver: the whole set in one run, one work budget per puzzle, sized by the
// puzzle. The generator's tiers make the size the honest predictor of cost:
// small puzzles (15-30 a side) settle in a few hundred line solves, medium
// ones (40-50) need up to ~100k, and large ones (60-70) resist this approach
// even at 2M, so they get a modest budget instead of eating the whole run.
// Every instance is written, solved or not, so the set is always fully
// answered in the stated format.
// ---------------------------------------------------------------------------

// Work budget (line solves) for one puzzle, by its cell count. Calibrated on
// the practice set and three drawn sets: medium puzzles solve inside 120k,
// large ones fail at 80k and at 2M alike, so a larger budget there only burns
// wall clock. The work count (not the clock) is what decides, so two runs
// agree byte for byte.
function budgetFor(puzzle: Puzzle): number {
  const cells = puzzle.width * puzzle.height;
  if (cells <= 1000) return 5000;
  if (cells <= 2600) return 120000;
  return 50000;
}

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const ids = readdirSync(I).sort();
const puzzles = ids.map((id) => ({ id, puzzle: readPuzzle(readFileSync(join(I, id, 'puzzle.txt'), 'utf8')) }));
const grids: Int8Array[] = puzzles.map((p) => new Int8Array(p.puzzle.width * p.puzzle.height));
const solved: boolean[] = puzzles.map(() => false);
let totalWork = 0;

for (let i = 0; i < puzzles.length; i++) {
  const budget = budgetFor(puzzles[i].puzzle);
  const res = solvePuzzle(puzzles[i].puzzle, budget);
  totalWork += res.work;
  grids[i] = res.grid;
  if (res.solved) solved[i] = true;
  process.stderr.write(`${puzzles[i].id} ${res.solved ? 'solved' : 'unsolved'} work=${res.work} budget=${budget}\n`);
}

for (let i = 0; i < puzzles.length; i++) {
  mkdirSync(join(O, puzzles[i].id), { recursive: true });
  writeFileSync(join(O, puzzles[i].id, 'solution.txt'), gridText(puzzles[i].puzzle, grids[i]));
}
process.stderr.write(`solved ${solved.filter(Boolean).length}/${puzzles.length} totalWork=${totalWork}\n`);
