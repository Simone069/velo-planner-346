export type LngLat = [number, number];
/** [lng, lat] or [lng, lat, elevation in metres] */
export type Coordinate = number[];

export type SurfaceKey = "cycleway" | "path" | "street" | "road" | "mainRoad" | "other";
export type Surfaces = Partial<Record<SurfaceKey, number>>;

export interface Start {
  lng: number;
  lat: number;
  label: string;
}

export interface Route {
  coordinates: Coordinate[];
  distanceM: number;
  durationS: number;
  ascentM: number | null;
  surfaces: Surfaces;
  /** Way type per stretch as [from, to, type] point indexes; only used while planning. */
  ways?: [number, number, SurfaceKey][];
}

export interface SavedRoute {
  id: string;
  share_id: string;
  name: string;
  start_label: string;
  start_lng: number;
  start_lat: number;
  target_distance_m: number;
  distance_m: number;
  duration_s: number;
  ascent_m: number | null;
  geometry: Coordinate[];
  end_label: string | null;
  end_lng: number | null;
  end_lat: number | null;
  surfaces: Surfaces;
  created_at: string;
}

export const MIN_KM = 5;
export const MAX_KM = 2000;
/** The hosted openrouteservice API caps its round trip feature at 100 km. */
export const ROUND_TRIP_MAX_M = 100_000;
