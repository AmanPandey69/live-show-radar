"use client";
import { useState } from "react";

const SAMPLE = `SAMPLE ANNOUNCEMENT: The Local Train are coming to Bengaluru! 🎸
Catch them live at Phoenix Marketcity, Whitefield, Bengaluru on Saturday, 23 January 2027. Doors open 6 PM, show at 7:30 PM.
Early bird tickets are live now on District at ₹999 — limited quantity, valid till 10th Jan.
Phase 2 tickets from ₹1,499.
Mumbai and Pune dates to follow.`;

type Tier = { tier_type: string; name_raw: string; price_inr_min: number | null; sale_start_date: string | null; sale_end_date: string | null; sale_end_time: string | null; quantity_note: string | null; availability: string; evidence: string; field_confidence: string };
type Cand = { artists: { name: string; role: string }[]; title: string; venue: string | null; city: string; date: string | null; show_time: string | null; doors_time: string | null; tiers: Tier[]; other_india_cities: string[]; city_evidence: string; date_evidence: string | null; venue_evidence: string | null };
type Result = { engine: string; model: string; ms: number; aiError: string | null; events: { candidate: Cand; rejected: boolean; reason: string | null; dropped: string[] }[]; error?: string };

const NS = <span className="text-[var(--warn)]">not in the text</span>;

export function TryAI() {
  const [text, setText] = useState(SAMPLE);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);

  const run = async () => {
    setBusy(true);
    setRes(null);
    try {
      const r = await fetch("/api/try", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
      setRes(await r.json());
    } catch {
      setRes({ error: "Network error, please try again." } as Result);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-2 gap-6 items-start">
      <div className="panel p-5">
        <div className="text-[11px] font-semibold tracking-[.16em] uppercase text-[#f0abfc] mb-2">1 · Announcement text</div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={11} className="w-full !rounded-2xl text-sm leading-relaxed" maxLength={2000} />
        <div className="flex flex-wrap gap-3 items-center mt-3">
          <button onClick={run} disabled={busy} className="btn btn-primary disabled:opacity-60">{busy ? "Gemini is reading…" : "Run the AI →"}</button>
          <button onClick={() => setText(SAMPLE)} className="btn">Reset sample</button>
          <span className="text-xs dim">Try editing it: remove the deadline and watch it become &quot;not in the text&quot;.</span>
        </div>
      </div>

      <div className="panel p-5 min-h-[320px]">
        <div className="text-[11px] font-semibold tracking-[.16em] uppercase text-[#f0abfc] mb-2">2 · What the AI extracted (after the truth check)</div>
        {!res && !busy && <p className="text-sm muted">Press <b>Run the AI</b>. It usually takes 5–15 seconds.</p>}
        {busy && <div className="text-sm muted animate-pulse">Calling Gemini Flash and checking every quote…</div>}
        {res?.error && <p className="text-sm text-[var(--bad)]">{res.error}</p>}
        {res && !res.error && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 text-[11px]">
              <span className={`chip ${res.engine === "gemini" ? "chip-accent" : "chip-warn"}`}>{res.engine === "gemini" ? `AI: ${res.model}` : `AI unavailable (${res.aiError}) · rule-based fallback`}</span>
              <span className="chip">{(res.ms / 1000).toFixed(1)} s</span>
            </div>
            {res.events.length === 0 && <p className="text-sm muted">No India show announcement found in this text.</p>}
            {res.events.map(({ candidate: c, rejected, reason, dropped }, i) => (
              <div key={i} className={`rounded-2xl border p-4 ${rejected ? "border-[var(--bad)]/50" : "border-white/10 bg-white/[.03]"}`}>
                {rejected && <p className="text-sm text-[var(--bad)] mb-2">Rejected by the truth check: {reason}</p>}
                <div className="display text-2xl font-bold">{c.artists.map((a) => a.name).join(" + ") || c.title}</div>
                <div className="grid grid-cols-2 gap-3 mt-3 text-sm">
                  <Field l="City" v={c.city} q={c.city_evidence} />
                  <Field l="Venue" v={c.venue} q={c.venue_evidence} />
                  <Field l="Date" v={c.date} q={c.date_evidence} />
                  <Field l="Show / doors" v={c.show_time ? `${c.show_time}${c.doors_time ? ` (doors ${c.doors_time})` : ""}` : null} />
                </div>
                {c.tiers.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <div className="text-[11px] uppercase tracking-[.12em] dim">Ticket tiers</div>
                    {c.tiers.map((t, k) => (
                      <div key={k} className="rounded-xl border border-white/10 p-3 text-sm">
                        <div className="flex flex-wrap gap-2 items-center">
                          <b>{t.name_raw}</b>
                          <span className={`chip ${t.tier_type === "early_bird" ? "chip-accent" : ""}`}>{t.tier_type.replace("_", " ")}</span>
                          <span className={`chip ${t.availability === "open" ? "chip-ok" : t.availability === "unknown" ? "" : "chip-warn"}`}>{t.availability}</span>
                          <span className={`chip ${t.field_confidence === "confirmed" ? "chip-ok" : "chip-warn"}`}>{t.field_confidence}</span>
                        </div>
                        <div className="mt-1.5 muted">Price: {t.price_inr_min ? `₹${t.price_inr_min}` : NS} · Deadline: {t.sale_end_date ? `${t.sale_end_date}${t.sale_end_time ? ` ${t.sale_end_time}` : " (time not in the text)"}` : NS}{t.quantity_note ? ` · ${t.quantity_note}` : ""}</div>
                        <div className="text-xs italic dim mt-1">“{t.evidence}”</div>
                      </div>
                    ))}
                  </div>
                )}
                {c.other_india_cities.length > 0 && <p className="text-xs muted mt-3">Other India cities mentioned: {c.other_india_cities.join(", ")}</p>}
                {dropped.length > 0 && <p className="text-xs text-[var(--warn)] mt-3">Removed by the truth check (no supporting quote): {dropped.join(", ")}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ l, v, q }: { l: string; v: string | null; q?: string | null }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-[.12em] dim">{l}</div>
      <div className="font-medium">{v ?? NS}</div>
      {q && v && <div className="text-[11px] italic dim truncate" title={q}>“{q}”</div>}
    </div>
  );
}
