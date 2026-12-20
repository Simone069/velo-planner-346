import type { Metadata, Viewport } from "next";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/jetbrains-mono";
import "lenis/dist/lenis.css";
import "@/styles/tokens.css";
import "@/styles/base.css";
import "@/styles/chrome.css";
import "@/styles/landing.css";
import "@/styles/planner.css";
import "@/styles/pages.css";
import Interactions from "@/components/motion/Interactions";

export const metadata: Metadata = {
  title: { default: "Veloroute", template: "%s | Veloroute" },
  description: "Cycling routes of the length you want, from wherever you start.",
};

export const viewport: Viewport = { themeColor: "#0f100d", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Interactions />
        {/* Reveals start hidden for visitors who accept motion; without scripts they must not stay so. */}
        <noscript>
          <style>{"[data-reveal]{opacity:1!important;transform:none!important}.ln>span{transform:none!important}"}</style>
        </noscript>
      </body>
    </html>
  );
}
