"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { distanceNote } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { supabaseConfigured } from "@/lib/supabase/config";
import { MAX_KM, MIN_KM, type LngLat, type Route, type Start } from "@/lib/types";
import CopyLink from "./CopyLink";
import PlaceSearch from "./PlaceSearch";
import RouteMap from "./RouteMap";
import RouteStats from "./RouteStats";
import TopBar from "./TopBar";
import { useUser } from "./useUser";

interface Generated {
  route: Route;
  start: Start;
  targetM: number;
}

// Keeps an unsaved route across the trip to the sign-in page.
const DRAFT = "veloroute.draft";

export default function Planner() {
  const user = useUser();
  const [start, setStart] = useState<Start | null>(null);
  const [km, setKm] = useState("40");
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

  shown.current = result?.route ?? null;
  const distance = Number(km);
  const validDistance = Number.isFinite(distance) && distance >= MIN_KM && distance <= MAX_KM;

  useEffect(() => {
    try {
      const draft = JSON.parse(localStorage.getItem(DRAFT) ?? "null");
      if (draft?.result?.route?.coordinates) {
        setResult(draft.result);
        setStart(draft.result.start);
        setKm(String(draft.result.targetM / 1000));
        setSavedPath(draft.savedPath ?? null);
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

  function changeStart(next: Start) {
    request.current++; // drop any route still on its way for the old start
    picked.current++;
    setBusy(false);
    setStart(next);
    setResult(null);
    setSavedPath(null);
    setError("");
    setSaveError("");
  }

  async function pickOnMap([lng, lat]: LngLat) {
    const label = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    changeStart({ lng, lat, label });
    const id = picked.current;
    try {
      const res = await fetch(`/api/geocode?lng=${lng}&lat=${lat}`);
      const data = await res.json();
      // Name the clicked point, but keep the clicked coordinates.
      if (res.ok && data.places[0] && id === picked.current) {
        setStart({ lng, lat, label: data.places[0].label });
      }
    } catch {
      // The coordinates remain as the label.
    }
  }

  async function generate(e?: React.FormEvent) {
    e?.preventDefault();
    if (!start || !validDistance || busy) return;
    const id = ++request.current;
    setBusy(true);
    setError("");
    setSaveError("");
    try {
      const res = await fetch("/api/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lng: start.lng, lat: start.lat, distanceKm: distance,
          seed: Math.floor(Math.random() * 900_000),
        }),
      });
      const data = await res.json();
      if (id !== request.current) return;
      if (!res.ok) throw new Error(data.error);
      setResult({ route: data.route, start, targetM: Math.round(distance * 1000) });
      setSavedPath(null);
    } catch (err) {
      if (id !== request.current) return;
      setError(err instanceof Error && err.message ? err.message : "Could not reach the server. Try again.");
    } finally {
      if (id === request.current) setBusy(false);
    }
  }

  async function save() {
    if (!result || !user) return;
    setSaving(true);
    setSaveError("");
    const { route, start: from, targetM } = result;
    const place = from.label.split(",")[0];
    const { data, error: dbError } = await createClient()
      .from("routes")
      .insert({
        user_id: user.id,
        name: `${Math.round(route.distanceM / 1000)} km from ${place}`.slice(0, 120),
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
      <div className="rail">
        <TopBar />
        <form className="section" onSubmit={generate}>
          <PlaceSearch value={start} onSelect={changeStart} />
          <div style={{ marginTop: 24 }}>
            <label htmlFor="km">Distance</label>
            <div className="distance-row">
              <input
                id="km" className="distance-input" type="number" inputMode="numeric"
                min={MIN_KM} max={MAX_KM} step="1" value={km} onChange={(e) => setKm(e.target.value)}
              />
              <span className="unit">km</span>
            </div>
            <div className="ruler">
              <input
                type="range" min={MIN_KM} max={MAX_KM} step="1" aria-label="Distance in kilometres"
                value={validDistance ? distance : MIN_KM} onChange={(e) => setKm(e.target.value)}
              />
              <div className="ruler-scale"><span>{MIN_KM} km</span><span>{MAX_KM} km</span></div>
            </div>
            {!validDistance && <p className="error">Enter a distance from {MIN_KM} to {MAX_KM} km.</p>}
          </div>
          <button className="button wide" disabled={!start || !validDistance || busy}>
            {busy ? "Finding a loop" : result ? "Try another loop" : "Generate route"}
          </button>
          {!start && <p className="hint">Choose a start point first.</p>}
          {error && <p className="error" role="alert">{error}</p>}
        </form>

        {result && (
          <section className="section" aria-live="polite">
            <RouteStats route={result.route} />
            <p className="hint">{distanceNote(result.route.distanceM, result.targetM)}</p>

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

      <main className="stage">
        {busy && <div className="busy" role="progressbar" aria-label="Generating route" />}
        <RouteMap
          start={start ? [start.lng, start.lat] : null}
          coordinates={result?.route.coordinates ?? null}
          onPick={pickOnMap}
        />
      </main>
    </div>
  );
}
