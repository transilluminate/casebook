/** Where a tank's level settles. Pure (tests/validator/visuals.test.ts). */

export const LOW = 0.35;
export const HIGH = 0.7;

/** Where the level settles: tap over drain, with "usual" (1 and 1) in the middle of the working band. */
export const tankLevel = (inflow: number, outflow: number) => Math.min(0.97, Math.max(0.03, (0.5 * inflow) / outflow));
export const tankBand = (level: number): 0 | 1 | 2 => (level < LOW ? 0 : level > HIGH ? 2 : 1);
