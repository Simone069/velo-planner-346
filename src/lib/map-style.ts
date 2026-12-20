import type { StyleSpecification } from "maplibre-gl";

// A deliberately quiet dark style on OpenFreeMap's OpenMapTiles vector tiles:
// land, water, woods, roads, bike paths and place names. No POIs; buildings
// only in the 3D view.
const TILES = "https://tiles.openfreemap.org";
const font = ["Noto Sans Regular"];
const name = ["coalesce", ["get", "name:latin"], ["get", "name"]] as any;
const width = (a: number, b: number) =>
  ["interpolate", ["exponential", 1.5], ["zoom"], 8, a, 18, b] as any;

const darkStyle = (buildings: boolean): StyleSpecification => ({
  version: 8,
  glyphs: `${TILES}/fonts/{fontstack}/{range}.pbf`,
  sources: {
    omt: { type: "vector", url: `${TILES}/planet` },
  },
  layers: [
    { id: "ground", type: "background", paint: { "background-color": "#131411" } },
    {
      id: "wood", type: "fill", source: "omt", "source-layer": "landcover",
      filter: ["==", ["get", "class"], "wood"], paint: { "fill-color": "#171914" },
    },
    { id: "water", type: "fill", source: "omt", "source-layer": "water", paint: { "fill-color": "#0a0e11" } },
    {
      id: "waterway", type: "line", source: "omt", "source-layer": "waterway",
      paint: { "line-color": "#0a0e11", "line-width": width(0.5, 6) },
    },
    {
      id: "paths", type: "line", source: "omt", "source-layer": "transportation", minzoom: 12,
      filter: ["==", ["get", "class"], "path"],
      paint: { "line-color": "#4a4b43", "line-width": width(0.3, 3), "line-dasharray": [2, 1.5] },
    },
    {
      id: "streets", type: "line", source: "omt", "source-layer": "transportation", minzoom: 11,
      filter: ["match", ["get", "class"], ["minor", "service", "track"], true, false],
      paint: { "line-color": "#2a2b26", "line-width": width(0.3, 9) },
    },
    {
      id: "roads", type: "line", source: "omt", "source-layer": "transportation",
      filter: ["match", ["get", "class"], ["primary", "secondary", "tertiary", "trunk"], true, false],
      paint: { "line-color": "#34352f", "line-width": width(0.4, 14) },
    },
    {
      id: "motorways", type: "line", source: "omt", "source-layer": "transportation",
      filter: ["==", ["get", "class"], "motorway"],
      paint: { "line-color": "#3b3c36", "line-width": width(0.8, 16) },
    },
    ...(buildings
      ? [{
          id: "buildings-3d", type: "fill-extrusion" as const, source: "omt", "source-layer": "building", minzoom: 14,
          paint: {
            "fill-extrusion-color": "#2e2f29",
            "fill-extrusion-height": ["coalesce", ["get", "render_height"], 6] as any,
            "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0] as any,
            "fill-extrusion-opacity": 0.85,
          },
        }]
      : []),
    {
      id: "road-names", type: "symbol", source: "omt", "source-layer": "transportation_name", minzoom: 13,
      layout: { "symbol-placement": "line", "text-field": name, "text-font": font, "text-size": 11 },
      paint: { "text-color": "#8f8d82", "text-halo-color": "#131411", "text-halo-width": 1.5 },
    },
    {
      id: "places", type: "symbol", source: "omt", "source-layer": "place",
      filter: ["match", ["get", "class"], ["city", "town", "village"], true, false],
      layout: {
        "text-field": name, "text-font": font,
        "text-size": ["match", ["get", "class"], "city", 15, "town", 13, 12],
      },
      paint: { "text-color": "#b3b0a4", "text-halo-color": "#131411", "text-halo-width": 1.5 },
    },
  ],
});

export type MapViewId = "dark" | "light" | "standard" | "3d";

export interface MapView {
  id: MapViewId;
  label: string;
  style: StyleSpecification | string;
  /** Camera tilt in degrees; the 3D view is also the only one that can be rotated. */
  pitch: number;
  /** Colour behind the preview swatch in the picker. */
  swatch: string;
}

export const MAP_VIEWS: MapView[] = [
  { id: "dark", label: "Dark", style: darkStyle(false), pitch: 0, swatch: "#131411" },
  { id: "light", label: "Light", style: `${TILES}/styles/positron`, pitch: 0, swatch: "#e9ece8" },
  { id: "standard", label: "Standard", style: `${TILES}/styles/liberty`, pitch: 0, swatch: "#cfe3c4" },
  { id: "3d", label: "3D", style: darkStyle(true), pitch: 60, swatch: "#2e2f29" },
];

export const DEFAULT_VIEW: MapViewId = "dark";
export const VIEW_STORAGE_KEY = "veloroute.mapview";
