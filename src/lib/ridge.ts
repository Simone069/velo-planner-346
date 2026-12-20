/**
 * A made-up elevation line for decoration: a few sines of different length added up, from a fixed seed,
 * so the same picture is drawn every time. It is computed on the server and passed down as text.
 */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Ridge {
  /** Path data for the line. */
  line: string;
  /** The same line closed along the bottom, for a fill. */
  area: string;
  /** Where along the line (0 to 1) it is at height `y` (0 top to 1 bottom), for the points of the line. */
  points: [number, number][];
}

export function ridge(seed: number, width: number, height: number, steps = 240): Ridge {
  const rand = seeded(seed);
  const waves = Array.from({ length: 7 }, (_, k) => ({
    f: (k + 1) * (0.7 + rand() * 0.7),
    a: (1 / (k + 1) ** 0.9) * (0.6 + rand() * 0.8),
    p: rand() * Math.PI * 2,
  }));
  const raw = Array.from({ length: steps + 1 }, (_, i) => {
    const t = (i / steps) * Math.PI * 2;
    // A slow rise across the line, so it reads as a ride that goes somewhere.
    return waves.reduce((s, w) => s + w.a * Math.sin(w.f * t + w.p), 0) + (i / steps) * 0.7;
  });
  const lo = Math.min(...raw);
  const hi = Math.max(...raw);
  const points = raw.map((v, i): [number, number] => [
    Math.round((i / steps) * width * 10) / 10,
    Math.round(height * (0.08 + 0.84 * (1 - (v - lo) / (hi - lo))) * 10) / 10,
  ]);
  const line = "M" + points.map(([x, y]) => `${x} ${y}`).join("L");
  return { line, area: `${line}L${width} ${height}L0 ${height}Z`, points };
}
