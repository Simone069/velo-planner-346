import type { StyleSpecification } from "maplibre-gl";

// A deliberately quiet dark style on OpenFreeMap's OpenMapTiles vector tiles:
// land, water, woods, roads, bike paths and place names. No POIs, no buildings.
const TILES = "https://tiles.openfreemap.org";
const font = ["Noto Sans Regular"];
const name = ["coalesce", ["get", "name:latin"], ["get", "name"]] as any;
const width = (a: number, b: number) =>
  ["interpolate", ["exponential", 1.5], ["zoom"], 8, a, 18, b] as any;

export const mapStyle: StyleSpecification = {
  version: 8,
  glyphs: `${TILES}/fonts/{fontstack}/{range}.pbf`,
  sources: {
    omt: { type: "vector", url: `${TILES}/planet` },
  },
  layers: [
    { id: "ground", type: "background", paint: { "background-color": "#161a18" } },
    {
      id: "wood", type: "fill", source: "omt", "source-layer": "landcover",
      filter: ["==", ["get", "class"], "wood"], paint: { "fill-color": "#19201c" },
    },
    { id: "water", type: "fill", source: "omt", "source-layer": "water", paint: { "fill-color": "#0c1215" } },
    {
      id: "waterway", type: "line", source: "omt", "source-layer": "waterway",
      paint: { "line-color": "#0c1215", "line-width": width(0.5, 6) },
    },
    {
      id: "paths", type: "line", source: "omt", "source-layer": "transportation", minzoom: 12,
      filter: ["==", ["get", "class"], "path"],
      paint: { "line-color": "#47524c", "line-width": width(0.3, 3), "line-dasharray": [2, 1.5] },
    },
    {
      id: "streets", type: "line", source: "omt", "source-layer": "transportation", minzoom: 11,
      filter: ["match", ["get", "class"], ["minor", "service", "track"], true, false],
      paint: { "line-color": "#2a302d", "line-width": width(0.3, 9) },
    },
    {
      id: "roads", type: "line", source: "omt", "source-layer": "transportation",
      filter: ["match", ["get", "class"], ["primary", "secondary", "tertiary", "trunk"], true, false],
      paint: { "line-color": "#363d39", "line-width": width(0.4, 14) },
    },
    {
      id: "motorways", type: "line", source: "omt", "source-layer": "transportation",
      filter: ["==", ["get", "class"], "motorway"],
      paint: { "line-color": "#3d4440", "line-width": width(0.8, 16) },
    },
    {
      id: "road-names", type: "symbol", source: "omt", "source-layer": "transportation_name", minzoom: 13,
      layout: { "symbol-placement": "line", "text-field": name, "text-font": font, "text-size": 11 },
      paint: { "text-color": "#7f8983", "text-halo-color": "#161a18", "text-halo-width": 1.5 },
    },
    {
      id: "places", type: "symbol", source: "omt", "source-layer": "place",
      filter: ["match", ["get", "class"], ["city", "town", "village"], true, false],
      layout: {
        "text-field": name, "text-font": font,
        "text-size": ["match", ["get", "class"], "city", 15, "town", 13, 12],
      },
      paint: { "text-color": "#a9b1ac", "text-halo-color": "#161a18", "text-halo-width": 1.5 },
    },
  ],
};
