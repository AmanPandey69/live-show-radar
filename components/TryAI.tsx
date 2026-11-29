"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

const SAMPLE_TEXT = `The Local Train are coming to Bengaluru! 🎸
Catch them live at Phoenix Marketcity, Whitefield, Bengaluru on Saturday, 23 January 2027. Doors open 6 PM, show at 7:30 PM.
Early bird tickets are live now on District at ₹999, limited quantity, valid till 10th Jan.
Phase 2 tickets from ₹1,499.`;

type Tier = { tier_type: string; name_raw: string; price_inr_min: number | null; sale_end_date: string | null; quantity_note: string | null; availability: string };
type Cand = { artists: { name: string }[]; title: string; venue: string | null; city: string; date: string | null; show_time: string | null; doors_time: string | null; tiers: Tier[] };
type Ev = { candidate: Cand; rejected: boolean; reason: string | null; dropped: string[]; followed: string[] };
type Result = { mode: "image" | "text"; engine: string; model: string; ms: number; aiError: string | null; sample: { id: string; title: string } | null; caption: string | null; transcript: string; events: Ev[]; error?: string };

/** Downscale to ≤1400px JPEG in the browser: smaller upload, fewer AI tokens. */
async function toJpeg(file: Blob): Promise<{ mimeType: string; base64: string; preview: string }> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const url = c.toDataURL("image/jpeg", 0.85);
  return { mimeType: "image/jpeg", base64: url.split(",")[1], preview: url };
}

const fmtDate = (d: string | null) => (d ? new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : null);

function ticketSummary(tiers: Tier[]): { text: string; hot: boolean } {
  const eb = tiers.find((t) => t.tier_type === "early_bird" || t.tier_type === "phase_1");
  if (eb) {
    const bits = [eb.availability === "open" ? "Early-bird open" : eb.availability === "upcoming" ? "Early-bird coming soon" : eb.availability === "sold_out" ? "Early-bird sold out" : "Early-bird listed"];
    if (eb.price_inr_min) bits.push(`₹${eb.price_inr_min.toLocaleString("en-IN")}`);
    if (eb.sale_end_date) bits.push(`until ${fmtDate(eb.sale_end_date)}`);
    else if (eb.quantity_note) bits.push(eb.quantity_note);
    return { text: bits.join(" · "), hot: eb.availability === "open" };
  }
  const any = tiers.find((t) => t.price_inr_min);
  if (any) return { text: `Tickets from ₹${Math.min(...tiers.filter((t) => t.price_inr_min).map((t) => t.price_inr_min!)).toLocaleString("en-IN")}`, hot: false };
  return { text: "No ticket details shown", hot: false };
}

export function TryAI() {
  const [tab, setTab] = useState<"image" | "text">("image");
  const [img, setImg] = useState<{ mimeType: string; base64: string; preview: string } | null>(null);
  const [text, setText] = useState(SAMPLE_TEXT);
  const [busy, setBusy] = useState<null | "scan" | "sample">(null);
  const [res, setRes] = useState<Result | null>(null);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async (f: File | Blob | null) => {
    if (!f || !f.type.startsWith("image/")) return;
    try {
      setImg(await toJpeg(f));
      setRes(null);
      setTab("image");
    } catch {
      setRes({ error: "Couldn't read that image. Try a PNG or JPG screenshot." } as Result);
    }
  }, []);

  // ⌘V / Ctrl+V anywhere on the page pastes a screenshot.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
      if (item) {
        e.preventDefault();
        load(item.getAsFile());
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [load]);

  const run = async (payload: object, kind: "scan" | "sample") => {
    setBusy(kind);
    setRes(null);
    try {
      const r = await fetch("/api/try", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      setRes(await r.json());
    } catch {
      setRes({ error: "Network error, please try again." } as Result);
    } finally {
      setBusy(null);
    }
  };

  const found = res?.events?.filter((e) => !e.rejected) ?? [];
  // The AI saw a show, but the image doesn't print where/when, so we refuse to guess instead of saying "no concert".
  const partial = found.length === 0 ? (res?.events ?? []).filter((e) => e.rejected && /city/i.test(e.reason ?? "")) : [];

  return (
    <div className="grid lg:grid-cols-2 gap-6 items-start">
      {/* Input */}
      <div className="panel p-5">
        <div className="flex gap-1 glass rounded-full p-1 w-fit mb-4">
          {(["image", "text"] as const).map((k) => (
            <button key={k} onClick={() => setTab(k)} className={`px-4 py-1.5 rounded-full text-sm font-semibold transition ${tab === k ? "text-white" : "muted hover:text-white"}`} style={tab === k ? { background: "linear-gradient(110deg,#7c3aed,#a855f7 40%,#ec4899)" } : undefined}>
              {k === "image" ? "📷 Poster / screenshot" : "✍️ Text"}
            </button>
          ))}
        </div>

        {tab === "image" ? (
          <>
            <div
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); load(e.dataTransfer.files?.[0] ?? null); }}
              className={`relative cursor-pointer rounded-2xl border-2 border-dashed transition grid place-items-center text-center overflow-hidden min-h-[260px] ${drag ? "border-[#c084fc] bg-[#a855f7]/10" : "border-white/15 hover:border-[#c084fc]/60 bg-white/[.02]"}`}
            >
              {img ? (
                <img src={img.preview} alt="Your poster" className="max-h-[340px] w-auto object-contain" />
              ) : (
                <div className="p-6">
                  <div className="text-4xl mb-3">🖼️</div>
                  <div className="font-semibold">Paste a screenshot (⌘V / Ctrl+V)</div>
                  <div className="text-sm muted mt-1">or drop an image here, or click to upload</div>
                  <div className="text-xs dim mt-3">Instagram post, concert poster, ticket page…</div>
                </div>
              )}
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => load(e.target.files?.[0] ?? null)} />
            </div>
            <div className="flex flex-wrap gap-2 mt-4">
              <button disabled={!img || !!busy} onClick={() => img && run({ image: { mimeType: img.mimeType, base64: img.base64 } }, "scan")} className="btn btn-primary disabled:opacity-50">
                {busy === "scan" ? "Scanning…" : "Scan this image →"}
              </button>
              <button disabled={!!busy} onClick={() => { setImg(null); run({ sample: true }, "sample"); }} className="btn disabled:opacity-50">
                {busy === "sample" ? "Scanning a real poster…" : "✨ Scan a real poster from today"}
              </button>
              {img && <button onClick={() => { setImg(null); setRes(null); }} className="btn">Clear</button>}
            </div>
          </>
        ) : (
          <>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} className="w-full !rounded-2xl text-sm leading-relaxed" maxLength={2000} />
            <div className="flex flex-wrap gap-2 mt-3">
              <button disabled={!!busy} onClick={() => run({ text }, "scan")} className="btn btn-primary disabled:opacity-50">{busy ? "Scanning…" : "Scan this text →"}</button>
              <button onClick={() => setText(SAMPLE_TEXT)} className="btn">Reset example</button>
            </div>
          </>
        )}
        <p className="text-xs dim mt-4">Takes about 5–15 seconds · nothing is saved or emailed · Gemini Flash</p>
      </div>

      {/* Verdict */}
      <div className="panel p-5 min-h-[360px]">
        {!res && !busy && (
          <div className="h-full grid place-items-center text-center py-16">
            <div>
              <div className="text-4xl mb-3">🎟️</div>
              <div className="font-semibold">Your result appears here</div>
              <div className="text-sm muted mt-1">Is it a real concert? Who, where, when, and is early-bird open?</div>
            </div>
          </div>
        )}
        {busy && (
          <div className="py-16 text-center">
            <div className="text-4xl mb-3 animate-pulse">🔎</div>
            <div className="font-semibold">Gemini is reading it…</div>
            <div className="text-sm muted mt-1">then every fact is checked against the text it can see</div>
          </div>
        )}
        {res?.error && <div className="rounded-2xl p-5 bg-[var(--bad-soft)] text-[#fecdd3]">{res.error}</div>}

        {res && !res.error && (
          <div className="space-y-4 reveal">
            {res.engine === "none" ? (
              <div className="rounded-2xl p-5 bg-[var(--warn-soft)] border border-[#fbbf24]/40">
                <div className="display text-2xl font-bold">AI is busy right now</div>
                <div className="text-sm mt-1 text-[#fde68a]">Please try again in a minute. We never guess a result without the AI.</div>
              </div>
            ) : found.length > 0 ? (
              <div className="rounded-2xl p-4 bg-[var(--ok-soft)] border border-[#34d399]/40 flex items-center gap-3">
                <div className="text-3xl">✅</div>
                <div>
                  <div className="display text-2xl font-bold">Concert found</div>
                  <div className="text-sm text-[#a7f3d0]">{found.length > 1 ? `${found.length} shows` : "Real show details"} read from {res.mode === "image" ? "the poster" : "the text"}</div>
                </div>
              </div>
            ) : partial.length > 0 ? (
              <div className="rounded-2xl p-4 bg-[var(--warn-soft)] border border-[#fbbf24]/40 flex items-center gap-3">
                <div className="text-3xl">🎤</div>
                <div>
                  <div className="display text-2xl font-bold">Concert poster found</div>
                  <div className="text-sm text-[#fde68a]">{partial[0].candidate.artists.map((a) => a.name).join(" + ") || partial[0].candidate.title}: the city/date isn&apos;t printed on it, so we don&apos;t guess. Add the post&apos;s caption in the Text tab.</div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl p-4 bg-[var(--bad-soft)] border border-[#fb7185]/40 flex items-center gap-3">
                <div className="text-3xl">❌</div>
                <div>
                  <div className="display text-2xl font-bold">No concert found</div>
                  <div className="text-sm text-[#fecdd3]">This doesn&apos;t announce an upcoming show in India.</div>
                </div>
              </div>
            )}

            {found.map((e, i) => {
              const c = e.candidate;
              const t = ticketSummary(c.tiers);
              return (
                <div key={i} className="rounded-2xl border border-white/10 bg-white/[.03] p-4">
                  <div className="display text-2xl font-bold leading-tight">{c.artists.map((a) => a.name).join(" + ") || c.title}</div>
                  <div className="mt-1.5">
                    {e.followed.length ? <span className="chip chip-accent">★ On Karan&apos;s radar (followed artist)</span> : <span className="chip">Not one of the 60 followed artists</span>}
                  </div>
                  <div className="grid grid-cols-2 gap-3 mt-4 text-sm">
                    <Row l="City" v={c.city} m={res.mode} />
                    <Row l="Venue" v={c.venue} m={res.mode} />
                    <Row l="Date" v={fmtDate(c.date)} m={res.mode} />
                    <Row l="Time" v={c.show_time ? `${c.show_time}${c.doors_time ? ` (doors ${c.doors_time})` : ""}` : null} m={res.mode} />
                  </div>
                  <div className={`ticket mt-4 ${t.hot ? "ticket-hot" : ""}`}><span className="tk-dot" /><span>{t.text}</span></div>
                </div>
              );
            })}

            {res.sample && <p className="text-sm muted">Real poster from today&apos;s radar, scanned with its ticket-page listing as the caption: <Link className="underline" href={`/event/${res.sample.id}`}>{res.sample.title}</Link></p>}
            {res.engine === "rules" && <p className="text-xs text-[var(--warn)]">AI was busy, so this text was read by our backup rules.</p>}
            {res.transcript && res.mode === "image" && res.engine === "gemini" && (
              <details className="text-xs muted">
                <summary className="cursor-pointer">What the AI read on the image</summary>
                <pre className="whitespace-pre-wrap mt-2 p-3 rounded-xl bg-white/[.04]">{res.transcript}</pre>
              </details>
            )}
            {res.engine !== "none" && <p className="text-[11px] dim">{res.model} · {(res.ms / 1000).toFixed(1)} s · facts not printed on it are left blank, never guessed</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ l, v, m }: { l: string; v: string | null; m: "image" | "text" }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-[.12em] dim">{l}</div>
      <div className={`font-medium ${v ? "" : "dim"}`}>{v ?? (m === "image" ? "Not on the poster" : "Not in the text")}</div>
    </div>
  );
}
