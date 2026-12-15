"use client";

import { useEffect, useState } from "react";
import type { LngLat, Start } from "@/lib/types";

interface Props {
  id: string;
  label: string;
  placeholder: string;
  hint: string;
  /** Keep the label for screen readers only, when the caller shows its own. */
  hideLabel?: boolean;
  value: Start | null;
  onSelect: (place: Start) => void;
}

export default function PlaceSearch({ id, label, placeholder, hint, hideLabel = false, value, onSelect }: Props) {
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [places, setPlaces] = useState<Start[]>([]);
  const [active, setActive] = useState(0);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!typing) setText(value?.label ?? "");
  }, [value, typing]);

  useEffect(() => {
    const q = text.trim();
    setPlaces([]);
    setMessage("");
    if (!typing || q.length < 3) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({ q });
      if (value) {
        const [lng, lat]: LngLat = [value.lng, value.lat];
        params.set("lng", String(lng));
        params.set("lat", String(lat));
      }
      try {
        const res = await fetch(`/api/geocode?${params}`, { signal: abort.signal });
        const data = await res.json();
        if (!res.ok) return setMessage(data.error);
        setPlaces(data.places);
        setActive(0);
        if (!data.places.length) setMessage("No place found. Try a street and town, or click the map.");
      } catch {
        if (!abort.signal.aborted) setMessage("Address search is unreachable. Click the map instead.");
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [text, typing]);

  function choose(place: Start) {
    setTyping(false);
    setText(place.label);
    onSelect(place);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    // Enter while suggestions are still loading must not submit the previous start.
    if (e.key === "Enter" && typing) e.preventDefault();
    if (!places.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + places.length) % places.length);
    } else if (e.key === "Enter") {
      choose(places[active]);
    } else if (e.key === "Escape") {
      setTyping(false);
    }
  }

  const open = typing && places.length > 0;
  return (
    <div className="search" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setTyping(false)}>
      <label htmlFor={id} className={hideLabel ? "visually-hidden" : undefined}>{label}</label>
      <input
        id={id} className="field" value={text} placeholder={placeholder}
        autoComplete="off" role="combobox" aria-expanded={open} aria-controls={`${id}-places`} aria-autocomplete="list"
        onChange={(e) => { setTyping(true); setText(e.target.value); }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <ul className="options" id={`${id}-places`} role="listbox" onMouseDown={(e) => e.preventDefault()}>
          {places.map((p, i) => (
            <li key={`${p.lng},${p.lat},${i}`} role="presentation">
              <button type="button" role="option" aria-selected={i === active} onClick={() => choose(p)}>{p.label}</button>
            </li>
          ))}
        </ul>
      )}
      <p className="hint" role="status">{typing && message ? message : hint}</p>
    </div>
  );
}
