// Seeded randomness only. Never Math.random(): a frame must look the same every time it is rendered,
// on any machine, in any order. Use random() from "remotion" for one-off values, or mulberry32 for a stream.

export const mulberry32 = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// A fixed list of n values in [0, 1) for a given seed.
export const seededList = (seed: number, n: number): number[] => {
  const next = mulberry32(seed);
  return Array.from({ length: n }, () => next());
};
