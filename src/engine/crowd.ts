/**
 * What a hundred players would score, lowest first. An ESTIMATE, made by
 * `scripts/estimate-crowd.ts`: nobody's scores are collected. Wherever the page
 * uses it, it says so. Swap in real scores once there are some to count.
 */
export const CROWD: readonly number[] = [
  13, 31, 40, 47, 52, 57, 61, 64, 67, 70, 73, 76, 78, 81, 83, 85, 87, 89, 91, 93,
  95, 97, 99, 101, 103, 105, 107, 108, 110, 112, 114, 116, 117, 119, 121, 123, 125, 126, 128, 130,
  132, 134, 136, 138, 139, 141, 143, 145, 147, 149, 151, 153, 155, 157, 159, 161, 163, 165, 167, 170,
  172, 174, 176, 179, 181, 183, 186, 188, 191, 193, 196, 199, 202, 205, 208, 211, 214, 218, 221, 225,
  229, 233, 237, 242, 246, 252, 257, 263, 270, 277, 286, 295, 306, 318, 333, 352, 376, 406, 445, 519,
];

/** How many players in a hundred a score beats. Never all hundred: you are one of them. */
export function beats(total: number): number {
  return Math.min(99, CROWD.filter((score) => score < total).length);
}
