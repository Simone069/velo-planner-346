"use client";

import { useState } from "react";

export default function CopyLink({ path, secondary = false }: { path: string; secondary?: boolean }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const [url, setUrl] = useState("");

  async function copy() {
    const full = new URL(path, window.location.origin).toString();
    setUrl(full);
    try {
      await navigator.clipboard.writeText(full);
      setState("copied");
      setTimeout(() => setState("idle"), 2500);
    } catch {
      setState("manual"); // clipboard unavailable, for example over plain http
    }
  }

  return (
    <>
      <button type="button" className={secondary ? "linkbutton" : "btn ghost"} onClick={copy}>
        {state === "copied" ? "Link copied" : "Copy link"}
      </button>
      {state === "manual" && (
        <input className="field" readOnly value={url} aria-label="Route link" onFocus={(e) => e.target.select()} autoFocus />
      )}
    </>
  );
}
