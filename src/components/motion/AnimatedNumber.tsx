"use client";

import gsap from "gsap";
import { useEffect, useRef } from "react";

interface Props {
  value: number;
  /** Digits after the point. */
  decimals?: number;
  /** Insert a thin space between thousands, as in 1 250. */
  group?: boolean;
  className?: string;
}

const format = (n: number, decimals: number, group: boolean) => {
  const text = n.toFixed(decimals);
  if (!group) return text;
  const [int, frac] = text.split(".");
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, "\u2009") + (frac ? `.${frac}` : "");
};

/**
 * A figure that counts to its new value instead of jumping. Digits are tabular, so the width holds still.
 * The final value is always the text content, so people who ask for reduced motion see it at once.
 */
export default function AnimatedNumber({ value, decimals = 0, group = false, className }: Props) {
  const el = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);

  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm || shown.current === value) {
      shown.current = value;
      node.textContent = format(value, decimals, group);
      return;
    }
    const counter = { n: shown.current };
    const tween = gsap.to(counter, {
      n: value, duration: 0.7, ease: "power3.out",
      onUpdate: () => {
        shown.current = counter.n;
        node.textContent = format(counter.n, decimals, group);
      },
      onComplete: () => {
        shown.current = value;
        node.textContent = format(value, decimals, group);
      },
    });
    return () => void tween.kill();
  }, [value, decimals, group]);

  return <span ref={el} className={className}>{format(value, decimals, group)}</span>;
}
