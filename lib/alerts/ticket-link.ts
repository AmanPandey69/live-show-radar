import type { EventRow, EventSource } from "@/lib/domain/types";

// Sources whose event URLs we actually fetched or read from the site's own listing: these pages exist.
const VERIFIED_SOURCES = ["district", "skillbox", "allevents"];

/**
 * The ticket button only ever points at a page we have seen exist. Links suggested by the AI or by news
 * articles are never used as "Open tickets" (they can be stale or wrong); instead we offer a ticket search.
 */
export function ticketLink(e: Pick<EventRow, "city" | "start_date_local">, sources: Pick<EventSource, "source_id" | "url">[], artist: string) {
  const s = VERIFIED_SOURCES.map((id) => sources.find((x) => x.source_id === id)).find(Boolean);
  if (s) return { url: s.url, label: "Open tickets ↗", verified: true as const };
  const q = `${artist} ${e.city} ${e.start_date_local ?? ""} tickets`.replace(/\s+/g, " ").trim();
  return { url: `https://www.google.com/search?q=${encodeURIComponent(q)}`, label: "Find tickets ↗", verified: false as const };
}
