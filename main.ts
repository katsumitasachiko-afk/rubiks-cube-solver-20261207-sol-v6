// Axis Orchard VII (v6): compact normalized tails and balanced subgroup bridges.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { decode, replay, solved, moveName, inverse, invertMoves, rotations, rotated, initialize, initializeCorners, simplify, twoPhase } from './cube.ts';
import { finishSet,deepen } from './finish.ts';
import { finishTailSet,finishBalancedSet } from './tails.ts';
export { decode, turn, replay, solved } from './cube.ts';
const PRE_MOVES = [3, 5, 6, 8, 12, 14, 15, 17];

export function solve(root) {
  if (solved(root)) return [];
  let answer = twoPhase(root, 31, 3000000, true, 12).moves;
  if (!answer) answer = twoPhase(root, 31, 30000000, true, 12).moves;
  if (!answer) throw new Error('Initial solution budget exhausted');
  const views = [];
  function accept(moves, rotation, side) {
    const sequence = side ? invertMoves(moves) : moves;
    const mapped = sequence.map(m => rotation.back[(m / 3) | 0] * 3 + m % 3);
    if (mapped.length < answer.length) answer = mapped;
  }
  for (const rotation of rotations) {
    const view = rotated(root, rotation);
    for (let side = 0; side < 2; side++) {
      const cube = side ? inverse(view) : view;
      // Each shifted view is reused by both complementary traversals.
      const shifted = PRE_MOVES.map(m => ({ m, cube: inverse(replay(inverse(cube), invertMoves([m]))) }));
      views.push({ cube, rotation, side, shifted });
    }
  }
  for (const order of [0, 1]) {
    const scale = 1;
    for (const { cube, rotation, side } of views) {
      if (answer.length <= 14) break;
      const improved = twoPhase(cube, answer.length, 1000000 * scale, false, 18, order).moves;
      if (improved) accept(improved, rotation, side);
    }
    for (const { rotation, side, shifted } of views) {
      for (const { m, cube } of shifted) {
        if (answer.length <= 14) break;
        // Solving P^-1 C produces S, so C S P is the identity.
        const found = twoPhase(cube, answer.length + 1, 200000 * scale, false, 18, order).moves;
        if (found) accept(simplify(found.concat(m)), rotation, side);
      }
    }
  }
  if (answer.length >= 18) {
    const corners = initializeCorners();
    for (const { cube, rotation, side } of views) {
      if (!side || answer.length <= 17) continue;
      // Spend the additional work on the longest computed incumbents.
      const budget = answer.length >= 19 ? 1500000 : 250000;
      const improved = twoPhase(cube, answer.length, budget, false, 18, 0, corners).moves;
      if (improved) accept(improved, rotation, side);
    }
  }
  if (!solved(replay(root, answer))) throw new Error('Internal solution replay failed');
  return answer;
}

function main() {
  process.umask(0o022);
  const input = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  initialize();
  deepen();
  const instances = [];
  for (const id of readdirSync(input, { withFileTypes: true }).filter(d => d.isDirectory() && /^i\d{3}$/.test(d.name)).map(d => d.name).sort()) {
    const cube = decode(readFileSync(join(input, id, 'cube.txt'), 'utf8'));
    instances.push({ id, cube, answer: solve(cube) });
  }
  finishSet(instances);
  finishTailSet(instances);
  finishBalancedSet(instances);
  for (const { id, cube, answer: moves } of instances) {
    if (!solved(replay(cube, moves))) throw new Error('Final solution replay failed');
    mkdirSync(join(output, id), { recursive: true, mode: 0o755 });
    writeFileSync(join(output, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n', { mode: 0o644 });
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
