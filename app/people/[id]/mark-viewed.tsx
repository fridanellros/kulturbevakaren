"use client";

import { useEffect } from "react";

/**
 * Notes that the person's events were shown, once the page is on screen. An
 * effect, not the page's render, so a prefetch of the page counts for nothing.
 */
export function MarkViewed({
  personId,
  markViewed,
}: {
  personId: number;
  markViewed: (personId: number) => Promise<void>;
}) {
  useEffect(() => {
    void markViewed(personId);
  }, [personId, markViewed]);
  return null;
}
