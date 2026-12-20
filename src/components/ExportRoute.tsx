"use client";

import { useEffect, useRef, useState } from "react";
import { fileName, toCsv, toGpx } from "@/lib/export";
import type { Coordinate } from "@/lib/types";

/** The export button in the top right corner of the map, shown whenever a route is on it. */
export default function ExportRoute({ name, coordinates }: { name: string; coordinates: Coordinate[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  function download(extension: "gpx" | "csv") {
    const content = (extension === "gpx" ? toGpx : toCsv)(name, coordinates);
    const type = extension === "gpx" ? "application/gpx+xml" : "text/csv";
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = Object.assign(document.createElement("a"), { href: url, download: fileName(name, extension) });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setOpen(false);
  }

  return (
    <div className="export-box" ref={box}>
      <button
        type="button" className="btn export-button" aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" />
        </svg>
        <span>Export</span>
      </button>
      {open && (
        <div className="export-menu" role="menu" aria-label="Export route">
          <button type="button" role="menuitem" onClick={() => download("gpx")}>
            <strong>GPX file</strong>
            <span>For bike computers and navigation apps</span>
          </button>
          <button type="button" role="menuitem" onClick={() => download("csv")}>
            <strong>CSV file</strong>
            <span>For Google My Maps. It shows the route but does not navigate it.</span>
          </button>
          <a role="menuitem" href="https://www.google.com/mymaps" target="_blank" rel="noreferrer">
            Open Google My Maps
          </a>
        </div>
      )}
    </div>
  );
}
