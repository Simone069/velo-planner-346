"use client";

export type Mode = "loop" | "route";

const icon = {
  width: 28, height: 28, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8,
  strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true,
} as const;

/** The first thing in the planning panel: a round trip, or a way from A to B. */
export default function ModeChoice({ onChoose }: { onChoose: (mode: Mode) => void }) {
  return (
    <section className="section mode-choice" aria-labelledby="mode-title">
      <h3 className="section-title" id="mode-title">What do you want to ride?</h3>
      <div className="mode-options">
        <button type="button" className="mode-card" onClick={() => onChoose("loop")}>
          <svg {...icon}>
            <path d="M20 12a8 8 0 1 1-2.6-5.9" />
            <path d="M20 4v4.5h-4.5" />
          </svg>
          <strong>Loop</strong>
          <span>A round trip that ends where it starts. You choose how long and how hilly it is.</span>
        </button>
        <button type="button" className="mode-card" onClick={() => onChoose("route")}>
          <svg {...icon}>
            <circle cx="6" cy="6" r="2.5" />
            <circle cx="18" cy="18" r="2.5" />
            <path d="M8.5 7C15 7 9 17 15.5 17" />
          </svg>
          <strong>Route</strong>
          <span>From A to B, with stops if you like. Always the shortest way.</span>
        </button>
      </div>
    </section>
  );
}
