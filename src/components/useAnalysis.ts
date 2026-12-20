"use client";

import { useMemo } from "react";
import { analyse, type Analysis } from "@/lib/profile";
import type { Coordinate } from "@/lib/types";

// One pass over a route's line serves the figures, the chart and the stages alike.
const cache = new WeakMap<Coordinate[], Analysis>();

export function analysisFor(coords: Coordinate[]): Analysis {
  let a = cache.get(coords);
  if (!a) {
    a = analyse(coords);
    cache.set(coords, a);
  }
  return a;
}

export function useAnalysis(coords: Coordinate[] | null | undefined): Analysis | null {
  return useMemo(() => (coords && coords.length > 1 ? analysisFor(coords) : null), [coords]);
}
