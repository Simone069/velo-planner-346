"use client";

import { formatKm, formatMetres, splitDuration } from "@/lib/format";
import { descentOf, gradeStats, GRADE_WINDOW_M } from "@/lib/profile";
import type { Route, SurfaceKey } from "@/lib/types";
import AnimatedNumber from "./motion/AnimatedNumber";
import { useAnalysis } from "./useAnalysis";

// Ordered from friendliest to busiest: warm and bright for the bike path, dark for the main road.
const KINDS: [SurfaceKey, string, string][] = [
  ["cycleway", "Cycleway", "#ff5a2d"],
  ["path", "Path or track", "#f2a65a"],
  ["street", "Street", "#e3dfd2"],
  ["road", "Road", "#9d9a8d"],
  ["mainRoad", "Main road", "#66645b"],
  ["other", "Other", "#3b3b36"],
];

export default function RouteStats({ route }: { route: Route }) {
  const analysis = useAnalysis(route.coordinates);
  const grades = analysis ? gradeStats(analysis) : null;
  const descent = analysis ? descentOf(analysis) : null;
  const time = splitDuration(route.durationS);
  const km = route.distanceM / 1000;

  const total = Object.values(route.surfaces).reduce((a, b) => a + b, 0);
  const parts = KINDS.map(([key, label, color]) => ({
    key, label, color, share: total ? (route.surfaces[key] ?? 0) / total : 0,
  })).filter((p) => p.share >= 0.005);

  return (
    <>
      <dl className="stat-grid">
        <div className="stat lead">
          <dt>Distance</dt>
          <dd className="num"><AnimatedNumber value={Number(formatKm(route.distanceM))} decimals={1} group /><small>km</small></dd>
        </div>
        <div className="stat">
          <dt>Riding time</dt>
          <dd className="num">
            {time.h > 0 && <><AnimatedNumber value={time.h} /><small>h</small></>}
            <span>{time.m}</span><small>min</small>
          </dd>
        </div>
        {route.ascentM !== null && (
          <div className="stat">
            <dt>Ascent</dt>
            <dd className="num">+<AnimatedNumber value={route.ascentM} group /><small>m</small></dd>
          </div>
        )}
        {grades && (
          <div className="stat">
            <dt>Max grade <i title={`Steepest stretch, measured over ${GRADE_WINDOW_M} m`}>{GRADE_WINDOW_M} m</i></dt>
            <dd className="num"><AnimatedNumber value={grades.maxPct} decimals={1} /><small>%</small></dd>
          </div>
        )}
      </dl>

      {(grades || route.ascentM !== null) && (
        <dl className="stat-rows">
          {descent !== null && <div><dt>Descent</dt><dd className="num">−{formatMetres(descent)} m</dd></div>}
          {grades && <div><dt>Lowest point</dt><dd className="num">{formatMetres(grades.lowM)} m</dd></div>}
          {grades && <div><dt>Highest point</dt><dd className="num">{formatMetres(grades.highM)} m</dd></div>}
          {route.ascentM !== null && km > 0 && (
            <div><dt>Climb per km</dt><dd className="num">{(route.ascentM / km).toFixed(1)} m</dd></div>
          )}
        </dl>
      )}

      {parts.length > 0 && (
        <div className="surfaces">
          <p className="eyebrow">What you ride on</p>
          <div className="surface-bar" role="img" aria-label={parts.map((p) => `${p.label} ${Math.round(p.share * 100)} percent`).join(", ")}>
            {parts.map((p) => <i key={p.key} style={{ flex: p.share, background: p.color }} />)}
          </div>
          <ul className="legend">
            {parts.map((p) => (
              <li key={p.key}>
                <i style={{ background: p.color }} />{p.label}<span className="num">{Math.round(p.share * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
