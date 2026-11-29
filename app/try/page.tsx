import { PageHeader } from "@/components/ui";
import { TryAI } from "@/components/TryAI";

export const metadata = { title: "Try the AI · Live Show Radar" };

export default function TryPage() {
  return (
    <div>
      <PageHeader eyebrow="Live demo · no login" title={<>Try the <span className="grad-text">AI</span></>}>
        Paste any concert announcement (an Instagram caption, a ticket page, a news line). Gemini Flash pulls out the show and ticket tiers,
        then our truth check keeps only facts it can prove with a quote from your text. Anything it can&apos;t prove is marked &quot;not in the text&quot;, never guessed.
        Nothing is saved or emailed.
      </PageHeader>
      <TryAI />
    </div>
  );
}
