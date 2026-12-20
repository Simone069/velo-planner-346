import type { Metadata } from "next";
import Planner from "@/components/Planner";

export const metadata: Metadata = { title: "Planner" };

export default function Plan() {
  return <Planner />;
}
