import { NextResponse } from "next/server";
import { Gemini } from "@/lib/ai/gemini";
import { aiExtract } from "@/lib/ai/tasks";
import { getRepo } from "@/lib/db";
import { enforceTruth } from "@/lib/pipeline/truth";
import { heuristicExtract } from "@/lib/pipeline/heuristic";
import { ArtistMatcher } from "@/lib/text/match";
import { utcToIstDate } from "@/lib/text/dates-ist";
import { sha256 } from "@/lib/text/normalize";

export const maxDuration = 60;

// Tiny per-instance rate limit so the public demo can't drain the AI budget.
const hits = new Map<string, number[]>();

/** Public "Try the AI": runs the real Gemini extraction + truth gate on pasted text. Nothing is saved or emailed. */
export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 6) return NextResponse.json({ error: "Too many tries. Please wait a minute." }, { status: 429 });
  hits.set(ip, [...recent, now]);

  const { text } = (await req.json().catch(() => ({}))) as { text?: string };
  const input = String(text ?? "").trim().slice(0, 2000);
  if (input.length < 20) return NextResponse.json({ error: "Paste a show announcement (at least a sentence)." }, { status: 400 });

  const repo = getRepo();
  const gemini = Gemini.fromEnv(repo);
  const t0 = Date.now();
  const today = utcToIstDate(new Date().toISOString());
  const r = await aiExtract(gemini, { text: input, url: "https://demo.invalid/try", today, artistHints: [], priority: "normal", cacheKey: sha256(`try|${input}`) });

  let engine: "gemini" | "rules" = "gemini";
  let events = r.ok ? (r.data.is_event_announcement ? r.data.events : []) : [];
  if (!r.ok) {
    // Fallback: deterministic parser, so the demo still shows something honest.
    engine = "rules";
    const artists = await repo.listArtists();
    const matcher = new ArtistMatcher({ artists, aliases: await repo.listAliases(), blocks: [] });
    const h = heuristicExtract(input, matcher.match(input), new Date());
    events = h ? [h] : [];
  }
  const checked = events.map((c) => {
    const { candidate, report } = enforceTruth(c, input);
    return { candidate, rejected: report.rejected, reason: report.reason, dropped: report.dropped };
  });
  return NextResponse.json({ engine, model: gemini.model, ms: Date.now() - t0, aiError: r.ok ? null : r.reason, events: checked });
}
