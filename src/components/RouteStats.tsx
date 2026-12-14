import { formatDuration, formatKm } from "@/lib/format";
import type { Route, SurfaceKey } from "@/lib/types";

const KINDS: [SurfaceKey, string, string][] = [
  ["cycleway", "Cycleway", "#52b27f"],
  ["path", "Path or track", "#9fd4b6"],
  ["street", "Street", "#c9cec8"],
  ["road", "Road", "#7d857f"],
  ["mainRoad", "Main road", "#c99a5b"],
  ["other", "Other", "#4a524d"],
];

export default function RouteStats({ route }: { route: Route }) {
  const total = Object.values(route.surfaces).reduce((a, b) => a + b, 0);
  const parts = KINDS.map(([key, label, color]) => ({
    key, label, color, share: total ? (route.surfaces[key] ?? 0) / total : 0,
  })).filter((p) => p.share >= 0.005);

  return (
    <>
      <p className="figure">{formatKm(route.distanceM)}<small>km</small></p>
      <dl className="facts">
        <div><dt>Riding time, estimated</dt><dd>{formatDuration(route.durationS)}</dd></div>
        {route.ascentM !== null && <div><dt>Climbing</dt><dd>{route.ascentM} m</dd></div>}
      </dl>
      {parts.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <p className="label">What you ride on</p>
          <div className="surface-bar" aria-hidden="true">
            {parts.map((p) => <i key={p.key} style={{ flex: p.share, background: p.color }} />)}
          </div>
          <ul className="legend">
            {parts.map((p) => (
              <li key={p.key}>
                <i style={{ background: p.color }} />{p.label}<span>{Math.round(p.share * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
