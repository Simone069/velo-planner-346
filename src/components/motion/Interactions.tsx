"use client";

import gsap from "gsap";
import { useEffect } from "react";

/**
 * Two pointer effects, wired once for the whole page by event delegation, so any server-rendered
 * element can opt in with an attribute:
 *   data-spot       a glow that follows the pointer across the element (the idea of React Bits' SpotlightCard)
 *   data-magnetic   the element leans toward the pointer when it comes near (after React Bits' Magnet)
 * Both only run with a real pointer (not touch), and the lean is off when reduced motion is asked for.
 */
export default function Interactions() {
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

    const magnets = new Map<HTMLElement, { x: gsap.QuickToFunc; y: gsap.QuickToFunc; away: boolean }>();
    let lit: HTMLElement | null = null;
    let frame = 0;
    let last: PointerEvent | null = null;

    const lean = (el: HTMLElement) => {
      let m = magnets.get(el);
      if (!m) {
        m = {
          x: gsap.quickTo(el, "x", { duration: 0.5, ease: "power3.out" }),
          y: gsap.quickTo(el, "y", { duration: 0.5, ease: "power3.out" }),
          away: true,
        };
        magnets.set(el, m);
      }
      return m;
    };

    const update = () => {
      frame = 0;
      const e = last;
      if (!e) return;

      const spot = (e.target as Element | null)?.closest?.<HTMLElement>("[data-spot]") ?? null;
      if (spot !== lit) {
        lit?.classList.remove("is-lit");
        spot?.classList.add("is-lit");
        lit = spot;
      }
      if (spot) {
        const r = spot.getBoundingClientRect();
        spot.style.setProperty("--mx", `${e.clientX - r.left}px`);
        spot.style.setProperty("--my", `${e.clientY - r.top}px`);
      }

      if (calm.matches) return;
      document.querySelectorAll<HTMLElement>("[data-magnetic]").forEach((el) => {
        const r = el.getBoundingClientRect();
        const pad = Number(el.dataset.magnetic) || 36;
        const strength = Number(el.dataset.magneticStrength) || 0.3;
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const near =
          e.clientX > r.left - pad && e.clientX < r.right + pad && e.clientY > r.top - pad && e.clientY < r.bottom + pad;
        const m = lean(el);
        if (near) {
          m.away = false;
          m.x((e.clientX - cx) * strength);
          m.y((e.clientY - cy) * strength);
        } else if (!m.away) {
          m.away = true;
          // Let go with a little spring, as if released.
          gsap.to(el, { x: 0, y: 0, duration: 0.9, ease: "elastic.out(1, 0.45)", overwrite: true });
        }
      });
    };

    const move = (e: PointerEvent) => {
      last = e;
      if (!frame) frame = requestAnimationFrame(update);
    };
    const leave = () => {
      lit?.classList.remove("is-lit");
      lit = null;
      magnets.forEach((m, el) => {
        if (!m.away) {
          m.away = true;
          gsap.to(el, { x: 0, y: 0, duration: 0.9, ease: "elastic.out(1, 0.45)", overwrite: true });
        }
      });
    };

    document.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      document.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      cancelAnimationFrame(frame);
      magnets.forEach((_, el) => gsap.set(el, { clearProps: "x,y" }));
    };
  }, []);

  return null;
}
