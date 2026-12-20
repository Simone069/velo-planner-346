"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useEffect } from "react";

gsap.registerPlugin(ScrollTrigger);

interface Props {
  /** Soft, inertial scrolling for the page. Off for pages that are a map with its own scrolling panels. */
  smooth?: boolean;
  /** Fills a bar with the scroll position of the page: an element with data-scroll-progress. */
  progress?: boolean;
}

/**
 * The page's motion, in one place: soft scrolling (Lenis, driven by GSAP's ticker so both share one clock),
 * and the reveals of elements marked data-reveal or .ln. Everything is skipped for people who ask for
 * reduced motion; the CSS shows those elements as they are.
 */
export default function Motion({ smooth = true, progress = false }: Props) {
  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      let lenis: Lenis | null = null;
      let tick: ((time: number) => void) | null = null;
      if (smooth) {
        // A low lerp makes the page lag behind the wheel and settle: heavy and calm rather than snappy.
        lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, anchors: true });
        lenis.on("scroll", ScrollTrigger.update);
        tick = (time) => lenis!.raf(time * 1000);
        gsap.ticker.add(tick);
        gsap.ticker.lagSmoothing(0);
      }

      // Block-level reveals: a short rise and fade, once, as they come into view.
      gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
        const delay = Number(el.dataset.revealDelay ?? 0);
        gsap.to(el, {
          opacity: 1, y: 0, duration: 0.9, delay, ease: "power3.out",
          scrollTrigger: { trigger: el, start: "top 90%", once: true },
        });
      });

      // Headlines: each line slides up out of its own mask.
      gsap.utils.toArray<HTMLElement>("[data-lines]").forEach((el) => {
        const lines = el.querySelectorAll<HTMLElement>(".ln > span");
        if (!lines.length) return;
        gsap.to(lines, {
          y: 0, duration: 1.05, ease: "power4.out",
          stagger: 0.09, delay: Number(el.dataset.linesDelay ?? 0),
          scrollTrigger: { trigger: el, start: "top 92%", once: true },
        });
      });

      let bar: gsap.core.Tween | null = null;
      const fill = progress ? document.querySelector<HTMLElement>("[data-scroll-progress]") : null;
      if (fill) {
        bar = gsap.fromTo(fill, { scaleX: 0 }, {
          scaleX: 1, ease: "none",
          scrollTrigger: { start: 0, end: "max", scrub: 0.3 },
        });
      }

      // Fonts and images change the page's height; measure again once everything has settled.
      const refresh = () => ScrollTrigger.refresh();
      window.addEventListener("load", refresh);
      document.fonts?.ready.then(refresh);

      return () => {
        window.removeEventListener("load", refresh);
        bar?.kill();
        if (tick) gsap.ticker.remove(tick);
        lenis?.destroy();
      };
    });
    return () => mm.revert();
  }, [smooth, progress]);

  return null;
}
