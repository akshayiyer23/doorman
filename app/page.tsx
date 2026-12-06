import Link from "next/link";
import { DemoForm } from "./demo-form";

// Tallyline is a fictional B2B data company used to demo Doorman.
const nav = ["Customers", "Pricing", "Log in"];

const navLink = "font-mono text-[11px] uppercase tracking-[0.28em] text-cream/70 transition-colors hover:text-cream";

export default function Home() {
  return (
    <main className="flex-1 bg-ink text-cream">
      <header className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-6 sm:px-8">
        <Link href="/" className="font-display text-2xl tracking-[0.08em] text-cream">
          TALLYLINE
        </Link>
        <nav className="flex items-center gap-6 sm:gap-10">
          <ul className="hidden items-center gap-3 md:flex">
            {nav.map((item, i) => (
              <li key={item} className="flex items-center gap-3">
                {i > 0 && <span aria-hidden className="text-taupe">·</span>}
                <a href="#" className={navLink}>{item}</a>
              </li>
            ))}
          </ul>
          <a
            href="#demo"
            className="bg-oxblood px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.22em] text-cream transition-colors hover:bg-oxblood-hover"
          >
            Book a demo
          </a>
        </nav>
      </header>

      <section className="mx-auto flex min-h-[58vh] max-w-7xl flex-col sm:min-h-[72vh] items-center justify-center px-5 pb-20 pt-10 text-center sm:px-8">
        <h1 className="font-display uppercase leading-[0.88] tracking-[0.005em] text-[clamp(3.4rem,17.5vw,11rem)] sm:text-[clamp(3.4rem,11.5vw,11rem)]">
          <span className="block text-taupe">One number.</span>
          <span className="block text-cream">Every dashboard. Every team.</span>
        </h1>
        <p className="mx-auto mt-10 max-w-md text-[15px] leading-relaxed text-cream/80">
          Tallyline gives growing B2B teams one source of truth for revenue, pipeline and product metrics. Book a demo and
          see your numbers agree.
        </p>
      </section>

      <section id="demo" className="mx-auto w-full max-w-2xl scroll-mt-6 px-5 pb-24 sm:px-8">
        <div className="border border-cream/15 bg-ink-raised/60 p-6 sm:p-10">
          <div className="demo-intro">
            <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-cream/50">Book a demo</p>
            <h2 className="mt-3 font-display text-4xl uppercase tracking-[0.01em] sm:text-5xl">See your numbers agree</h2>
            <p className="mb-8 mt-3 text-sm text-cream/70">Tell us a bit about you. It takes 30 seconds.</p>
          </div>
          <DemoForm />
        </div>
      </section>

      <footer className="mx-auto w-full max-w-7xl px-5 pb-10 font-mono text-[10px] uppercase tracking-[0.22em] text-cream/45 sm:px-8">
        Tallyline is a fictional company. This page demos Doorman, an open-source lead router.
      </footer>
    </main>
  );
}
