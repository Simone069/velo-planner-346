import type { Metadata, Viewport } from "next";
import Link from "next/link";
import LandingScenes from "@/components/landing/LandingScenes";
import Motion from "@/components/motion/Motion";
import TopBar from "@/components/TopBar";
import { ridge } from "@/lib/ridge";

export const metadata: Metadata = {
  title: { absolute: "Veloroute: cycling routes of the length you want" },
  description: "Name the distance and how hilly it should be. Veloroute draws the loop, or the way from A to B, and hands you a GPX file.",
};
export const viewport: Viewport = { themeColor: "#ede9de", colorScheme: "light" };

const TICKS = [5, 10, 20, 50, 100, 200, 500, 1000, 2000];
const at = (km: number) => (Math.log(km / 5) / Math.log(400)) * 100;

export default function Landing() {
  const hero = ridge(11, 1600, 420, 200);
  const profile = ridge(5, 1200, 360, 420);

  return (
    <div className="theme-paper landing">
      <Motion progress />
      <LandingScenes />
      <div className="progress" aria-hidden="true"><i data-scroll-progress /></div>
      <TopBar />

      <main>
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-ridge" aria-hidden="true">
            <div className="grid"><span>1 200 m</span><span>800 m</span><span>400 m</span></div>
            <svg viewBox="0 0 1600 420" preserveAspectRatio="none" data-parallax="-16">
              <path className="area" d={hero.area} />
              <path className="line" d={hero.line} />
            </svg>
          </div>

          <div className="wrap hero-inner">
            <p className="eyebrow" data-reveal><b>01</b> — Route planner · loops and A to B</p>
            <div className="hero-layout">
              <h1 id="hero-title" className="hero-title" data-lines>
                <span className="ln"><span>Name the</span></span>
                <span className="ln"><span>distance.</span></span>
                <span className="ln"><span>We draw</span></span>
                <span className="ln"><span className="accent">the road.</span></span>
              </h1>
              <div className="hero-aside" data-reveal data-reveal-delay="0.55">
                <p className="lede">
                  Say how far, how hilly and from where. Veloroute builds a ride that fits, or the shortest way
                  through your stops, and exports it for your bike computer.
                </p>
                <div className="hero-cta">
                  <Link href="/plan" className="btn big" data-magnetic="48" data-magnetic-strength="0.35">
                    Start planning <span className="arrow" aria-hidden="true">→</span>
                  </Link>
                  <p className="eyebrow scroll-cue"><i aria-hidden="true" />Scroll for the range</p>
                </div>
              </div>
            </div>
          </div>

          <dl className="wrap facts">
            <div data-spot><dt>Any length you ask for</dt><dd>5–2000<small>km</small></dd></div>
            <div data-spot><dt>Ridden through, in your order</dt><dd>8<small>stops</small></dd></div>
            <div data-spot><dt>For head units and My Maps</dt><dd>GPX<small>+ CSV</small></dd></div>
            <div data-spot><dt>Share a saved route</dt><dd>1<small>link</small></dd></div>
          </dl>
        </section>

        <section className="seq" id="range" data-seq aria-labelledby="range-title">
          <div className="seq-stage">
            <div className="wrap seq-top">
              <p className="eyebrow" id="range-title"><b>02</b> — The range</p>
              <p className="eyebrow"><span data-seq-step>01</span> / 03</p>
            </div>
            <div className="wrap seq-body">
              <div className="seq-readout">
                <p className="eyebrow">Distance</p>
                <p className="seq-figure"><span data-seq-km>40</span><span className="seq-unit">km</span></p>
                <p className="seq-kind" data-seq-kind>After-work loop</p>
                <div className="seq-ruler" aria-hidden="true">
                  {TICKS.map((km) => (
                    <i key={km} className="tick" style={{ left: `${at(km).toFixed(2)}%` }}><span>{km}</span></i>
                  ))}
                  <i className="needle" data-seq-needle />
                </div>
              </div>

              <ol className="seq-steps">
                <li data-seq-item className="is-on">
                  <p className="eyebrow">01 · Distance</p>
                  <h2>From a coffee spin to two thousand kilometres.</h2>
                  <p>One ruler, logarithmic so that short rides stay easy to pick. Type a number if you know it.</p>
                </li>
                <li data-seq-item>
                  <p className="eyebrow">02 · Climbing</p>
                  <h2>Flat, hilly, mountain. Or metres.</h2>
                  <p>The planner tries several shapes and keeps the one whose length and climbing come closest to your wish.</p>
                </li>
                <li data-seq-item>
                  <p className="eyebrow">03 · Take it with you</p>
                  <h2>GPX, CSV or a link.</h2>
                  <p>Send the track to your bike computer, open it in Google My Maps, or share the page with whoever rides along.</p>
                </li>
              </ol>

              <figure className="seq-chart">
                <svg viewBox="0 0 1200 360" preserveAspectRatio="none" aria-hidden="true">
                  <path className="base" d={profile.line} />
                  <path className="draw" d={profile.line} data-seq-path />
                  <circle className="dot" r="7" cx="0" cy={profile.points[0][1]} data-seq-dot />
                </svg>
                <figcaption className="eyebrow">Illustrative profile, not a real route</figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section className="finale-wrap" aria-labelledby="finale-title">
          <div className="theme-ink finale" data-finale>
            <div className="finale-ghost" aria-hidden="true" data-parallax="-12">5–2000</div>
            <div className="wrap finale-inner">
              <p className="eyebrow" data-reveal><b>03</b> — Your turn</p>
              <h2 id="finale-title" data-lines>
                <span className="ln"><span>Pick a start.</span></span>
                <span className="ln"><span className="accent">The route follows.</span></span>
              </h2>
              <p className="lede" data-reveal>
                Search an address or tap the map. As soon as the start and the distance are set, the route appears by itself.
              </p>
              <div className="finale-actions" data-reveal>
                <Link href="/plan" className="btn big" data-magnetic="48" data-magnetic-strength="0.35">
                  Open the planner <span className="arrow" aria-hidden="true">→</span>
                </Link>
                <Link href="/routes" className="textlink">Saved routes</Link>
              </div>
            </div>
            <footer className="foot">
              <span>Map data © OpenStreetMap contributors · OpenFreeMap</span>
              <span>Routing © openrouteservice</span>
            </footer>
          </div>
        </section>
      </main>
    </div>
  );
}
