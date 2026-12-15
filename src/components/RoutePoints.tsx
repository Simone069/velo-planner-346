"use client";

import { MAX_STOPS, type Start } from "@/lib/types";
import PlaceSearch from "./PlaceSearch";

/** A stop in the list. The id stays the same when stops are moved, so each row keeps its own text. */
export interface StopRow {
  id: number;
  place: Start | null;
}

/** What a tap on the map sets: the start, the end or the stop at this position. */
export type Target = "start" | "end" | number;

interface Props {
  start: Start | null;
  end: Start | null;
  endOpen: boolean;
  stops: StopRow[];
  /** The point that the next tap on the map sets, if any. */
  picking: Target | null;
  onPlace: (target: Target, place: Start) => void;
  onPick: (target: Target | null) => void;
  onAddStop: () => void;
  onRemoveStop: (index: number) => void;
  onMoveStop: (index: number, by: -1 | 1) => void;
  onEndOpen: (open: boolean) => void;
}

const icon = {
  width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2,
  strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true,
} as const;

function Pin() {
  return (
    <svg {...icon}>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.3" />
    </svg>
  );
}

interface PointProps {
  kind: "start" | "stop" | "end";
  marker: string;
  id: string;
  label: string;
  placeholder: string;
  value: Start | null;
  picking: boolean;
  pickHint: string;
  onSelect: (place: Start) => void;
  onPick: () => void;
  children?: React.ReactNode;
}

function Point({ kind, marker, id, label, placeholder, value, picking, pickHint, onSelect, onPick, children }: PointProps) {
  return (
    <li className={`point ${kind}${picking ? " picking" : ""}`}>
      <span className="point-marker" aria-hidden="true">{marker}</span>
      <div className="point-main">
        <div className="point-head">
          <span className="point-label" aria-hidden="true">{label}</span>
          <div className="point-actions">
            <button
              type="button" className="icon-button" aria-pressed={picking} title="Set on the map"
              aria-label={`Set ${label.toLowerCase()} on the map`} onClick={onPick}
            >
              <Pin />
            </button>
            {children}
          </div>
        </div>
        <PlaceSearch
          id={id} label={label} hideLabel placeholder={placeholder} value={value} onSelect={onSelect}
          hint={picking ? pickHint : ""}
        />
      </div>
    </li>
  );
}

export default function RoutePoints({
  start, end, endOpen, stops, picking, onPlace, onPick, onAddStop, onRemoveStop, onMoveStop, onEndOpen,
}: Props) {
  const toggle = (target: Target) => onPick(picking === target ? null : target);
  const full = stops.length >= MAX_STOPS;
  return (
    <>
      <ol className="points">
        <Point
          kind="start" marker="A" id="start" label={end || stops.length ? "Start" : "Start and finish"}
          placeholder="Search an address or place" value={start} picking={picking === "start"}
          pickHint="Tap the map to set the start." onSelect={(p) => onPlace("start", p)} onPick={() => toggle("start")}
        />
        {stops.map((stop, i) => (
          <Point
            key={stop.id} kind="stop" marker={String(i + 1)} id={`stop-${stop.id}`} label={`Stop ${i + 1}`}
            placeholder="Search a place to ride through" value={stop.place} picking={picking === i}
            pickHint="Tap the map to place this stop." onSelect={(p) => onPlace(i, p)} onPick={() => toggle(i)}
          >
            <button
              type="button" className="icon-button" aria-label={`Move stop ${i + 1} up`} title="Move up"
              disabled={i === 0} onClick={() => onMoveStop(i, -1)}
            >
              <svg {...icon}><path d="m6 15 6-6 6 6" /></svg>
            </button>
            <button
              type="button" className="icon-button" aria-label={`Move stop ${i + 1} down`} title="Move down"
              disabled={i === stops.length - 1} onClick={() => onMoveStop(i, 1)}
            >
              <svg {...icon}><path d="m6 9 6 6 6-6" /></svg>
            </button>
            <button
              type="button" className="icon-button" aria-label={`Remove stop ${i + 1}`} title="Remove"
              onClick={() => onRemoveStop(i)}
            >
              <svg {...icon}><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </Point>
        ))}
        {endOpen && (
          <Point
            kind="end" marker="B" id="end" label="End point" placeholder="Search where to finish" value={end}
            picking={picking === "end"} pickHint="Tap the map to set the end point."
            onSelect={(p) => onPlace("end", p)} onPick={() => toggle("end")}
          >
            <button
              type="button" className="icon-button" aria-label="Remove end point" title="Remove"
              onClick={() => onEndOpen(false)}
            >
              <svg {...icon}><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </Point>
        )}
      </ol>

      <div className="add-row">
        <button type="button" className="chip" onClick={onAddStop} disabled={full}>
          <svg {...icon} width={16} height={16}><path d="M12 5v14M5 12h14" /></svg>Add stop
        </button>
        {!endOpen && (
          <button type="button" className="chip" onClick={() => onEndOpen(true)}>
            <svg {...icon} width={16} height={16}><path d="M12 5v14M5 12h14" /></svg>Add end point
          </button>
        )}
      </div>
      {full && <p className="hint">Up to {MAX_STOPS} stops.</p>}
      {!endOpen && stops.length > 0 && <p className="hint">Without an end point you ride back to the start.</p>}
    </>
  );
}
