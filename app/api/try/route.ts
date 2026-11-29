import { NextResponse } from "next/server";
import { Gemini } from "@/lib/ai/gemini";
import { aiExtract, aiVision } from "@/lib/ai/tasks";
import { getRepo } from "@/lib/db";
import type { Candidate } from "@/lib/domain/schemas";
import { enforceTruth } from "@/lib/pipeline/truth";
import { heuristicExtract } from "@/lib/pipeline/heuristic";
import { ArtistMatcher } from "@/lib/text/match";
import { utcToIstDate } from "@/lib/text/dates-ist";
import { sha256 } from "@/lib/text/normalize";

export const maxDuration = 60;

// Tiny per-instance rate limit so the public demo can't drain the AI budget.
const hits = new Map<string, number[]>();
const IMAGE_TYPES = /^image\/(png|jpe?g|webp|gif)$/;

type Img = { mimeType: string; base64: string };
type Body = { text?: string; image?: Img; sample?: boolean };

/**
 * Public "Scan with AI" demo. Image (pasted/uploaded screenshot or a real poster from today's radar) or text
 * → Gemini Flash → truth check (every fact must be quoted from the text / the poster's transcript).
 * Nothing is saved or emailed.
 */
export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 6) return NextResponse.json({ error: "Too many scans. Please wait a minute." }, { status: 429 });
  hits.set(ip, [...recent, now]);

  const body = (await req.json().catch(() => ({}))) as Body;
  const repo = getRepo();
  const gemini = Gemini.fromEnv(repo);
  const today = utcToIstDate(new Date().toISOString());
  const t0 = Date.now();
  const [artists, aliases] = await Promise.all([repo.listArtists(), repo.listAliases()]);
  const matcher = new ArtistMatcher({ artists, aliases, blocks: [] });
  const hints = artists.filter((a) => a.enabled).map((a) => a.name);

  let image: Img | null = body.image ?? null;
  let sample: { id: string; title: string } | null = null;

  if (body.sample) {
    // A real poster from today's radar (District cover images are JPEG/PNG).
    const events = (await repo.listEvents({ fromDate: today })).filter((e) => e.confidence === "confirmed" && !e.is_demo && e.image_url && /district\.in/.test(e.image_url));
    const pool = [...events.filter((e) => e.city === "Bengaluru"), ...events.filter((e) => e.city !== "Bengaluru")].slice(0, 8);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return NextResponse.json({ error: "No poster available right now. Try uploading a screenshot." }, { status: 404 });
    try {
      const res = await fetch(pick.image_url!, { headers: { "user-agent": "LiveShowRadar/1.0 (+poster demo)" }, signal: AbortSignal.timeout(12_000) });
      const type = (res.headers.get("content-type") ?? "image/jpeg").split(";")[0];
      const buf = Buffer.from(await res.arrayBuffer());
      if (!res.ok || !IMAGE_TYPES.test(type) || buf.length > 4_500_000) throw new Error(`poster fetch ${res.status} ${type}`);
      image = { mimeType: type, base64: buf.toString("base64") };
      sample = { id: pick.id, title: pick.title };
      // Like a real post's caption: the listing text from the ticket page we already verified.
      const when = pick.start_date_local ? new Date(`${pick.start_date_local}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "";
      body.text = `${pick.title}\n${pick.venue_name_raw ? `${pick.venue_name_raw}, ` : ""}${pick.city}${when ? `\n${when}` : ""}`;
    } catch {
      return NextResponse.json({ error: "Couldn't load today's poster. Try uploading a screenshot instead." }, { status: 502 });
    }
  }

  let mode: "image" | "text" = "text";
  let engine: "gemini" | "rules" | "none" = "gemini";
  let aiError: string | null = null;
  let events: Candidate[] = [];
  let checkText = "";

  if (image) {
    mode = "image";
    if (!IMAGE_TYPES.test(image.mimeType)) return NextResponse.json({ error: "Please use a PNG, JPG, WEBP or GIF image." }, { status: 400 });
    if (image.base64.length > 6_000_000) return NextResponse.json({ error: "Image too large. Try a smaller screenshot." }, { status: 413 });
    const caption = String(body.text ?? "").trim().slice(0, 1000);
    const r = await aiVision(gemini, { image, caption, today, artistHints: hints });
    if (r.ok) {
      checkText = `${caption}\n${r.data.transcript}`;
      events = r.data.is_event_announcement ? r.data.events : [];
    } else {
      engine = "none"; // no honest non-AI fallback for images: say so instead of guessing
      aiError = r.reason;
    }
  } else {
    const input = String(body.text ?? "").trim().slice(0, 2000);
    if (input.length < 20) return NextResponse.json({ error: "Paste an announcement, or upload a screenshot." }, { status: 400 });
    checkText = input;
    const r = await aiExtract(gemini, { text: input, url: "https://demo.invalid/try", today, artistHints: [], priority: "high", cacheKey: sha256(`try|${input}`) });
    if (r.ok) events = r.data.is_event_announcement ? r.data.events : [];
    else {
      engine = "rules";
      aiError = r.reason;
      const h = heuristicExtract(input, matcher.match(input), new Date());
      events = h ? [h] : [];
    }
  }

  const checked = events.map((c) => {
    const { candidate, report } = enforceTruth(c, checkText);
    const names = `${candidate.title}\n${candidate.artists.map((a) => a.name).join("\n")}`;
    const followed = [...new Set(matcher.match(names).filter((m) => !m.blocked).map((m) => m.artist_name))];
    return { candidate, rejected: report.rejected, reason: report.reason, dropped: report.dropped, followed };
  });

  return NextResponse.json({ mode, engine, model: gemini.model, ms: Date.now() - t0, aiError, sample, caption: body.sample ? body.text : null, transcript: checkText.trim().slice(0, 1500), events: checked });
}
