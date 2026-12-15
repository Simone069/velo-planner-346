"use client";

import {
  AttributionControl, LngLatBounds, Map as MapLibre, Marker, NavigationControl,
  setWorkerUrl, type GeoJSONSource,
} from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { DEFAULT_VIEW, MAP_VIEWS, VIEW_STORAGE_KEY, type MapView, type MapViewId } from "@/lib/map-style";
import type { Coordinate, LngLat } from "@/lib/types";

interface Props {
  start: LngLat | null;
  end?: LngLat | null;
  /** Stops in list order; empty rows are null. They are numbered like the list. */
  stops?: (LngLat | null)[];
  coordinates: Coordinate[] | null;
  onPick?: (point: LngLat) => void;
}

const line = (coordinates: Coordinate[]) => ({
  type: "Feature" as const,
  properties: {},
  geometry: { type: "LineString" as const, coordinates },
});

/** A white chevron with a dark edge, pointing along the line. */
function arrowImage(): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 48;
  const c = canvas.getContext("2d")!;
  c.lineCap = c.lineJoin = "round";
  for (const [color, width] of [["#07100b", 9], ["#ffffff", 3.5]] as const) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(17, 11);
    c.lineTo(32, 24);
    c.lineTo(17, 37);
    c.stroke();
  }
  return c.getImageData(0, 0, 48, 48);
}

const viewById = (id: string | null | undefined): MapView =>
  MAP_VIEWS.find((v) => v.id === id) ?? MAP_VIEWS.find((v) => v.id === DEFAULT_VIEW)!;

function storedView(): MapViewId {
  try {
    return viewById(localStorage.getItem(VIEW_STORAGE_KEY)).id;
  } catch {
    return DEFAULT_VIEW;
  }
}

/** Only the 3D view can be tilted and rotated; the flat views stay north up. */
function setTiltable(instance: MapLibre, tiltable: boolean) {
  if (tiltable) {
    instance.dragRotate.enable();
    instance.touchZoomRotate.enableRotation();
  } else {
    instance.dragRotate.disable();
    instance.touchZoomRotate.disableRotation();
    if (instance.getBearing() !== 0) instance.easeTo({ bearing: 0, duration: 500 });
  }
}

// A vector source of the current style has its tiles, however the style names it.
function tilesLoaded(instance: MapLibre) {
  try {
    return Object.entries(instance.getStyle().sources).some(
      ([id, source]) => source.type === "vector" && instance.isSourceLoaded(id),
    );
  } catch {
    return false; // the style is still loading
  }
}

export default function RouteMap({ start, end = null, stops = [], coordinates, onPick }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const switcher = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre | null>(null);
  const marker = useRef<Marker | null>(null);
  const endMarker = useRef<Marker | null>(null);
  const stopMarkers = useRef<Marker[]>([]);
  const pick = useRef(onPick);
  const shownLine = useRef(coordinates);
  const appliedView = useRef<MapViewId | null>(null);
  const viewEffectRan = useRef(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [viewId, setViewId] = useState<MapViewId>(DEFAULT_VIEW);
  const [menuOpen, setMenuOpen] = useState(false);
  pick.current = onPick;
  shownLine.current = coordinates;

  useEffect(() => {
    setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
    const view = viewById(storedView());
    setViewId(view.id);
    appliedView.current = view.id;
    let instance: MapLibre;
    try {
      instance = new MapLibre({
        container: container.current!,
        style: view.style,
        center: [8.23, 46.82], // Switzerland
        zoom: 7,
        pitch: view.pitch,
        attributionControl: false,
        dragRotate: view.pitch > 0,
        pitchWithRotate: true,
      });
    } catch {
      setFailed(true); // no WebGL
      return;
    }
    map.current = instance;
    setTiltable(instance, view.pitch > 0);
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
      if (tilesLoaded(instance)) setFailed(false);
    });
    instance.on("error", (e) => {
      console.warn(e.error);
      if (!tilesLoaded(instance)) setFailed(true);
    });
    // Runs for the first style and again after every switch of the map view,
    // which throws away the route layers together with the old style.
    instance.on("style.load", () => {
      if (!instance.getSource("route")) {
        instance.addSource("route", { type: "geojson", data: line(shownLine.current ?? []) });
        const layout = { "line-cap": "round", "line-join": "round" } as const;
        instance.addLayer({ id: "route-casing", type: "line", source: "route", layout,
          paint: { "line-color": "#07100b", "line-width": 10 } });
        instance.addLayer({ id: "route", type: "line", source: "route", layout,
          paint: { "line-color": "#52b27f", "line-width": 6 } });
        // A new style drops images along with the layers.
        if (!instance.hasImage("route-arrow")) instance.addImage("route-arrow", arrowImage(), { pixelRatio: 2 });
        instance.addLayer({ id: "route-direction", type: "symbol", source: "route",
          layout: { "symbol-placement": "line", "symbol-spacing": 80, "icon-image": "route-arrow",
            "icon-allow-overlap": true, "icon-ignore-placement": true } });
      }
      setReady(true);
    });
    // The rail opens and closes beside the map.
    const resize = new ResizeObserver(() => instance.resize());
    resize.observe(container.current!);
    return () => {
      clearTimeout(click);
      resize.disconnect();
      instance.remove();
      map.current = null;
      marker.current = null;
      endMarker.current = null;
      stopMarkers.current = [];
      setReady(false);
    };
  }, []);

  // Switch the map view chosen in the picker.
  useEffect(() => {
    const instance = map.current;
    // The first run only sees the default; the stored view was applied on creation.
    if (!viewEffectRan.current) return void (viewEffectRan.current = true);
    if (!instance || appliedView.current === viewId) return;
    appliedView.current = viewId;
    const view = viewById(viewId);
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, view.id);
    } catch {}
    setTiltable(instance, view.pitch > 0);
    instance.setStyle(view.style, { diff: false });
    instance.easeTo({ pitch: view.pitch, duration: 700 });
  }, [viewId]);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !switcher.current?.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menuOpen]);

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

  const stopsKey = stops.map((p) => (p ? p.join(",") : "-")).join("|");
  useEffect(() => {
    stopMarkers.current.forEach((m) => m.remove());
    stopMarkers.current = [];
    const instance = map.current;
    if (!instance) return;
    stops.forEach((point, i) => {
      if (!point) return;
      const element = document.createElement("div");
      element.className = "stop-marker";
      element.textContent = String(i + 1);
      element.title = `Stop ${i + 1}`;
      stopMarkers.current.push(new Marker({ element }).setLngLat(point).addTo(instance));
    });
  }, [stopsKey, ready]);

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
      instance.resize(); // the panel may just have folded, which changes the map's size
      instance.fitBounds(bounds, { padding, duration: 700 });
    } else if (start) {
      instance.easeTo({ center: start, zoom: Math.max(instance.getZoom(), 12), duration: 600 });
    }
  }, [coordinates, start?.[0], start?.[1]]);

  const current = viewById(viewId);
  return (
    <>
      <div ref={container} className="map" />
      <div ref={switcher} className="view-switch">
        {menuOpen && (
          <ul className="view-menu" role="menu" aria-label="Map view">
            {MAP_VIEWS.map((v) => (
              <li key={v.id} role="presentation">
                <button
                  type="button" role="menuitemradio" aria-checked={v.id === viewId}
                  onClick={() => { setViewId(v.id); setMenuOpen(false); }}
                >
                  <i style={{ background: v.swatch }} aria-hidden="true" />
                  {v.label}
                </button>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button" className="view-button" aria-haspopup="menu" aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
            strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
            <path d="m12 3 9 5-9 5-9-5 9-5Z" />
            <path d="m3 13 9 5 9-5" />
          </svg>
          <span>{current.label}</span>
        </button>
      </div>
      {failed && (
        <p className="map-error" role="alert">
          The map could not load. Check your connection and that your browser supports WebGL.
        </p>
      )}
    </>
  );
}
