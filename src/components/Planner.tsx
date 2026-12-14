"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { distanceNote, formatDuration, formatKm } from "@/lib/format";
import { distanceKm } from "@/lib/geo";
import { createClient } from "@/lib/supabase/client";
import { supabaseConfigured } from "@/lib/supabase/config";
import { MAX_KM, MIN_KM, type LngLat, type Route, type Start } from "@/lib/types";
import CopyLink from "./CopyLink";
import ExportRoute from "./ExportRoute";
import PlaceSearch from "./PlaceSearch";
import RouteMap from "./RouteMap";
import RouteStats from "./RouteStats";
import TopBar from "./TopBar";
import { useUser } from "./useUser";

interface Generated {
  route: Route;
  start: Start;
  end?: Start | null;
  targetM: number;
  /** The plain way from start to end, shown before any detour is asked for. */
  direct?: boolean;
}

// Keeps an unsaved route across the trip to the sign-in page.
const DRAFT = "veloroute.draft";

// An end point this close to the start is simply a loop (see planRoute).
const NEAR_KM = 0.3;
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

const clampKm = (km: number) => Math.min(MAX_KM, Math.max(MIN_KM, Math.round(km)));

const routeName = (distanceM: number, from: Start, to?: Start | null) =>
  `${Math.round(distanceM / 1000)} km from ${from.label.split(",")[0]}${to ? ` to ${to.label.split(",")[0]}` : ""}`
    .slice(0, 120);

/** What a route request is made of: it is sent again whenever this changes. */
function planKey(start: Start, end: Start | null, auto: boolean, km: string) {
  const direct = Boolean(
    end && auto && distanceKm([start.lng, start.lat], [end.lng, end.lat]) >= NEAR_KM,
  );
  const points = `${start.lng},${start.lat}|${end ? `${end.lng},${end.lat}` : ""}`;
  return { direct, key: `${points}|${direct ? "direct" : km}` };
}

/** A label may arrive after the route; use the newest one for the same place. */
const latestLabel = (shown: Start, now: Start | null) =>
  now && now.lng === shown.lng && now.lat === shown.lat ? now : shown;

export default function Planner() {
  const user = useUser();
  const [open, setOpen] = useState(false);
  // On phones the panel sits under the map: open, or folded down to one line so the map stays in view.
  const [sheet, setSheet] = useState<"full" | "peek">("full");
  const [start, setStart] = useState<Start | null>(null);
  const [end, setEnd] = useState<Start | null>(null);
  const [endOpen, setEndOpen] = useState(false);
  const [mapSets, setMapSets] = useState<"start" | "end">("start");
  const [km, setKm] = useState("40");
  // The distance follows the direct way while an end point is set and the person has not typed one.
  const [kmAuto, setKmAuto] = useState(true);
  const [result, setResult] = useState<Generated | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedPath, setSavedPath] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [restored, setRestored] = useState(false);
  const request = useRef(0);
  const picked = useRef(0);
  const shown = useRef<Route | null>(null);
  const generatedKey = useRef("");
  const hadRoute = useRef(false);

  shown.current = result?.route ?? null;
  const distance = Number(km);
  const validDistance = Number.isFinite(distance) && distance >= MIN_KM && distance <= MAX_KM;
  const latest = useRef({ start, end, distance, validDistance });
  latest.current = { start, end, distance, validDistance };

  useEffect(() => {
    try {
      const draft = JSON.parse(localStorage.getItem(DRAFT) ?? "null");
      if (draft?.result?.route?.coordinates) {
        const { result: saved } = draft as { result: Generated };
        const auto = Boolean(saved.direct);
        const restoredKm = String(saved.direct ? clampKm(saved.route.distanceM / 1000) : saved.targetM / 1000);
        setResult(saved);
        setStart(saved.start);
        setEnd(saved.end ?? null);
        setEndOpen(Boolean(saved.end));
        setKm(restoredKm);
        setKmAuto(auto);
        setSavedPath(draft.savedPath ?? null);
        setOpen(true);
        // The restored route already matches these inputs.
        generatedKey.current = planKey(saved.start, saved.end ?? null, auto, restoredKm).key;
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

  // The first route after a new start or end folds the panel down, so the route is the first thing seen.
  useEffect(() => {
    if (result && !hadRoute.current) setSheet("peek");
    hadRoute.current = Boolean(result);
  }, [result]);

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

  function changeStart(next: Start) {
    discardRoute();
    setStart(next);
  }

  function changeEnd(next: Start | null) {
    discardRoute();
    setEnd(next);
    setKmAuto(true); // a new end point: show the direct way first
    setMapSets("start");
  }

  function changeDistance(value: string) {
    setKmAuto(false);
    setKm(value);
  }

  async function pickOnMap([lng, lat]: LngLat) {
    const which = mapSets;
    const change = which === "end" ? changeEnd : changeStart;
    const setPoint = which === "end" ? setEnd : setStart;
    const label = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    setSheet("peek"); // the map was tapped, so it should be in view
    change({ lng, lat, label });
    const id = picked.current;
    try {
      const res = await fetch(`/api/geocode?lng=${lng}&lat=${lat}`);
      const data = await res.json();
      // Name the clicked point, but keep the clicked coordinates.
      if (res.ok && data.places[0] && id === picked.current) {
        setPoint({ lng, lat, label: data.places[0].label });
      }
    } catch {
      // The coordinates remain as the label.
    }
  }

  /** Asks the server for a route; `direct` is the plain way between start and end. */
  async function run(direct: boolean) {
    const { start: from, end: to, distance: km, validDistance: valid } = latest.current;
    if (!from || (direct ? !to : !valid)) return;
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
            ? { lng: from.lng, lat: from.lat, end: { lng: to!.lng, lat: to!.lat }, direct: true }
            : {
                lng: from.lng, lat: from.lat, distanceKm: km,
                end: to ? { lng: to.lng, lat: to.lat } : null,
                seed: Math.floor(Math.random() * 900_000),
              },
        ),
      });
      const data = await res.json();
      if (id !== request.current) return;
      if (!res.ok) throw new Error(data.error);
      const route: Route = data.route;
      setResult({ route, start: from, end: to, targetM: direct ? route.distanceM : Math.round(km * 1000), direct });
      setSavedPath(null);
      if (direct) setKm(String(clampKm(route.distanceM / 1000)));
    } catch (err) {
      if (id !== request.current) return;
      setError(err instanceof Error && err.message ? err.message : "Could not reach the server. Try again.");
    } finally {
      if (id === request.current) setBusy(false);
    }
  }

  // The route follows the inputs: choose a start, an end or a distance and it updates by itself.
  const plan = start ? planKey(start, end, kmAuto, km) : null;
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
    generatedKey.current = plan?.key ?? "";
    void run(false);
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

  return (
    <div className="app">
      <TopBar
        planOpen={open}
        onPlan={() => {
          setSheet("full");
          setOpen(!open);
        }}
      />
      <div className={`workspace${open ? " open" : ""}`}>
        {open && (
          <aside className="rail" id="planner-rail" aria-label="Route planner" data-sheet={sheet}>
            <div className="rail-head">
              <h2 className="only-desktop">Plan route</h2>
              <button
                type="button" className="rail-toggle only-mobile" aria-expanded={sheet === "full"}
                aria-controls="planner-body" onClick={() => setSheet(sheet === "full" ? "peek" : "full")}
              >
                <span className="rail-summary">
                  {result ? (
                    <>
                      <strong>{formatKm(result.route.distanceM)} km</strong>
                      <span>{formatDuration(result.route.durationS)}</span>
                    </>
                  ) : (
                    <strong>Plan route</strong>
                  )}
                </span>
                <span className="rail-hint">{sheet === "full" ? "Show map" : "Edit route"}</span>
                <svg className="chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
              <button type="button" className="rail-close" aria-label="Close planner" onClick={() => setOpen(false)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                  strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
            <div className="rail-body" id="planner-body">
            <form className="section" onSubmit={another}>
              <h3 className="section-title">Route</h3>
              <PlaceSearch
                id="start" label={end ? "Start" : "Start and finish"} placeholder="Search an address or place"
                hint={mapSets === "start" ? "Or click anywhere on the map." : ""} value={start} onSelect={changeStart}
              />
              <div className="end">
                {endOpen ? (
                  <>
                    <PlaceSearch
                      id="end" label="End point (optional)" placeholder="Search where to finish"
                      hint={mapSets === "end" ? "Click the map to set the end point." : ""} value={end} onSelect={changeEnd}
                    />
                    <button type="button" className="linkbutton" onClick={() => setMapSets(mapSets === "end" ? "start" : "end")}>
                      {mapSets === "end" ? "Stop picking on map" : "Pick on map"}
                    </button>
                    <button type="button" className="linkbutton" onClick={() => { changeEnd(null); setEndOpen(false); }}>
                      Remove end point
                    </button>
                  </>
                ) : (
                  <button type="button" className="linkbutton" onClick={() => setEndOpen(true)}>Add an end point</button>
                )}
              </div>
              <div style={{ marginTop: 24 }}>
                <h3 className="section-title">Distance</h3>
                <label htmlFor="km" className="visually-hidden">Distance in kilometres</label>
                <div className="distance-row">
                  <input
                    id="km" className="distance-input" type="number" inputMode="numeric"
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
                  <div className="ruler-scale"><span>{MIN_KM} km</span><span>{MAX_KM} km</span></div>
                </div>
                {!validDistance && <p className="error">Enter a distance from {MIN_KM} to {MAX_KM} km.</p>}
              </div>
              <button className="button wide" disabled={!start || !validDistance || busy}>
                {busy ? "Finding a route" : result ? "Try another route" : "Generate route"}
              </button>
              {!start && <p className="hint">Choose a start point first. The route then appears by itself.</p>}
              {error && <p className="error" role="alert">{error}</p>}
            </form>

            {result && (
              <section className="section" aria-live="polite">
                <h3 className="section-title">Your route</h3>
                <RouteStats route={result.route} />
                <p className="hint">
                  {result.direct
                    ? "The direct way from start to end. Raise the distance to ride a longer way."
                    : distanceNote(result.route.distanceM, result.targetM)}
                </p>

                {result.end && !result.direct && result.route.distanceM > result.targetM * 1.05 && (
                  <p className="hint">The end point is too far away for a shorter ride.</p>
                )}

                {savedPath ? (
                  <>
                    <p className="ok">Route saved. Anyone with the link can see it, including where it starts.</p>
                    <div className="actions">
                      <CopyLink path={savedPath} />
                      <Link className="button secondary" href={savedPath}>Open shared page</Link>
                    </div>
                  </>
                ) : !supabaseConfigured ? (
                  <p className="hint">Saving and sharing need Supabase, which is not set up on this server.</p>
                ) : (
                  <>
                    <div className="actions">
                      {user ? (
                        <button type="button" className="button" onClick={save} disabled={saving}>
                          {saving ? "Saving" : "Save route"}
                        </button>
                      ) : (
                        <Link className="button" href="/login">Sign in to save and share</Link>
                      )}
                    </div>
                    {saveError && <p className="error" role="alert">{saveError}</p>}
                  </>
                )}
              </section>
            )}
            </div>
          </aside>
        )}

        <main className="stage">
          {busy && <div className="busy" role="progressbar" aria-label="Generating route" />}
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
            end={end ? [end.lng, end.lat] : null}
            coordinates={result?.route.coordinates ?? null}
            onPick={open ? pickOnMap : undefined}
          />
        </main>
      </div>
    </div>
  );
}
