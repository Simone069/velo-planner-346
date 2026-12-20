"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect } from "react";

gsap.registerPlugin(ScrollTrigger);

const MIN_KM = 5;
const MAX_KM = 2000;

/** The planner's own rounding: finer steps for short rides. */
function nice(km: number) {
  const step = km < 100 ? 1 : km < 500 ? 5 : 25;
  return Math.round(km / step) * step;
}

const KINDS: [number, string][] = [
  [15, "A coffee spin"],
  [45, "After-work loop"],
  [110, "A full day out"],
  [300, "A long weekend"],
  [800, "A week on the bike"],
  [Infinity, "An expedition"],
];
const kindOf = (km: number) => KINDS.find(([max]) => km <= max)![1];

/**
 * The scroll choreography of the landing page. The markup is rendered on the server; this finds its parts
 * by data attribute and ties them to the scroll position:
 *  - the ridge behind the hero drifts slower than the page (parallax)
 *  - the tall "range" section stays on screen while distance, ruler, line and captions follow the scroll
 *  - the closing panel opens up like a curtain
 * With reduced motion none of it runs, and the CSS lays the page out to be read in one go.
 */
export default function LandingScenes() {
  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const ctx = gsap.context(() => {
        gsap.utils.toArray<HTMLElement>("[data-parallax]").forEach((el) => {
          gsap.to(el, {
            yPercent: Number(el.dataset.parallax), ease: "none",
            scrollTrigger: { trigger: el.parentElement, start: "top bottom", end: "bottom top", scrub: true },
          });
        });

        const seq = document.querySelector<HTMLElement>("[data-seq]");
        if (seq) {
          const km = seq.querySelector<HTMLElement>("[data-seq-km]")!;
          const kind = seq.querySelector<HTMLElement>("[data-seq-kind]")!;
          const needle = seq.querySelector<HTMLElement>("[data-seq-needle]")!;
          const step = seq.querySelector<HTMLElement>("[data-seq-step]")!;
          const items = seq.querySelectorAll<HTMLElement>("[data-seq-item]");
          const path = seq.querySelector<SVGPathElement>("[data-seq-path]")!;
          const dot = seq.querySelector<SVGCircleElement>("[data-seq-dot]")!;
          const length = path.getTotalLength();
          gsap.set(path, { strokeDasharray: length, strokeDashoffset: length });
          let current = -1;
          let currentKind = "";

          const apply = (p: number) => {
            const value = nice(MIN_KM * (MAX_KM / MIN_KM) ** p);
            km.textContent = String(value);
            const label = kindOf(value);
            if (label !== currentKind) {
              currentKind = label;
              kind.textContent = label;
            }
            needle.style.left = `${p * 100}%`;
            path.style.strokeDashoffset = String(length * (1 - p));
            const at = path.getPointAtLength(length * p);
            dot.setAttribute("cx", String(at.x));
            dot.setAttribute("cy", String(at.y));
            const index = p < 0.34 ? 0 : p < 0.67 ? 1 : 2;
            if (index !== current) {
              current = index;
              items.forEach((item, i) => item.classList.toggle("is-on", i === index));
              step.textContent = `0${index + 1}`;
            }
          };
          apply(0);

          // Scrubbing a tween (not the raw scroll) gives the numbers the same lag as the page itself.
          const state = { p: 0 };
          gsap.to(state, {
            p: 1, ease: "none", onUpdate: () => apply(state.p),
            scrollTrigger: { trigger: seq, start: "top top+=56", end: "bottom bottom", scrub: 0.6 },
          });
        }

        const finale = document.querySelector<HTMLElement>("[data-finale]");
        if (finale) {
          gsap.fromTo(
            finale,
            { clipPath: "inset(16% 7% 0% 7% round 40px 40px 0px 0px)" },
            {
              clipPath: "inset(0% 0% 0% 0% round 0px 0px 0px 0px)", ease: "none",
              scrollTrigger: { trigger: finale.parentElement, start: "top 85%", end: "top 15%", scrub: 0.5 },
            },
          );
        }
      });
      return () => ctx.revert();
    });
    return () => mm.revert();
  }, []);

  return null;
}
