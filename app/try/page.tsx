import { PageHeader } from "@/components/ui";
import { TryAI } from "@/components/TryAI";

export const metadata = { title: "Scan a poster with AI · Live Show Radar" };

export default function TryPage() {
  return (
    <div>
      <PageHeader eyebrow="Live demo · no login" title={<>Scan a poster with <span className="grad-text">AI</span></>}>
        Paste a screenshot of any concert post or poster, or tap <b>Scan a real poster from today</b>. Gemini Flash reads it and tells you
        if it&apos;s a real show: who, where, when, and whether early-bird is open. Anything not printed on it stays blank, never guessed.
      </PageHeader>
      <TryAI />
    </div>
  );
}
