import { simplify } from "./geo";
import type { Coordinate } from "./types";

const xml = (s: string) =>
  s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function toGpx(name: string, line: Coordinate[]): string {
  const points = line
    .map(([lng, lat, ele]) =>
      `<trkpt lat="${lat}" lon="${lng}">${ele === undefined ? "" : `<ele>${ele}</ele>`}</trkpt>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Veloroute Planner" xmlns="http://www.topografix.com/GPX/1/1">
<trk><name>${xml(name)}</name><trkseg>
${points}
</trkseg></trk>
</gpx>
`;
}

/** One WKT line, which Google My Maps draws as a path rather than loose points. */
export function toCsv(name: string, line: Coordinate[]): string {
  const points = simplify(line, 2000).map(([lng, lat]) => `${lng} ${lat}`).join(", ");
  // A leading =, +, - or @ would run as a formula in spreadsheet programs.
  const safe = (/^[=+\-@]/.test(name) ? `'${name}` : name).replace(/"/g, '""');
  return `WKT,name\n"LINESTRING (${points})","${safe}"\n`;
}

export function fileName(name: string, extension: string): string {
  const base = name.replace(/[^\p{L}\p{N} _-]/gu, "").trim().replace(/\s+/g, "-").slice(0, 60);
  return `${base || "route"}.${extension}`;
}
