/**
 * Works out the numbers in src/engine/crowd.ts: the scores of a hundred
 * players, by estimate, until there are real ones to count.
 *
 *   npx vite-node scripts/estimate-crowd.ts
 */

/** Share of players, how far down each list they usually reach, how often they are wrong. */
const PLAYERS = [
  { share: 0.12, best: 0.03, other: 0.03, wrong: 0, leans: false }, // only the obvious names
  { share: 0.4, best: 0.15, other: 0.15, wrong: 0.15, leans: false }, // casual
  { share: 0.3, best: 0.4, other: 0.08, wrong: 0.12, leans: true }, // follows one sport
  { share: 0.13, best: 0.35, other: 0.35, wrong: 0.08, leans: false }, // good at both
  { share: 0.05, best: 0.65, other: 0.65, wrong: 0.04, leans: false }, // expert
];
const RUNS = 200_000;

let seed = 7;
const random = () => (seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32;
/** Evens out the lumps that come from everybody playing one of five ways. */
const smoothing = () => 30 * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

const scores: number[] = [];
for (const { share, best, other, wrong, leans } of PLAYERS) {
  for (let i = 0; i < share * RUNS; i++) {
    const inBest = leans || random() < 0.5 ? 3 : 2;
    const sides: [number, number] = [0, 0];
    for (let k = 0; k < 5; k++) {
      const side = k < inBest ? 0 : 1;
      if (random() < wrong) continue;
      sides[side] += 10 + 90 * Math.min(1, -Math.log(1 - random()) * (side ? other : best));
    }
    scores.push(Math.max(0, Math.round(sides[0] + sides[1] + Math.min(...sides) + smoothing())));
  }
}
scores.sort((a, b) => a - b);
console.log(Array.from({ length: 100 }, (_, i) => scores[Math.floor(((i + 0.5) / 100) * scores.length)]).join(', '));
