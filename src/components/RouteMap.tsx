"use client";

import {
  AttributionControl, LngLatBounds, Map as MapLibre, Marker, NavigationControl,
  setWorkerUrl, type GeoJSONSource,
} from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { mapStyle } from "@/lib/map-style";
import type { Coordinate, LngLat } from "@/lib/types";

interface Props {
  start: LngLat | null;
  end?: LngLat | null;
  coordinates: Coordinate[] | null;
  onPick?: (point: LngLat) => void;
}

const line = (coordinates: Coordinate[]) => ({
  type: "Feature" as const,
  properties: {},
  geometry: { type: "LineString" as const, coordinates },
});

export default function RouteMap({ start, end = null, coordinates, onPick }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre | null>(null);
  const marker = useRef<Marker | null>(null);
  const endMarker = useRef<Marker | null>(null);
  const pick = useRef(onPick);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  pick.current = onPick;

  useEffect(() => {
    setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
    let instance: MapLibre;
    try {
      instance = new MapLibre({
        container: container.current!,
        style: mapStyle,
        center: [8.23, 46.82], // Switzerland
        zoom: 7,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
      });
    } catch {
      setFailed(true); // no WebGL
      return;
    }
    map.current = instance;
    instance.touchZoomRotate.disableRotation();
    instance.addControl(new NavigationControl({ showCompass: false }), "top-right");
    instance.addControl(new AttributionControl({
      compact: true,
      customAttribution:
        '<a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://openmaptiles.org">© OpenMapTiles</a> <a href="https://openstreetmap.org/copyright">© OpenStreetMap contributors</a> <a href="https://openrouteservice.org">Routing © openrouteservice</a>',
    }), "bottom-right");
    // Wait briefly so that a double-click zooms without moving the start.
    let click: ReturnType<typeof setTimeout> | undefined;
    instance.on("click", (e) => {
      clearTimeout(click);
      if (e.originalEvent.detail > 1) return;
      const { lng, lat } = e.lngLat.wrap();
      click = setTimeout(() => pick.current?.([lng, lat]), 250);
    });
    instance.on("idle", () => {
      if (instance.isSourceLoaded("omt")) setFailed(false);
    });
    instance.on("error", (e) => {
      console.warn(e.error);
      if (!instance.isSourceLoaded("omt")) setFailed(true);
    });
    instance.on("style.load", () => {
      instance.addSource("route", { type: "geojson", data: line([]) });
      const layout = { "line-cap": "round", "line-join": "round" } as const;
      instance.addLayer({ id: "route-casing", type: "line", source: "route", layout,
        paint: { "line-color": "#07100b", "line-width": 9 } });
      instance.addLayer({ id: "route", type: "line", source: "route", layout,
        paint: { "line-color": "#52b27f", "line-width": 5 } });
      instance.addLayer({ id: "route-direction", type: "symbol", source: "route",
        layout: { "symbol-placement": "line", "symbol-spacing": 90, "text-field": "›",
          "text-font": ["Noto Sans Regular"], "text-size": 18, "text-keep-upright": false,
          "text-allow-overlap": true },
        paint: { "text-color": "#07100b" } });
      setReady(true);
    });
    return () => {
      clearTimeout(click);
      instance.remove();
      map.current = null;
      marker.current = null;
      endMarker.current = null;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    if (!map.current) return;
    if (!start) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    if (marker.current) {
      marker.current.setLngLat(start);
    } else {
      const element = document.createElement("div");
      element.className = "start-marker";
      element.title = "Start and finish";
      marker.current = new Marker({ element }).setLngLat(start).addTo(map.current);
    }
  }, [start?.[0], start?.[1], ready]);

  useEffect(() => {
    endMarker.current?.remove();
    endMarker.current = null;
    if (!map.current || !end) return;
    const element = document.createElement("div");
    element.className = "end-marker";
    element.title = "Finish";
    endMarker.current = new Marker({ element }).setLngLat(end).addTo(map.current);
  }, [end?.[0], end?.[1], ready]);

  useEffect(() => {
    if (!map.current || !ready) return;
    map.current.getSource<GeoJSONSource>("route")?.setData(line(coordinates ?? []));
  }, [coordinates, ready]);

  // Frame the whole route, or move to a newly chosen start.
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    if (coordinates?.length) {
      const bounds = new LngLatBounds();
      coordinates.forEach(([lng, lat]) => bounds.extend([lng, lat]));
      const padding = container.current!.clientWidth < 600 ? 36 : 72;
      instance.fitBounds(bounds, { padding, duration: 700 });
    } else if (start) {
      instance.easeTo({ center: start, zoom: Math.max(instance.getZoom(), 12), duration: 600 });
    }
  }, [coordinates, start?.[0], start?.[1]]);

  return (
    <>
      <div ref={container} className="map" />
      {failed && (
        <p className="map-error" role="alert">
          The map could not load. Check your connection and that your browser supports WebGL.
        </p>
      )}
    </>
  );
}
