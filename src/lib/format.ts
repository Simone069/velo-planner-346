export function formatKm(meters: number): string {
  return (meters / 1000).toFixed(1);
}

export function formatDuration(seconds: number): string {
  const total = Math.round(seconds / 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min`;
}

export function distanceNote(actualM: number, targetM: number): string {
  const diff = actualM - targetM;
  const km = formatKm(Math.abs(diff));
  if (km === "0.0") return `Exactly the ${targetM / 1000} km you asked for`;
  return `${km} km ${diff > 0 ? "longer" : "shorter"} than the ${targetM / 1000} km you asked for`;
}

/** Hours and minutes apart, for figures that show the units small: 2 h 05 min is [2, "05"]. */
export function splitDuration(seconds: number): { h: number; m: string } {
  const total = Math.round(seconds / 60);
  return { h: Math.floor(total / 60), m: String(total % 60).padStart(2, "0") };
}

/** Whole metres with a thin space between thousands: 1 250. */
export function formatMetres(m: number): string {
  return Math.round(m).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u2009");
}
