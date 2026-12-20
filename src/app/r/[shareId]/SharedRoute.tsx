"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import CopyLink from "@/components/CopyLink";
import ElevationProfile from "@/components/ElevationProfile";
import { useAnalysis } from "@/components/useAnalysis";
import ExportRoute from "@/components/ExportRoute";
import RouteMap from "@/components/RouteMap";
import RouteStats from "@/components/RouteStats";
import TopBar from "@/components/TopBar";
import type { LngLat, SavedRoute } from "@/lib/types";

export default function SharedRoute({ route }: { route: SavedRoute }) {
  const start = useMemo<LngLat>(() => [route.start_lng, route.start_lat], [route]);
  const end = useMemo<LngLat | null>(
    () => (route.end_lng != null && route.end_lat != null ? [route.end_lng, route.end_lat] : null),
    [route],
  );
  const analysis = useAnalysis(route.geometry);
  const [cursorIndex, setCursorIndex] = useState<number | null>(null);
  const cursorPoint = useMemo<LngLat | null>(
    () => (analysis && cursorIndex !== null && analysis.coords[cursorIndex]
      ? [analysis.coords[cursorIndex][0], analysis.coords[cursorIndex][1]] : null),
    [analysis, cursorIndex],
  );

  return (
    <div className="app theme-ink">
      <TopBar planLabel="Plan your own" />
      <div className="workspace open">
        <aside className="rail" aria-label="Route details">
          <div className="rail-inner">
            <div className="rail-body">
              <section className="sec">
                <p className="eyebrow" style={{ marginBottom: 14 }}><b>/</b> Shared route</p>
                <h1 className="shared-title">{route.name}</h1>
                <p className="hint">
                  {end ? `From ${route.start_label} to ${route.end_label}` : `Starts and finishes at ${route.start_label}`}
                </p>
              </section>
              <section className="sec">
                <h3 className="sec-title">The route</h3>
                <RouteStats
                  route={{
                    coordinates: route.geometry, distanceM: route.distance_m, durationS: route.duration_s,
                    ascentM: route.ascent_m, surfaces: route.surfaces,
                  }}
                />
              </section>
              {analysis?.ele && (
                <section className="sec">
                  <h3 className="sec-title">Profile</h3>
                  <ElevationProfile analysis={analysis} onCursor={setCursorIndex} />
                </section>
              )}
              <section className="sec">
                <div className="actions">
                  <CopyLink path={`/r/${route.share_id}`} />
                  <Link className="btn ghost" href="/plan">Plan your own</Link>
                </div>
              </section>
            </div>
          </div>
        </aside>
        <main className="stage">
          <div className="stage-actions">
            <ExportRoute name={route.name} coordinates={route.geometry} />
          </div>
          <RouteMap start={start} end={end} coordinates={route.geometry} cursor={cursorPoint} />
        </main>
      </div>
    </div>
  );
}
