"use client";

import { formatDuration, formatKm } from "@/lib/format";
import type { Part } from "@/lib/profile";

/** Day lengths to offer; only those shorter than the route make sense. */
export const STAGE_LIMITS = [50, 80, 100, 150];

interface Props {
  parts: Part[];
  totalKm: number;
  limitKm: number | null;
  onLimit: (km: number | null) => void;
  /** The stage shown on the map by itself, if any. */
  focused: number | null;
  onFocus: (index: number | null) => void;
}

/** A long ride cut into days of about the same length. A row shows that day alone on the map. */
export default function Stages({ parts, totalKm, limitKm, onLimit, focused, onFocus }: Props) {
  const options = STAGE_LIMITS.filter((km) => km < totalKm);
  if (!options.length) return null;
  return (
    <section className="sec" aria-labelledby="stages-title">
      <h3 className="sec-title" id="stages-title">Stages</h3>
      <div className="chips" role="group" aria-label="Longest day">
        <button type="button" className="chip" aria-pressed={limitKm === null} onClick={() => onLimit(null)}>One go</button>
        {options.map((km) => (
          <button key={km} type="button" className="chip num" aria-pressed={limitKm === km} onClick={() => onLimit(km)}>
            ≤ {km} km
          </button>
        ))}
      </div>
      {limitKm === null ? (
        <p className="hint">Split the ride into days. The days come out equally long, none longer than your limit.</p>
      ) : (
        <>
          <ol className="stage-list">
            <li className="stage-head eyebrow" aria-hidden="true">
              <span>Day</span><span>Distance</span><span>Climb</span><span>Time</span>
            </li>
            {parts.map((p, i) => (
              <li key={i}>
                <button
                  type="button" className="stage-row" aria-pressed={focused === i}
                  aria-label={`Day ${i + 1}: ${formatKm(p.distM)} kilometres. Show on the map.`}
                  onClick={() => onFocus(focused === i ? null : i)}
                >
                  <span className="stage-day">{String(i + 1).padStart(2, "0")}</span>
                  <span className="num">{formatKm(p.distM)}<small>km</small></span>
                  <span className="num">{p.ascentM === null ? "–" : `+${p.ascentM}`}<small>m</small></span>
                  <span className="num">{formatDuration(p.durationS)}</span>
                </button>
              </li>
            ))}
          </ol>
          <p className="hint">{parts.length} {parts.length === 1 ? "day" : "days"}. Time is the route's estimate shared by length. Select a day to see it on the map.</p>
        </>
      )}
    </section>
  );
}
