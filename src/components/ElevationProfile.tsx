"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatKm, formatMetres } from "@/lib/format";
import { chartSamples, type Analysis } from "@/lib/profile";

interface Props {
  analysis: Analysis;
  /** The index of the route point under the pointer, or null when it leaves: the map shows the place. */
  onCursor?: (index: number | null) => void;
}

const HEIGHT = 140;
const TOP = 12;
const BOTTOM = 22;

/**
 * The climb of the whole route as one picture. Moving along it (pointer, finger or arrow keys) reads out
 * distance, elevation and grade at that spot and puts a dot at the same place on the map.
 */
export default function ElevationProfile({ analysis, onCursor }: Props) {
  const chart = useMemo(() => chartSamples(analysis), [analysis]);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  const [k, setK] = useState<number | null>(null);
  const clipId = useId();

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(200, Math.round(el.clientWidth)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // A new route starts without a cursor.
  useEffect(() => {
    setK(null);
  }, [analysis]);

  const geometry = useMemo(() => {
    if (!chart) return null;
    const span = chart.maxE - chart.minE;
    // A flat ride should look flat: give the scale at least 40 m of height.
    const pad = Math.max(span * 0.1, (40 - span) / 2, 4);
    const lo = chart.minE - pad;
    const hi = chart.maxE + pad;
    const plot = HEIGHT - TOP - BOTTOM;
    const x = (d: number) => (d / chart.totalM) * width;
    const y = (e: number) => TOP + (1 - (e - lo) / (hi - lo)) * plot;
    const pts = chart.samples.map((s) => [x(s.d), y(s.e)] as const);
    const line = "M" + pts.map(([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`).join("L");
    return { x, y, pts, line, area: `${line}L${width} ${HEIGHT - BOTTOM}L0 ${HEIGHT - BOTTOM}Z` };
  }, [chart, width]);

  if (!chart || !geometry) return null;
  const { samples } = chart;

  function move(next: number | null) {
    setK(next);
    onCursor?.(next === null ? null : samples[next].i);
  }

  function fromPointer(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    move(Math.round(f * (samples.length - 1)));
  }

  function onKey(e: React.KeyboardEvent) {
    const last = samples.length - 1;
    const step = Math.max(1, Math.round(last / 50));
    const now = k ?? 0;
    const next =
      e.key === "ArrowRight" || e.key === "ArrowUp" ? Math.min(last, now + step)
      : e.key === "ArrowLeft" || e.key === "ArrowDown" ? Math.max(0, now - step)
      : e.key === "Home" ? 0
      : e.key === "End" ? last
      : e.key === "Escape" ? null
      : undefined;
    if (next === undefined) return;
    e.preventDefault();
    move(next);
  }

  const at = k === null ? null : samples[k];
  let grade: number | null = null;
  if (k !== null) {
    const a = samples[Math.max(0, k - 1)];
    const b = samples[Math.min(samples.length - 1, k + 1)];
    if (b.d > a.d) grade = ((b.e - a.e) / (b.d - a.d)) * 100;
  }
  const readout = at
    ? `${formatKm(at.d)} kilometres, ${formatMetres(at.e)} metres, grade ${grade === null ? "unknown" : `${grade.toFixed(1)} percent`}`
    : "Elevation profile of the route";

  return (
    <figure className="profile">
      <dl className="profile-readout" aria-hidden="true">
        <div><dt>Distance</dt><dd className="num">{at ? formatKm(at.d) : "–"}<small>km</small></dd></div>
        <div><dt>Elevation</dt><dd className="num">{at ? formatMetres(at.e) : "–"}<small>m</small></dd></div>
        <div>
          <dt>Grade</dt>
          <dd className={`num${grade !== null && grade > 0.05 ? " up" : ""}`}>
            {grade === null ? "–" : `${grade > 0.05 ? "+" : ""}${grade.toFixed(1)}`}<small>%</small>
          </dd>
        </div>
      </dl>
      <div className="profile-chart" ref={box}>
        <svg
          width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} tabIndex={0} role="slider"
          aria-label="Elevation profile. Use the arrow keys to move along the route."
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={k === null ? 0 : Math.round((k / (samples.length - 1)) * 100)}
          aria-valuetext={readout}
          onPointerMove={fromPointer} onPointerDown={fromPointer} onPointerLeave={() => move(null)}
          onBlur={() => move(null)} onKeyDown={onKey}
        >
          <defs>
            <clipPath id={clipId}><rect x="0" y="0" width={width} height={HEIGHT - BOTTOM} /></clipPath>
          </defs>
          <line className="grid" x1="0" x2={width} y1={geometry.y(chart.maxE)} y2={geometry.y(chart.maxE)} />
          <line className="grid" x1="0" x2={width} y1={geometry.y(chart.minE)} y2={geometry.y(chart.minE)} />
          <g clipPath={`url(#${clipId})`}>
            <path className="area" d={geometry.area} />
            <path className="line" d={geometry.line} />
          </g>
          <text className="tick" x="0" y={geometry.y(chart.maxE) - 4}>{formatMetres(chart.maxE)} m</text>
          <text className="tick" x="0" y={geometry.y(chart.minE) + 12}>{formatMetres(chart.minE)} m</text>
          <text className="tick" x="0" y={HEIGHT - 4}>0</text>
          <text className="tick" x={width} y={HEIGHT - 4} textAnchor="end">{formatKm(chart.totalM)} km</text>
          {k !== null && (
            <g className="cursor">
              <line x1={geometry.pts[k][0]} x2={geometry.pts[k][0]} y1={TOP} y2={HEIGHT - BOTTOM} />
              <circle cx={geometry.pts[k][0]} cy={geometry.pts[k][1]} r="5" />
            </g>
          )}
        </svg>
      </div>
      <figcaption className="visually-hidden" aria-live="polite">{at ? readout : ""}</figcaption>
    </figure>
  );
}
