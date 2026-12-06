import Link from "next/link";

// Where bad-fit leads are sent (icp.yaml -> screens.bad.button_url). Fictional.
export default function Docs() {
  return (
    <main className="flex-1 bg-ink text-cream">
      <div className="mx-auto max-w-2xl px-5 py-20 sm:px-8">
        <Link href="/" className="font-mono text-[11px] uppercase tracking-[0.24em] text-cream/70 hover:text-cream">
          ← Tallyline
        </Link>
        <h1 className="mt-8 font-display text-5xl uppercase leading-[0.95] sm:text-6xl">Start free with Tallyline</h1>
        <p className="mt-6 text-cream/80">
          Connect your warehouse, define your first metric, and build a dashboard in under 15 minutes. No sales call needed.
        </p>
        <ol className="mt-10 space-y-4 font-mono text-xs uppercase tracking-[0.18em] text-cream/80">
          <li><span className="text-taupe">01</span> Create a free workspace</li>
          <li><span className="text-taupe">02</span> Connect a data source (Postgres, BigQuery, Snowflake)</li>
          <li><span className="text-taupe">03</span> Define revenue, churn, and activation once</li>
        </ol>
        <p className="mt-16 font-mono text-[10px] uppercase tracking-[0.22em] text-cream/45">
          Tallyline is a fictional company used to demo Doorman.
        </p>
      </div>
    </main>
  );
}
