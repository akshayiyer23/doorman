"use client";

type Sample = { expect: "great" | "okay" | "bad"; form: Record<string, string> };

const LABELS: Record<Sample["expect"], string> = { great: "Great fit", okay: "Okay fit", bad: "Bad fit" };

// Fills the real form with a fake sample lead and submits it, so visitors can
// see all three paths without typing. Samples never call Apollo (see lib/samples.ts).
export function SampleLeads({ formId, samples }: { formId: string; samples: Sample[] }) {
  function trySample(sample: Sample) {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    if (!form) return;
    // After an earlier result, embed.js has hidden the form behind a result panel.
    const panel = form.nextElementSibling;
    if (panel instanceof HTMLElement && panel.classList.contains("doorman-panel")) panel.hidden = true;
    form.hidden = false;
    for (const [name, value] of Object.entries(sample.form)) {
      const field = form.elements.namedItem(name);
      if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) field.value = value;
    }
    form.requestSubmit();
  }

  return (
    <div className="mt-4 border-t border-cream/10 pt-3">
      <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-cream/50">Try a sample lead · no typing, no real data</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {samples.map((sample) => (
          <button
            key={sample.expect}
            type="button"
            onClick={() => trySample(sample)}
            className="border border-cream/25 px-2 py-2.5 font-mono text-[10px] uppercase tracking-[0.18em] text-cream/80 transition-colors hover:border-cream hover:text-cream sm:text-[11px]"
          >
            {LABELS[sample.expect]}
          </button>
        ))}
      </div>
    </div>
  );
}
