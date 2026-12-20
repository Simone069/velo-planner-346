"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { climbFor } from "@/lib/climb";
import { distanceNote, formatDuration, formatKm } from "@/lib/format";
import { legs as legsOf, stages as stagesOf } from "@/lib/profile";
import { createClient } from "@/lib/supabase/client";
import { supabaseConfigured } from "@/lib/supabase/config";
import { MAX_CLIMB_M, MAX_KM, MAX_STOPS, MIN_KM, type LngLat, type Route, type Start } from "@/lib/types";
import CopyLink from "./CopyLink";
import ElevationProfile from "./ElevationProfile";
import ExportRoute from "./ExportRoute";
import ModeChoice, { type Mode } from "./ModeChoice";
import RoutePoints, { type StopRow, type Target } from "./RoutePoints";
import RouteMap from "./RouteMap";
import RouteStats from "./RouteStats";
import Stages from "./Stages";
import TopBar from "./TopBar";
import { useAnalysis } from "./useAnalysis";
import { useUser } from "./useUser";

interface Generated {
  route: Route;
  start: Start;
  end?: Start | null;
  stops?: Start[];
  /** The climbing the rider asked for, in metres, if any. */
  climbM?: number | null;
  targetM: number;
  /** A route from A to B (the shortest way) rather than a loop. */
  direct?: boolean;
}

// Keeps an unsaved route across the trip to the sign-in page.
const DRAFT = "veloroute.draft";

// A change of start, end or distance is sent after this pause, so dragging the slider is one request.
const AUTO_DELAY_MS = 700;

// The slider is logarithmic so that short rides stay easy to pick.
const SLIDER = 1000;
const toSlider = (km: number) => Math.round((Math.log(km / MIN_KM) / Math.log(MAX_KM / MIN_KM)) * SLIDER);
function fromSlider(position: number) {
  const km = MIN_KM * (MAX_KM / MIN_KM) ** (position / SLIDER);
  const step = km < 100 ? 1 : km < 500 ? 5 : 25;
  return Math.round(km / step) * step;
}

const routeName = (distanceM: number, from: Start, to?: Start | null) =>
  `${Math.round(distanceM / 1000)} km from ${from.label.split(",")[0]}${to ? ` to ${to.label.split(",")[0]}` : ""}`
    .slice(0, 120);

type ClimbMode = "any" | "flat" | "hilly" | "mountain" | "custom";
const CLIMB_MODES: { id: Exclude<ClimbMode, "custom">; label: string }[] = [
  { id: "any", label: "Any" },
  { id: "flat", label: "Flat" },
  { id: "hilly", label: "Hilly" },
  { id: "mountain", label: "Mountain" },
];

const DEFAULT_KM = "40";
const QUICK_KM = [10, 25, 50, 100, 200];
const RULER = [5, 10, 20, 50, 100, 200, 500, 1000, 2000];

/**
 * What a route request is made of: it is sent again whenever this changes. A route from A to B (direct)
 * is always the shortest way through its points, so distance and climbing do not matter for it.
 */
function planKey(start: Start, end: Start | null, stops: Start[], km: string, climbM: number | null, direct: boolean) {
  const points = [start, ...stops, end].map((p) => (p ? `${p.lng},${p.lat}` : "")).join("|");
  return { direct, key: `${points}|${direct ? "direct" : `${km}|${climbM ?? ""}`}` };
}

/** A label may arrive after the route; use the newest one for the same place. */
const latestLabel = (shown: Start, now: Start | null) =>
  now && now.lng === shown.lng && now.lat === shown.lat ? now : shown;

export default function Planner() {
  const user = useUser();
  const [open, setOpen] = useState(true);
  // On phones the panel sits under the map: open, or folded down to one line so the map stays in view.
  const [sheet, setSheet] = useState<"full" | "peek">("full");
  const [start, setStart] = useState<Start | null>(null);
  const [end, setEnd] = useState<Start | null>(null);
  // Asked the first time the panel opens: a loop, or a route from A to B. Null until chosen.
  const [mode, setMode] = useState<Mode | null>(null);
  const [stops, setStops] = useState<StopRow[]>([]);
  // The point that the next tap on the map sets. Starts at the start, and is empty once a point is placed.
  const [picking, setPicking] = useState<Target | null>("start");
  const [climbMode, setClimbMode] = useState<ClimbMode>("any");
  const [customClimb, setCustomClimb] = useState("");
  const [km, setKm] = useState(DEFAULT_KM);
  const [result, setResult] = useState<Generated | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedPath, setSavedPath] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [restored, setRestored] = useState(false);
  // Days of a long ride: the longest day to allow, the day shown alone on the map, the place under the chart's pointer.
  const [stageKm, setStageKm] = useState<number | null>(null);
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const [cursorIndex, setCursorIndex] = useState<number | null>(null);
  const firstResult = useRef(true);
  const request = useRef(0);
  const stopId = useRef(0);
  const picked = useRef(0);
  const shown = useRef<Route | null>(null);
  const generatedKey = useRef("");

  shown.current = result?.route ?? null;
  const distance = Number(km);
  const validDistance = Number.isFinite(distance) && distance >= MIN_KM && distance <= MAX_KM;
  const routeMode = mode === "route";
  // Stops and an end point belong to routes. They stay in the form while a loop is planned, but do not count.
  const placedStops = routeMode ? stops.flatMap((s) => (s.place ? [s.place] : [])) : [];
  const endUsed = routeMode ? end : null;
  const custom = Number(customClimb);
  const customOk = customClimb.trim() !== "" && Number.isFinite(custom) && custom >= 0 && custom <= MAX_CLIMB_M;
  // The climbing to aim for, in metres: a share of the distance for the presets.
  const climbM =
    climbMode === "any" ? null
    : climbMode === "custom" ? (customOk ? Math.round(custom) : null)
    : validDistance ? climbFor(climbMode, distance) : null;
  const analysis = useAnalysis(result?.route.coordinates);
  const totals = useMemo(
    () => (result ? { durationS: result.route.durationS, ascentM: result.route.ascentM } : null),
    [result],
  );
  const parts = useMemo(
    () => (analysis && totals && stageKm ? stagesOf(analysis, stageKm * 1000, totals) : []),
    [analysis, totals, stageKm],
  );
  // The stretches between the points of a route from A to B: how far, how much climbing.
  const legParts = useMemo(() => {
    if (!analysis || !totals || !result?.direct) return [];
    const places = [result.start, ...(result.stops ?? []), ...(result.end ? [result.end] : [])];
    return legsOf(analysis, places.map((p) => [p.lng, p.lat]), totals);
  }, [analysis, totals, result]);
  const at = (i: number): LngLat => [analysis!.coords[i][0], analysis!.coords[i][1]];
  const cursorPoint = analysis && cursorIndex !== null && analysis.coords[cursorIndex] ? at(cursorIndex) : null;
  const focusCoords = useMemo(
    () => (analysis && focusIndex !== null && parts[focusIndex]
      ? analysis.coords.slice(parts[focusIndex].fromIndex, parts[focusIndex].toIndex + 1) : null),
    [analysis, parts, focusIndex],
  );
  const stageEnds = useMemo(
    () => (analysis ? parts.slice(0, -1).map((p): LngLat => [analysis.coords[p.toIndex][0], analysis.coords[p.toIndex][1]]) : []),
    [analysis, parts],
  );
  useEffect(() => {
    setFocusIndex(null);
    setCursorIndex(null);
  }, [result?.route]);
  useEffect(() => {
    setFocusIndex(null);
  }, [stageKm]);

  const latest = useRef({ start, end: endUsed, stops: placedStops, distance, validDistance, climbM });
  latest.current = { start, end: endUsed, stops: placedStops, distance, validDistance, climbM };

  useEffect(() => {
    try {
      const draft = JSON.parse(localStorage.getItem(DRAFT) ?? "null");
      if (draft?.result?.route?.coordinates) {
        const { result: saved } = draft as { result: Generated };
        const restoredKm = saved.direct ? DEFAULT_KM : String(saved.targetM / 1000);
        const restoredClimb = saved.direct ? null : (saved.climbM ?? null);
        setResult(saved);
        const savedStops = saved.stops ?? [];
        setStart(saved.start);
        setEnd(saved.end ?? null);
        setMode(saved.direct ? "route" : "loop");
        setStops(savedStops.map((place) => ({ id: stopId.current++, place })));
        setKm(restoredKm);
        if (restoredClimb !== null) {
          setClimbMode("custom");
          setCustomClimb(String(restoredClimb));
        }
        setPicking(null);
        setSavedPath(draft.savedPath ?? null);
        setOpen(true);
        // The restored route already matches these inputs.
        generatedKey.current = planKey(
          saved.start, saved.end ?? null, savedStops, restoredKm, restoredClimb, Boolean(saved.direct),
        ).key;
      }
    } catch {}
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    try {
      if (result) localStorage.setItem(DRAFT, JSON.stringify({ result, savedPath }));
      else localStorage.removeItem(DRAFT);
    } catch {}
  }, [result, savedPath, restored]);

  // A restored "saved" route may have been deleted, or belong to a signed-out user.
  useEffect(() => {
    if (!restored || !savedPath || !supabaseConfigured) return;
    let stale = false;
    createClient()
      .from("routes")
      .select("id")
      .eq("share_id", savedPath.split("/").pop()!)
      .then(({ data, error: dbError }) => {
        if (!stale && !dbError && !data.length) setSavedPath(null);
      });
    return () => {
      stale = true;
    };
  }, [restored, user?.id]);

  // Any change of endpoints makes the shown route stale.
  function discardRoute() {
    request.current++; // drop any route still on its way
    picked.current++;
    generatedKey.current = "";
    setBusy(false);
    setResult(null);
    setSavedPath(null);
    setError("");
    setSaveError("");
  }

  /** Puts a place on the start, the end or a stop. */
  function place(target: Target, next: Start | null) {
    discardRoute();
    setPicking(null);
    if (target === "start") setStart(next);
    else if (target === "end") setEnd(next);
    else setStops((list) => list.map((s, i) => (i === target ? { ...s, place: next } : s)));
  }

  function addStop() {
    if (stops.length >= MAX_STOPS) return;
    setStops([...stops, { id: stopId.current++, place: null }]);
    setPicking(stops.length); // the new stop can be set by tapping the map right away
  }

  function removeStop(index: number) {
    if (stops[index].place) discardRoute();
    setStops(stops.filter((_, i) => i !== index));
    setPicking(null);
  }

  function moveStop(index: number, by: -1 | 1) {
    const other = index + by;
    if (other < 0 || other >= stops.length) return;
    const list = [...stops];
    [list[index], list[other]] = [list[other], list[index]];
    if (list[index].place || list[other].place) discardRoute();
    setStops(list);
    setPicking(null);
  }

  /** Switches between a loop and a route. The points stay, so switching back loses nothing. */
  function chooseMode(next: Mode) {
    if (next === mode) return;
    discardRoute();
    setMode(next);
    setPicking(start ? null : "start");
    setSheet("full");
  }

  function changeDistance(value: string) {
    setKm(value);
  }

  async function pickOnMap([lng, lat]: LngLat) {
    const which = picking;
    if (which === null) return;
    const label = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    setSheet("peek"); // the map was tapped, so it should be in view
    place(which, { lng, lat, label });
    const id = picked.current;
    try {
      const res = await fetch(`/api/geocode?lng=${lng}&lat=${lat}`);
      const data = await res.json();
      // Name the clicked point, but keep the clicked coordinates. Naming a point does not change the route.
      if (res.ok && data.places[0] && id === picked.current) {
        const named = { lng, lat, label: data.places[0].label };
        if (which === "start") setStart(named);
        else if (which === "end") setEnd(named);
        else setStops((list) => list.map((s, i) => (i === which ? { ...s, place: named } : s)));
      }
    } catch {
      // The coordinates remain as the label.
    }
  }

  /** Asks the server for a route; `direct` is the shortest way through start, stops and end. */
  async function run(direct: boolean) {
    const { start: from, end: to, stops: via, distance: km, validDistance: valid, climbM: climb } = latest.current;
    if (!from || (direct ? !to : !valid)) return;
    const stopBody = via.map((p) => ({ lng: p.lng, lat: p.lat }));
    const id = ++request.current;
    setBusy(true);
    setError("");
    setSaveError("");
    try {
      const res = await fetch("/api/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          direct
            ? {
                lng: from.lng, lat: from.lat, direct: true, stops: stopBody, end: { lng: to!.lng, lat: to!.lat },
              }
            : {
                lng: from.lng, lat: from.lat, distanceKm: km, stops: stopBody, climbM: climb,
                end: to ? { lng: to.lng, lat: to.lat } : null,
                seed: Math.floor(Math.random() * 900_000),
              },
        ),
      });
      const data = await res.json();
      if (id !== request.current) return;
      if (!res.ok) throw new Error(data.error);
      const route: Route = data.route;
      setResult({
        route, start: from, end: to, stops: via, climbM: direct ? null : climb,
        targetM: direct ? route.distanceM : Math.round(km * 1000), direct,
      });
      setSavedPath(null);
      // On a phone the first route folds the sheet down, so the map shows it. Later ones leave it as the rider has it.
      if (firstResult.current && window.matchMedia("(max-width: 760px)").matches) setSheet("peek");
      firstResult.current = false;
    } catch (err) {
      if (id !== request.current) return;
      setError(err instanceof Error && err.message ? err.message : "Could not reach the server. Try again.");
    } finally {
      if (id === request.current) setBusy(false);
    }
  }

  // The route follows the inputs: choose a start, an end or a distance and it updates by itself.
  // A route from A to B waits for its end point.
  const plan = start && mode && (!routeMode || endUsed)
    ? planKey(start, endUsed, placedStops, km, climbM, routeMode)
    : null;
  useEffect(() => {
    if (!restored || !plan) return;
    if (!plan.direct && !validDistance) return;
    if (plan.key === generatedKey.current) return;
    const timer = setTimeout(() => {
      generatedKey.current = plan.key;
      void run(plan.direct);
    }, AUTO_DELAY_MS);
    return () => clearTimeout(timer);
  }, [plan?.key, restored]);

  // "Try another route" asks again for the same inputs, with a new random seed.
  function another(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setSheet("peek"); // asking for a route: the map should be in view
    generatedKey.current = plan?.key ?? "";
    void run(routeMode);
  }

  async function save() {
    if (!result || !user) return;
    setSaving(true);
    setSaveError("");
    const { route, targetM } = result;
    const from = latestLabel(result.start, start);
    const to = result.end ? latestLabel(result.end, end) : null;
    const { data, error: dbError } = await createClient()
      .from("routes")
      .insert({
        user_id: user.id,
        name: routeName(route.distanceM, from, to),
        ...(to && { end_label: to.label, end_lng: to.lng, end_lat: to.lat }),
        start_label: from.label,
        start_lng: from.lng,
        start_lat: from.lat,
        target_distance_m: targetM,
        distance_m: route.distanceM,
        duration_s: route.durationS,
        ascent_m: route.ascentM,
        geometry: route.coordinates,
        surfaces: route.surfaces,
      })
      .select("share_id")
      .single();
    setSaving(false);
    // Another route may have replaced this one while it was being saved.
    if (shown.current !== route) return;
    if (dbError) return setSaveError("The route was not saved. Check your connection and try again.");
    setSavedPath(`/r/${data.share_id}`);
  }

  const climbIndex = CLIMB_MODES.findIndex((m) => m.id === climbMode);
  const pickLabel =
    picking === "start" ? "set the start"
    : picking === "end" ? "set the end point"
    : typeof picking === "number" ? `place stop ${picking + 1}`
    : "";
  const mapPicking = open && mode && picking !== null;

  return (
    <div className="app theme-ink">
      <TopBar
        planOpen={open}
        onPlan={() => {
          setSheet("full");
          setOpen(!open);
        }}
      />
      <div className={`workspace${open ? " open" : ""}`}>
        <aside className="rail" id="planner-rail" aria-label="Route planner" data-sheet={sheet} inert={!open}>
          <div className="rail-inner">
            <div className="rail-head">
              <p className="eyebrow rail-title only-desktop"><b>/</b> Planner</p>
              <button
                type="button" className="rail-toggle only-mobile" aria-expanded={sheet === "full"}
                aria-controls="planner-body" onClick={() => setSheet(sheet === "full" ? "peek" : "full")}
              >
                <span className="rail-grab" aria-hidden="true" />
                <span className="rail-summary">
                  {result ? (
                    <>
                      <strong className="num">{formatKm(result.route.distanceM)} km</strong>
                      <span className="num">{formatDuration(result.route.durationS)}</span>
                      {result.route.ascentM !== null && <span className="num">+{result.route.ascentM} m</span>}
                    </>
                  ) : (
                    <strong>{mode === "loop" ? "Loop" : mode === "route" ? "A to B" : "Plan a route"}</strong>
                  )}
                </span>
                <span className="rail-hint eyebrow">{sheet === "full" ? "Show map" : "Edit"}</span>
              </button>
              <button type="button" className="rail-close" aria-label="Close planner" onClick={() => setOpen(false)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                  strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>

            <div className="rail-body" id="planner-body">
              {mode === null ? <ModeChoice onChoose={chooseMode} /> : (
                <form onSubmit={another}>
                  <section className="sec tight">
                    <div
                      className="seg" role="group" aria-label="What you ride"
                      style={{ "--n": 2, "--i": mode === "route" ? 1 : 0 } as React.CSSProperties}
                    >
                      <button type="button" aria-pressed={mode === "loop"} onClick={() => chooseMode("loop")}>Loop</button>
                      <button type="button" aria-pressed={mode === "route"} onClick={() => chooseMode("route")}>A to B</button>
                    </div>
                  </section>

                  <section className="sec">
                    <h3 className="sec-title">{routeMode ? "Points" : "Start"}</h3>
                    <RoutePoints
                      start={start} end={end} mode={mode} stops={stops} picking={picking} legs={legParts}
                      onPlace={place} onPick={setPicking} onAddStop={addStop} onRemoveStop={removeStop}
                      onMoveStop={moveStop}
                    />
                    {routeMode && (
                      <p className="fixed-note">
                        <strong>Shortest way.</strong> It runs through your points in order; distance and climbing do not apply.
                      </p>
                    )}
                    {!start && !routeMode && <p className="hint">Choose a start point first. The route then appears by itself.</p>}
                    {routeMode && !(start && endUsed) && (
                      <p className="hint">Choose a start and an end point. The route then appears by itself.</p>
                    )}
                  </section>

                  {!routeMode && (
                    <>
                      <section className="sec">
                        <h3 className="sec-title">Distance</h3>
                        <label htmlFor="km" className="visually-hidden">Distance in kilometres</label>
                        <div className="distance-row">
                          <input
                            id="km" className="distance-input num" type="number" inputMode="numeric"
                            min={MIN_KM} max={MAX_KM} step="1" value={km} onChange={(e) => changeDistance(e.target.value)}
                          />
                          <span className="unit">km</span>
                        </div>
                        <div className="ruler">
                          <input
                            type="range" min={0} max={SLIDER} step="1" aria-label="Distance"
                            aria-valuetext={`${km} km`} value={validDistance ? toSlider(distance) : 0}
                            onChange={(e) => changeDistance(String(fromSlider(Number(e.target.value))))}
                          />
                          <div className="ruler-ticks" aria-hidden="true">
                            {RULER.map((v) => (
                              <span key={v} style={{ left: `${(toSlider(v) / SLIDER) * 100}%` }}>{v}</span>
                            ))}
                          </div>
                        </div>
                        <div className="chips" role="group" aria-label="Common distances">
                          {QUICK_KM.map((v) => (
                            <button
                              key={v} type="button" className="chip num" aria-pressed={km === String(v)}
                              onClick={() => changeDistance(String(v))}
                            >
                              {v} km
                            </button>
                          ))}
                        </div>
                        {!validDistance && <p className="error">Enter a distance from {MIN_KM} to {MAX_KM} km.</p>}
                      </section>

                      <section className="sec">
                        <h3 className="sec-title">Climbing</h3>
                        <div
                          className="seg four" role="group" aria-label="How hilly the route should be"
                          data-none={climbIndex < 0 ? "" : undefined}
                          style={{ "--n": 4, "--i": Math.max(0, climbIndex) } as React.CSSProperties}
                        >
                          {CLIMB_MODES.map((m) => (
                            <button
                              key={m.id} type="button" aria-pressed={climbMode === m.id}
                              onClick={() => setClimbMode(m.id)}
                            >
                              <ClimbGlyph id={m.id} />
                              {m.label}
                            </button>
                          ))}
                        </div>
                        <div className="climb-custom">
                          <label htmlFor="climb">or about</label>
                          <input
                            id="climb" className="field num" type="number" inputMode="numeric" min={0} max={MAX_CLIMB_M} step="50"
                            placeholder="any" value={climbMode === "custom" ? customClimb : climbM ?? ""}
                            onChange={(e) => {
                              setClimbMode(e.target.value === "" ? "any" : "custom");
                              setCustomClimb(e.target.value);
                            }}
                          />
                          <span className="unit">m climbing</span>
                        </div>
                        {climbMode === "custom" && customClimb !== "" && !customOk && (
                          <p className="error">Enter 0 to {MAX_CLIMB_M} m.</p>
                        )}
                        <p className="hint">
                          {climbM === null
                            ? "Choose how hilly the ride should be."
                            : "Picks the best of several route options. It comes close, but cannot hit the number exactly."}
                        </p>
                      </section>

                      <section className="sec tight">
                        <button className={`btn wide${busy ? " is-busy" : ""}`} disabled={!start || !validDistance || busy}>
                          {busy ? "Finding a route" : result ? "Try another route" : "Generate route"}
                        </button>
                      </section>
                    </>
                  )}
                  {error && <section className="sec tight"><p className="error" role="alert">{error}</p></section>}
                </form>
              )}

              {result && (
                <>
                  <section className="sec" aria-live="polite" aria-label="Your route">
                    <h3 className="sec-title">Your route</h3>
                    <RouteStats route={result.route} />
                    <p className="hint">
                      {result.direct
                        ? "The shortest way through your points."
                        : distanceNote(result.route.distanceM, result.targetM)}
                    </p>
                    {!result.direct && result.climbM != null && result.route.ascentM !== null && (
                      <p className="hint">You asked for about {result.climbM} m of climbing; this route has {result.route.ascentM} m.</p>
                    )}
                  </section>

                  {analysis?.ele && (
                    <section className="sec">
                      <h3 className="sec-title">Profile</h3>
                      <ElevationProfile analysis={analysis} onCursor={setCursorIndex} />
                    </section>
                  )}

                  <Stages
                    parts={parts} totalKm={result.route.distanceM / 1000} limitKm={stageKm} onLimit={setStageKm}
                    focused={focusIndex} onFocus={setFocusIndex}
                  />

                  <section className="sec">
                    <h3 className="sec-title">Keep it</h3>
                    {savedPath ? (
                      <>
                        <p className="ok">Route saved. Anyone with the link can see it, including where it starts.</p>
                        <div className="actions">
                          <CopyLink path={savedPath} />
                          <Link className="btn ghost" href={savedPath}>Open shared page</Link>
                        </div>
                      </>
                    ) : !supabaseConfigured ? (
                      <p className="hint">Saving and sharing need Supabase, which is not set up on this server.</p>
                    ) : (
                      <>
                        <div className="actions">
                          {user ? (
                            <button type="button" className={`btn${saving ? " is-busy" : ""}`} onClick={save} disabled={saving}>
                              {saving ? "Saving" : "Save route"}
                            </button>
                          ) : (
                            <Link className="btn" href="/login">Sign in to save and share</Link>
                          )}
                        </div>
                        {saveError && <p className="error" role="alert">{saveError}</p>}
                      </>
                    )}
                  </section>
                </>
              )}
            </div>
          </div>
        </aside>

        <main className={`stage${mapPicking ? " picking" : ""}`}>
          {busy && <div className="busy" role="progressbar" aria-label="Generating route" />}
          {mapPicking && <p className="map-hint" role="status">Click or tap the map to {pickLabel}</p>}
          {result && (
            <div className="stage-actions">
              <ExportRoute
                name={routeName(result.route.distanceM, result.start, result.end)}
                coordinates={result.route.coordinates}
              />
            </div>
          )}
          <RouteMap
            start={start ? [start.lng, start.lat] : null}
            end={endUsed ? [endUsed.lng, endUsed.lat] : null}
            stops={routeMode ? stops.map((s) => (s.place ? [s.place.lng, s.place.lat] : null)) : []}
            coordinates={result?.route.coordinates ?? null}
            onPick={mapPicking ? pickOnMap : undefined}
            cursor={cursorPoint}
            focus={focusCoords}
            stageEnds={stageEnds}
          />
        </main>
      </div>
    </div>
  );
}

/** A tiny profile of what each climbing choice means. */
function ClimbGlyph({ id }: { id: "any" | "flat" | "hilly" | "mountain" }) {
  const d = {
    any: "M1 6h22",
    flat: "M1 8h22",
    hilly: "M1 9C5 3 8 3 12 8s7 4 11-3",
    mountain: "M1 11 7 4l4 5 4-7 8 9",
  }[id];
  return (
    <svg width="24" height="12" viewBox="0 0 24 12" fill="none" stroke="currentColor" strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" strokeDasharray={id === "any" ? "2 3" : undefined} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
