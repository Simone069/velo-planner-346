"use client";

import { fileName, toCsv, toGpx } from "@/lib/export";
import type { Coordinate } from "@/lib/types";

export default function ExportRoute({ name, coordinates }: { name: string; coordinates: Coordinate[] }) {
  function download(extension: "gpx" | "csv") {
    const content = (extension === "gpx" ? toGpx : toCsv)(name, coordinates);
    const type = extension === "gpx" ? "application/gpx+xml" : "text/csv";
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = Object.assign(document.createElement("a"), { href: url, download: fileName(name, extension) });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="export">
      <p className="label">Export</p>
      <div className="actions">
        <button type="button" className="button secondary" onClick={() => download("gpx")}>Download GPX</button>
        <button type="button" className="button secondary" onClick={() => download("csv")}>Download CSV</button>
      </div>
      <p className="hint">
        For Google Maps, import the file at{" "}
        <a href="https://www.google.com/mymaps" target="_blank" rel="noreferrer">Google My Maps</a>. It shows the
        route but does not navigate it.
      </p>
    </div>
  );
}
