import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const UNKNOWN = 0;
const FILLED = 1;
const EMPTY = 2;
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
for (let i = 0; i <= L; i++) fwd[i] = noFilled(0, i) ? 1 : 0;
for (let j = 1; j <= k; j++) {
const len = clue[j - 1];
const base = j * fs;
const prev = (j - 1) * fs;
fwd[base] = 0; 
for (let i = 1; i <= L; i++) {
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
for (let i = 0; i <= L; i++) bwd[k * bs + i] = noFilled(i, L) ? 1 : 0;
for (let j = k - 1; j >= 0; j--) {
const len = clue[j];
const base = j * bs;
const next = (j + 1) * bs;
bwd[base + L] = 0; 
bwd[base + L + 1] = 0;
for (let i = L - 1; i >= 0; i--) {
let ok = line[i] !== FILLED && bwd[base + i + 1] === 1;
const e = i + len;
if (!ok && e <= L && noEmpty(i, e)) {
if (j === k - 1) ok = bwd[k * bs + e] === 1;
else ok = e < L && line[e] !== FILLED && bwd[next + e + 1] === 1;
}
bwd[base + i] = ok ? 1 : 0;
}
}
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
type Puzzle = { width: number; height: number; rows: number[][]; cols: number[][] };
function readPuzzle(text: string): Puzzle {
const lines = text.trim().split(/\r?\n/);
const [width, height] = lines[0].trim().split(/\s+/).map(Number);
const clue = (l: string): number[] => {
const t = l.trim();
return !t || t === '0' ? [] : t.split(/\s+/).map(Number);
};
const rows = lines.slice(1, 1 + height).map(clue);
const cols = lines.slice(1 + height, 1 + height + width).map(clue);
return { width, height, rows, cols };
}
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
if (unknown === 0) {
if (!sameClue(lineClue(grid, y * W, W, 1), puzzle.rows[y])) return { status: 'contradiction', work };
continue;
}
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
if (unknown === 0) {
if (!sameClue(lineClue(grid, x, H, W), puzzle.cols[x])) return { status: 'contradiction', work };
continue;
}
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
function probe(
puzzle: Puzzle,
grid: Int8Array,
budget: number,
initRowDirty?: Uint8Array,
initColDirty?: Uint8Array,
): Settle {
let work = 0;
let r = propagate(puzzle, grid, budget, initRowDirty, initColDirty);
work += r.work;
if (r.status !== 'stuck' || work > budget) return { status: r.status, work };
const W = puzzle.width;
const H = puzzle.height;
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
if (work > budget) return { status: 'stuck', work };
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
const dr = new Uint8Array(H);
const dc = new Uint8Array(W);
for (let i = 0; i < grid.length; i++) {
if (grid[i] === UNKNOWN && a.grid[i] !== UNKNOWN && a.grid[i] === b.grid[i]) {
grid[i] = a.grid[i];
dr[(i / W) | 0] = 1;
dc[i % W] = 1;
changed = true;
}
}
if (changed) {
r = propagate(puzzle, grid, budget - work, dr, dc);
work += r.work;
if (r.status !== 'stuck') return { status: r.status, work };
}
}
if (changed) moved = true;
}
}
return { status: 'stuck', work };
}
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
const W = puzzle.width;
const H = puzzle.height;
const dr = new Uint8Array(H);
const dc = new Uint8Array(W);
dr[(cell / W) | 0] = 1;
dc[cell % W] = 1;
const r = depth + 1 <= 1 ? probe(puzzle, g, budget - work, dr, dc) : propagate(puzzle, g, budget - work, dr, dc);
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
const BP_WORK_PER_LINE = 4;
const BP_MSG_CLAMP = 10;
const BP_MU_CLAMP = 30;
const BP_WARMUP_ITERS = 25;
const BP_REFRESH_ITERS = 3;
const BP_RESIDUAL_MAX = 350;
type BpSchedule = {
damp: number; batchCap: number; gamma: number;
rho0: number; rho1: number; 
colFirst: boolean; spread: boolean; thresh: number;
initNoise: number; jitter: number; seed: number;
};
const BP_SCHEDULES: BpSchedule[] = [
{ damp: 0.5,  batchCap: 50,  gamma: 0,     rho0: 1.0,  rho1: 1.0,  colFirst: false, spread: false, thresh: 10, initNoise: 0,    jitter: 0,   seed: 1 },
{ damp: 0.5,  batchCap: 50,  gamma: 0,     rho0: 0.92, rho1: 0.92, colFirst: false, spread: true,  thresh: 10, initNoise: 0.2,  jitter: 0.5, seed: 2 },
{ damp: 0.4,  batchCap: 25,  gamma: 0,     rho0: 0.95, rho1: 0.95, colFirst: true,  spread: true,  thresh: 12, initNoise: 0.3,  jitter: 0.5, seed: 3 },
{ damp: 0.6,  batchCap: 100, gamma: 0.002, rho0: 0.85, rho1: 0.96, colFirst: false, spread: false, thresh: 10, initNoise: 0.2,  jitter: 1.0, seed: 4 },
{ damp: 0.45, batchCap: 10,  gamma: 0.004, rho0: 0.88, rho1: 0.95, colFirst: true,  spread: true,  thresh: 14, initNoise: 0.4,  jitter: 0.5, seed: 5 },
{ damp: 0.55, batchCap: 50,  gamma: 0.002, rho0: 0.90, rho1: 0.90, colFirst: false, spread: true,  thresh: 16, initNoise: 0.1,  jitter: 1.0, seed: 6 },
{ damp: 0.35, batchCap: 25,  gamma: 0,     rho0: 0.95, rho1: 0.95, colFirst: true,  spread: false, thresh: 10, initNoise: 0.3,  jitter: 0,   seed: 7 },
{ damp: 0.65, batchCap: 100, gamma: 0.004, rho0: 0.85, rho1: 0.85, colFirst: false, spread: true,  thresh: 12, initNoise: 0.2,  jitter: 0.5, seed: 8 },
];
function hash32(x: number): number {
let h = (x ^ 0x9e3779b9) >>> 0;
h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
h = (h ^ (h >>> 16)) >>> 0;
return h;
}
function hash01(seed: number, i: number): number {
return hash32((Math.imul(seed, 374761393) + Math.imul(i, 668265263)) | 0) / 4294967296;
}
let bpCapL = 70;
let bpCapK = 36;
let bpFwd = new Float64Array((bpCapK + 1) * (bpCapL + 1));
let bpBwd = new Float64Array((bpCapK + 1) * (bpCapL + 2));
let bpAF = new Float64Array(bpCapL);
let bpAE = new Float64Array(bpCapL);
let bpPrefLogAF = new Float64Array(bpCapL + 1);
let bpPrefAE = new Float64Array(bpCapL + 1);
let bpSuffAE = new Float64Array(bpCapL + 1);
let bpEmptyFixed = new Int32Array(bpCapL + 1);
let bpLamEff = new Float64Array(bpCapL);
let bpLineBuf = new Int8Array(bpCapL);
let bpLamBuf = new Float64Array(bpCapL);
let bpBelBuf = new Float64Array(bpCapL);
let bpOutBuf = new Float64Array(bpCapL);
function ensureBpScratch(L: number, k: number): void {
if (L <= bpCapL && k <= bpCapK) return;
bpCapL = Math.max(L, bpCapL);
bpCapK = Math.max(k, bpCapK);
bpFwd = new Float64Array((bpCapK + 1) * (bpCapL + 1));
bpBwd = new Float64Array((bpCapK + 1) * (bpCapL + 2));
bpAF = new Float64Array(bpCapL);
bpAE = new Float64Array(bpCapL);
bpPrefLogAF = new Float64Array(bpCapL + 1);
bpPrefAE = new Float64Array(bpCapL + 1);
bpSuffAE = new Float64Array(bpCapL + 1);
bpEmptyFixed = new Int32Array(bpCapL + 1);
bpLamEff = new Float64Array(bpCapL);
bpLineBuf = new Int8Array(bpCapL);
bpLamBuf = new Float64Array(bpCapL);
bpBelBuf = new Float64Array(bpCapL);
bpOutBuf = new Float64Array(bpCapL);
}
function lineMessages(
line: Int8Array,
clue: number[],
lambda: Float64Array,
gamma: number,
belief: Float64Array,
out: Float64Array,
): boolean {
const L = line.length;
const k = clue.length;
ensureBpScratch(L, k);
bpEmptyFixed[0] = 0;
bpPrefLogAF[0] = 0;
bpPrefAE[0] = 1;
for (let c = 0; c < L; c++) {
if (line[c] === FILLED) {
bpAF[c] = 1;
bpAE[c] = 0;
} else if (line[c] === EMPTY) {
bpAF[c] = 0;
bpAE[c] = 1;
} else {
let lam = lambda[c] + gamma * belief[c];
if (lam > 30) lam = 30;
else if (lam < -30) lam = -30;
bpLamEff[c] = lam;
const pF = 1 / (1 + Math.exp(-lam));
bpAF[c] = 2 * pF;
bpAE[c] = 2 * (1 - pF);
}
bpEmptyFixed[c + 1] = bpEmptyFixed[c] + (line[c] === EMPTY ? 1 : 0);
bpPrefLogAF[c + 1] = bpPrefLogAF[c] + (bpAF[c] > 0 ? Math.log(bpAF[c]) : 0);
bpPrefAE[c + 1] = bpPrefAE[c] * bpAE[c];
}
bpSuffAE[L] = 1;
for (let c = L - 1; c >= 0; c--) bpSuffAE[c] = bpSuffAE[c + 1] * bpAE[c];
const fs = L + 1;
const bs = L + 2;
for (let i = 0; i <= L; i++) bpFwd[i] = bpPrefAE[i];
for (let j = 1; j <= k; j++) {
const len = clue[j - 1];
const base = j * fs;
const prev = (j - 1) * fs;
bpFwd[base] = 0;
for (let i = 1; i <= L; i++) {
let v = bpFwd[base + i - 1] * bpAE[i - 1];
const s = i - len;
if (s >= 0 && bpEmptyFixed[i] - bpEmptyFixed[s] === 0) {
const prod = Math.exp(bpPrefLogAF[i] - bpPrefLogAF[s]);
if (j === 1) v += bpFwd[s] * prod;
else if (s >= 1) v += bpFwd[prev + s - 1] * bpAE[s - 1] * prod;
}
bpFwd[base + i] = v;
}
}
const Z = bpFwd[k * fs + L];
if (!(Z > 0) || !Number.isFinite(Z)) return false;
for (let i = 0; i <= L; i++) bpBwd[k * bs + i] = bpSuffAE[i];
bpBwd[k * bs + L + 1] = 0;
for (let j = k - 1; j >= 0; j--) {
const len = clue[j];
const base = j * bs;
const next = (j + 1) * bs;
bpBwd[base + L] = 0;
bpBwd[base + L + 1] = 0;
for (let i = L - 1; i >= 0; i--) {
let v = bpBwd[base + i + 1] * bpAE[i];
const e = i + len;
if (e <= L && bpEmptyFixed[e] - bpEmptyFixed[i] === 0) {
const prod = Math.exp(bpPrefLogAF[e] - bpPrefLogAF[i]);
if (j === k - 1) v += prod * bpBwd[k * bs + e];
else if (e < L) v += prod * bpAE[e] * bpBwd[next + e + 1];
}
bpBwd[base + i] = v;
}
}
for (let c = 0; c < L; c++) {
if (line[c] !== UNKNOWN) {
out[c] = 0;
continue;
}
let sum = 0;
for (let j = 0; j <= k; j++) sum += bpFwd[j * fs + c] * bpBwd[j * bs + c + 1];
const ZE = bpAE[c] * sum;
const ZF = Z - ZE;
let mu: number;
if (!(ZE > 0)) mu = BP_MU_CLAMP;
else if (!(ZF > 0)) mu = -BP_MU_CLAMP;
else {
mu = Math.log(ZF / ZE);
if (mu > BP_MU_CLAMP) mu = BP_MU_CLAMP;
else if (mu < -BP_MU_CLAMP) mu = -BP_MU_CLAMP;
}
out[c] = mu - bpLamEff[c];
}
return true;
}
function bpIterate(
puzzle: Puzzle,
grid: Int8Array,
msgR2C: Float64Array,
msgC2R: Float64Array,
rawR2C: Float64Array,
rawC2R: Float64Array,
belief: Float64Array,
rawBelief: Float64Array,
damp: number,
rho: number,
gamma: number,
colFirst: boolean,
): { ok: boolean; work: number } {
const W = puzzle.width;
const H = puzzle.height;
let work = 0;
const sweepRows = (): boolean => {
for (let y = 0; y < H; y++) {
let unk = 0;
for (let x = 0; x < W; x++) if (grid[y * W + x] === UNKNOWN) unk++;
if (unk === 0) continue;
for (let x = 0; x < W; x++) {
bpLineBuf[x] = grid[y * W + x];
bpLamBuf[x] = msgC2R[y * W + x];
bpBelBuf[x] = belief[y * W + x];
}
if (!lineMessages(bpLineBuf.subarray(0, W), puzzle.rows[y], bpLamBuf, gamma, bpBelBuf, bpOutBuf)) {
return false;
}
work += BP_WORK_PER_LINE;
for (let x = 0; x < W; x++) {
if (grid[y * W + x] !== UNKNOWN) continue;
const raw = damp * msgR2C[y * W + x] + (1 - damp) * (rho * bpOutBuf[x]);
rawR2C[y * W + x] = raw;
let m = raw;
if (m > BP_MSG_CLAMP) m = BP_MSG_CLAMP;
else if (m < -BP_MSG_CLAMP) m = -BP_MSG_CLAMP;
msgR2C[y * W + x] = m;
}
}
return true;
};
const sweepCols = (): boolean => {
for (let x = 0; x < W; x++) {
let unk = 0;
for (let y = 0; y < H; y++) if (grid[y * W + x] === UNKNOWN) unk++;
if (unk === 0) continue;
for (let y = 0; y < H; y++) {
bpLineBuf[y] = grid[y * W + x];
bpLamBuf[y] = msgR2C[y * W + x];
bpBelBuf[y] = belief[y * W + x];
}
if (!lineMessages(bpLineBuf.subarray(0, H), puzzle.cols[x], bpLamBuf, gamma, bpBelBuf, bpOutBuf)) {
return false;
}
work += BP_WORK_PER_LINE;
for (let y = 0; y < H; y++) {
if (grid[y * W + x] !== UNKNOWN) continue;
const raw = damp * msgC2R[y * W + x] + (1 - damp) * (rho * bpOutBuf[y]);
rawC2R[y * W + x] = raw;
let m = raw;
if (m > BP_MSG_CLAMP) m = BP_MSG_CLAMP;
else if (m < -BP_MSG_CLAMP) m = -BP_MSG_CLAMP;
msgC2R[y * W + x] = m;
}
}
return true;
};
if (colFirst) {
if (!sweepCols()) return { ok: false, work };
if (!sweepRows()) return { ok: false, work };
} else {
if (!sweepRows()) return { ok: false, work };
if (!sweepCols()) return { ok: false, work };
}
for (let i = 0; i < grid.length; i++) {
belief[i] = msgR2C[i] + msgC2R[i];
rawBelief[i] = rawR2C[i] + rawC2R[i];
}
return { ok: true, work };
}
function countUnknown(grid: Int8Array): number {
let n = 0;
for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) n++;
return n;
}
function bpDecimate(
puzzle: Puzzle,
gridIn: Int8Array,
budget: number,
schedule: BpSchedule,
): { status: 'solved' | 'stuck' | 'contradiction'; grid: Int8Array; work: number; unknown: number; belief: Float64Array; rawBelief: Float64Array; earlyHandoff: boolean } {
const W = puzzle.width;
const H = puzzle.height;
const N = W * H;
const grid = gridIn.slice();
const msgR2C = new Float64Array(N);
const msgC2R = new Float64Array(N);
const rawR2C = new Float64Array(N);
const rawC2R = new Float64Array(N);
const belief = new Float64Array(N);
const rawBelief = new Float64Array(N);
if (schedule.initNoise > 0) {
for (let i = 0; i < N; i++) {
msgR2C[i] = (hash01(schedule.seed, i) * 2 - 1) * schedule.initNoise;
msgC2R[i] = (hash01(schedule.seed, i + 1000003) * 2 - 1) * schedule.initNoise;
rawR2C[i] = msgR2C[i];
rawC2R[i] = msgC2R[i];
}
}
let work = 0;
let totalIter = 0;
const gammaFor = (): number => (totalIter >= 25 ? schedule.gamma : 0);
const rhoFor = (): number => {
const t = totalIter >= BP_WARMUP_ITERS ? 1 : totalIter / BP_WARMUP_ITERS;
return schedule.rho0 + (schedule.rho1 - schedule.rho0) * t;
};
const iterate = (): { ok: boolean; work: number } => {
const r = bpIterate(puzzle, grid, msgR2C, msgC2R, rawR2C, rawC2R, belief, rawBelief, schedule.damp, rhoFor(), gammaFor(), schedule.colFirst);
totalIter++;
return r;
};
const ret = (status: 'solved' | 'stuck' | 'contradiction', earlyHandoff = false) => ({
status, grid, work, unknown: countUnknown(grid), belief, rawBelief, earlyHandoff,
});
for (let it = 0; it < BP_WARMUP_ITERS; it++) {
const r = iterate();
work += r.work;
if (!r.ok) return ret('contradiction');
if (work > budget) return ret('stuck');
}
for (let round = 0; round < 200; round++) {
if (work > budget) return ret('stuck');
const unk = countUnknown(grid);
if (unk === 0) {
return ret(verify(puzzle, grid) ? 'solved' : 'contradiction');
}
if (unk <= BP_RESIDUAL_MAX) return ret('stuck');
{
const cand = grid.slice();
for (let i = 0; i < N; i++) if (cand[i] === UNKNOWN) cand[i] = rawBelief[i] >= 0 ? FILLED : EMPTY;
if (verify(puzzle, cand)) {
grid.set(cand);
return ret('solved');
}
}
const idx: number[] = [];
for (let i = 0; i < N; i++) if (grid[i] === UNKNOWN) idx.push(i);
const rankKey = (i: number): number =>
Math.abs(rawBelief[i]) + (schedule.jitter > 0 ? schedule.jitter * hash01(schedule.seed, i) : 0);
idx.sort((a, b) => {
const d = rankKey(b) - rankKey(a);
return d !== 0 ? d : a - b;
});
let K = 0;
while (K < idx.length && Math.abs(rawBelief[idx[K]]) >= schedule.thresh) K++;
if (K > schedule.batchCap) K = schedule.batchCap;
if (K === 0) {
if (unk <= 600) return ret('stuck', true);
K = 1;
}
let batch: number[];
if (schedule.spread && K > 1) {
const usedRow = new Uint8Array(H);
const usedCol = new Uint8Array(W);
batch = [];
for (let t = 0; t < K && batch.length < K; t++) {
const cell = idx[t];
const y = (cell / W) | 0;
const x = cell % W;
if (usedRow[y] || usedCol[x]) continue;
usedRow[y] = 1;
usedCol[x] = 1;
batch.push(cell);
}
if (batch.length === 0) batch = [idx[0]];
} else {
batch = idx.slice(0, K);
}
const effK = batch.length;
const base = grid.slice();
let committed = false;
for (let attempt = 0; attempt < 3 && !committed; attempt++) {
if (attempt === 1 && effK === 1) continue;
grid.set(base);
const take = attempt === 0 ? effK : 1;
const flip = attempt === 2;
const dr = new Uint8Array(H);
const dc = new Uint8Array(W);
for (let t = 0; t < take; t++) {
const cell = batch[t];
let v = rawBelief[cell] >= 0 ? FILLED : EMPTY;
if (flip) v = v === FILLED ? EMPTY : FILLED;
grid[cell] = v;
dr[(cell / W) | 0] = 1;
dc[cell % W] = 1;
}
const r = propagate(puzzle, grid, budget - work, dr, dc);
work += r.work;
if (r.status === 'solved') return ret('solved');
if (r.status === 'contradiction') {
if (attempt === 2) return ret('contradiction');
continue;
}
committed = true;
}
if (!committed) return ret('contradiction');
const refreshIters = effK === 1 ? 2 : BP_REFRESH_ITERS;
for (let it = 0; it < refreshIters; it++) {
const r = iterate();
work += r.work;
if (!r.ok) return ret('contradiction');
if (work > budget) return ret('stuck');
}
}
return ret('stuck');
}
function bpGuidedDfs(
puzzle: Puzzle,
grid: Int8Array,
budget: number,
belief: Float64Array,
depth: number,
): { solution: Int8Array | null; work: number } {
let work = 0;
let best = -1;
let bestAbs = -1;
for (let i = 0; i < grid.length; i++) {
if (grid[i] !== UNKNOWN) continue;
const a = Math.abs(belief[i]);
if (a > bestAbs) {
bestAbs = a;
best = i;
}
}
if (best < 0) return { solution: null, work };
const order = belief[best] >= 0 ? [FILLED, EMPTY] : [EMPTY, FILLED];
const W = puzzle.width;
const H = puzzle.height;
for (const v of order) {
const g = grid.slice();
g[best] = v;
const dr = new Uint8Array(H);
const dc = new Uint8Array(W);
dr[(best / W) | 0] = 1;
dc[best % W] = 1;
const r = propagate(puzzle, g, budget - work, dr, dc);
work += r.work;
if (work > budget) return { solution: null, work };
if (r.status === 'solved') return { solution: g, work };
if (r.status === 'contradiction') continue;
const res = bpGuidedDfs(puzzle, g, budget - work, belief, depth + 1);
work += res.work;
if (res.solution) return { solution: res.solution, work };
if (work > budget) return { solution: null, work };
}
return { solution: null, work };
}
function bpOneSchedule(
puzzle: Puzzle,
grid: Int8Array,
decimateCap: number,
probeBudget: number,
schedule: BpSchedule,
): { grid: Int8Array; solved: boolean; work: number } {
let work = 0;
const res = bpDecimate(puzzle, grid, decimateCap, schedule);
work += res.work;
if (res.status === 'solved') return { grid: res.grid, solved: true, work };
if (res.status === 'contradiction') return { grid, solved: false, work };
if (res.unknown > 0 && (res.unknown <= BP_RESIDUAL_MAX || res.earlyHandoff)) {
const pg = res.grid.slice();
const rem = probeBudget - work;
if (rem <= 0) return { grid, solved: false, work };
const resCap = Math.min(60000, Math.floor(rem / 2));
const probeCap = Math.floor(resCap / 2);
const dfsCap = resCap - probeCap;
const pr = probe(puzzle, pg, probeCap);
work += pr.work;
if (pr.status === 'solved') return { grid: pg, solved: true, work };
if (pr.status === 'contradiction') return { grid, solved: false, work };
const d = bpGuidedDfs(puzzle, pg, dfsCap, res.rawBelief, 0);
work += d.work;
if (d.solution) return { grid: d.solution, solved: true, work };
}
return { grid, solved: false, work };
}
function solveWithBp(
puzzle: Puzzle,
grid: Int8Array,
budget: number,
startIdx = 0,
): { grid: Int8Array; solved: boolean; work: number } {
let work = 0;
const n = BP_SCHEDULES.length;
for (let s = startIdx; s < n; s++) {
if (work >= budget) break;
const cap = Math.floor((budget - work) / (n - s));
const r = bpOneSchedule(puzzle, grid, cap, budget - work, BP_SCHEDULES[s]);
work += r.work;
if (r.solved) return { grid: r.grid, solved: true, work };
}
return { grid, solved: false, work };
}
function solvePuzzle(puzzle: Puzzle, budget: number): { grid: Int8Array; solved: boolean; work: number } {
const cells = puzzle.width * puzzle.height;
const grid = new Int8Array(cells);
let work = 0;
const r0 = propagate(puzzle, grid, budget);
work += r0.work;
if (r0.status === 'solved') return { grid, solved: true, work };
if (r0.status === 'contradiction') return { grid, solved: false, work };
if (cells <= 1000) {
const rp = probe(puzzle, grid, budget - work);
work += rp.work;
if (rp.status === 'solved') return { grid, solved: true, work };
if (rp.status === 'contradiction') return { grid, solved: false, work };
const res = dfs(puzzle, grid, budget - work, 0);
work += res.work;
if (res.solution) return { grid: res.solution, solved: true, work };
return { grid, solved: false, work };
}
if (cells <= 2600) {
const b0 = bpOneSchedule(puzzle, grid, 45000, Math.min(75000, budget - work), BP_SCHEDULES[0]);
work += b0.work;
if (b0.solved) return { grid: b0.grid, solved: true, work };
if (work >= budget) return { grid, solved: false, work };
const b1 = bpOneSchedule(puzzle, grid, 45000, Math.min(75000, budget - work), BP_SCHEDULES[1]);
work += b1.work;
if (b1.solved) return { grid: b1.grid, solved: true, work };
if (work >= budget) return { grid, solved: false, work };
const pdBudget = Math.min(80000, budget - work);
const rp = probe(puzzle, grid, pdBudget);
work += rp.work;
if (rp.status === 'solved') return { grid, solved: true, work };
if (rp.status === 'contradiction') return { grid, solved: false, work };
const dfsCap = Math.min(80000 - rp.work, budget - work);
if (dfsCap > 0) {
const res = dfs(puzzle, grid, dfsCap, 0);
work += res.work;
if (res.solution) return { grid: res.solution, solved: true, work };
}
if (work >= budget) return { grid, solved: false, work };
const b = solveWithBp(puzzle, grid, budget - work, 2);
work += b.work;
if (b.solved) return { grid: b.grid, solved: true, work };
return { grid, solved: false, work };
}
const b = solveWithBp(puzzle, grid, budget - work);
work += b.work;
if (b.solved) return { grid: b.grid, solved: true, work };
return { grid, solved: false, work };
}
function budgetFor(puzzle: Puzzle): number {
const cells = puzzle.width * puzzle.height;
if (cells <= 1000) return 5000;
if (cells <= 2600) return 200000;
return 400000;
}
const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const ids = readdirSync(I, { withFileTypes: true })
.filter((d) => d.isDirectory())
.map((d) => d.name)
.sort();
const puzzles = ids.map((id) => ({ id, puzzle: readPuzzle(readFileSync(join(I, id, 'puzzle.txt'), 'utf8')) }));
const grids: Int8Array[] = puzzles.map((p) => new Int8Array(p.puzzle.width * p.puzzle.height));
const solved: boolean[] = puzzles.map(() => false);
let totalWork = 0;
const SET_BUDGET = 2200000;
let pool = SET_BUDGET;
for (let i = 0; i < puzzles.length; i++) {
const base = budgetFor(puzzles[i].puzzle);
const cells = puzzles[i].puzzle.width * puzzles[i].puzzle.height;
let budget = base;
if (cells > 2600) {
const remainingLarge = puzzles.slice(i).filter((p) => p.puzzle.width * p.puzzle.height > 2600).length;
const reserve = (remainingLarge - 1) * 400000;
budget = Math.min(700000, Math.max(Math.floor(pool / remainingLarge), pool - reserve));
}
if (budget > pool) budget = pool;
if (budget < 0) budget = 0;
const res = solvePuzzle(puzzles[i].puzzle, budget);
totalWork += res.work;
pool -= res.work;
if (pool < 0) pool = 0;
grids[i] = res.grid;
if (res.solved) solved[i] = true;
process.stderr.write(`${puzzles[i].id} ${res.solved ? 'solved' : 'unsolved'} work=${res.work} budget=${budget}\n`);
}
for (let i = 0; i < puzzles.length; i++) {
mkdirSync(join(O, puzzles[i].id), { recursive: true });
writeFileSync(join(O, puzzles[i].id, 'solution.txt'), gridText(puzzles[i].puzzle, grids[i]));
}
process.stderr.write(`solved ${solved.filter(Boolean).length}/${puzzles.length} totalWork=${totalWork}\n`);
