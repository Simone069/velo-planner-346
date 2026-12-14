"use client";

import Link from "next/link";
import { useMemo } from "react";
import CopyLink from "@/components/CopyLink";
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
  return (
    <div className="app">
      <TopBar />
      <div className="workspace open">
        <aside className="rail">
        <section className="section">
          <h1>{route.name}</h1>
          <p className="hint" style={{ margin: "-12px 0 20px" }}>
            {end ? `From ${route.start_label} to ${route.end_label}` : `Starts and finishes at ${route.start_label}`}
          </p>
          <RouteStats
            route={{
              coordinates: route.geometry, distanceM: route.distance_m, durationS: route.duration_s,
              ascentM: route.ascent_m, surfaces: route.surfaces,
            }}
          />
          <div className="actions">
            <CopyLink path={`/r/${route.share_id}`} />
            <Link className="button secondary" href="/">Plan your own</Link>
          </div>
        </section>
        </aside>
        <main className="stage">
          <div className="stage-actions">
            <ExportRoute name={route.name} coordinates={route.geometry} />
          </div>
          <RouteMap start={start} end={end} coordinates={route.geometry} />
        </main>
      </div>
    </div>
  );
}
