"use client";

// Add once to app/layout.tsx: <AttributionTracker />
import { useEffect } from "react";
import { captureAttribution } from "../lib/attribution";

export function AttributionTracker() {
  useEffect(() => {
    captureAttribution();
  }, []);
  return null;
}
