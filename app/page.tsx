import Link from "next/link";
import { DemoForm } from "./demo-form";

// Tallyline is a fictional B2B data company used to demo Doorman.
const REPO_URL = "https://github.com/akshayiyer23/doorman";

const navLink = "font-mono text-[11px] uppercase tracking-[0.28em] text-cream/70 transition-colors hover:text-cream";

const steps = [
  {
    title: "Enrich",
    body: "You submit the form. Doorman looks up you and your company in Apollo, and caches the answer for 90 days.",
  },
  {
    title: "Score",
    body: "It scores the lead against rules in one YAML file. Claude Haiku writes a one-line reason for sales.",
  },
  {
    title: "Route",
    body: "About 1.2 seconds later, the form becomes the next step: a calendar for a great fit, a thank-you for an okay fit, or a free-trial link for a bad fit.",
  },
];

export default function Home() {
  return (
    <main className="flex-1 bg-ink text-cream">
      <p className="border-b border-cream/10 bg-ink-raised px-4 py-1.5 text-center font-mono text-[10px] uppercase leading-snug tracking-[0.1em] text-cream/65 sm:tracking-[0.18em]">
        This is a live demo of Doorman, an open-source lead router. Try a sample lead below.
      </p>

      <header className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3 sm:px-8 short:py-2">
        <Link href="/" className="font-display text-2xl tracking-[0.08em] text-cream">
          TALLYLINE
        </Link>
        <nav className="flex items-center gap-6 sm:gap-10">
          <ul className="hidden items-center gap-3 md:flex">
            <li>
              <a href="#how-it-works" className={navLink}>How it works</a>
            </li>
            <li className="flex items-center gap-3">
              <span aria-hidden className="text-taupe">·</span>
              <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className={navLink}>GitHub</a>
            </li>
          </ul>
          <a
            href="#demo"
            className="bg-oxblood px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.22em] text-cream transition-colors hover:bg-oxblood-hover"
          >
            Book a demo
          </a>
        </nav>
      </header>

      <section className="mx-auto grid max-w-7xl gap-10 px-5 pb-16 pt-6 sm:px-8 lg:grid-cols-[1fr_minmax(0,34rem)] lg:items-center lg:gap-16 lg:pt-2">
        <div>
          <h1 className="font-display uppercase leading-[0.9] tracking-[0.005em] text-[clamp(2.75rem,12vw,3.6rem)] lg:text-[clamp(3rem,5vw,4.4rem)]">
            <span className="block text-taupe">One number.</span>
            <span className="block text-cream">Every dashboard. Every team.</span>
          </h1>
          <p className="mt-6 max-w-md text-[15px] leading-relaxed text-cream/80">
            Tallyline gives growing B2B teams one source of truth for revenue, pipeline and product metrics. Book a demo
            and see your numbers agree.
          </p>
        </div>

        <div id="demo" className="scroll-mt-4 border border-cream/15 bg-ink-raised/60 p-5 sm:p-6">
          <div className="demo-intro short:mb-3">
            <h2 className="font-display text-3xl uppercase tracking-[0.01em] short:text-2xl">See your numbers agree</h2>
            <p className="mb-4 mt-1 text-sm text-cream/70 short:hidden">Tell us a bit about you. It takes 30 seconds.</p>
          </div>
          <DemoForm />
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-4 border-t border-cream/10">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-cream/50">How it works</p>
          <h2 className="mt-2 font-display text-3xl uppercase tracking-[0.01em] sm:text-4xl">
            What happens when you press Book a demo
          </h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {steps.map((step, i) => (
              <li key={step.title} className="border-t border-cream/20 pt-5">
                <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-cream/50">Step {i + 1}</p>
                <h3 className="mt-2 font-display text-2xl uppercase">{step.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-cream/75">{step.body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-10 text-[15px] text-cream/75">
            Doorman is open source.{" "}
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-cream">
              Read the code on GitHub
            </a>
            .
          </p>
        </div>
      </section>

      <footer className="mx-auto w-full max-w-7xl px-5 pb-10 font-mono text-[10px] uppercase tracking-[0.22em] text-cream/45 sm:px-8">
        Tallyline is a fictional company. This page demos{" "}
        <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-cream">
          Doorman
        </a>
        , an open-source lead router.
      </footer>
    </main>
  );
}
