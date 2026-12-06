import Script from "next/script";
import { SAMPLE_LEADS } from "@/lib/samples";
import { SampleLeads } from "./sample-leads";

const input =
  "w-full rounded-none border border-cream/30 bg-ink px-3 py-2.5 text-[15px] text-cream placeholder:text-taupe transition-colors focus:border-cream focus:outline-none";
const label = "mb-1.5 short:mb-1 block font-mono text-[11px] uppercase tracking-[0.22em] text-cream/70";

// A plain HTML form on purpose: Doorman's embed.js wires it up exactly the way
// it would wire up a form on any other website. method="post" keeps typed
// values out of the URL if someone submits before the script loads.
export function DemoForm() {
  return (
    <>
      <form id="tallyline-demo-form" data-doorman="tallyline-home" method="post" className="space-y-3.5 short:space-y-3" noValidate>
        <div className="grid gap-3.5 short:gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="name" className={label}>Full name</label>
            <input id="name" name="name" required autoComplete="name" className={input} />
          </div>
          <div>
            <label htmlFor="email" className={label}>Work email</label>
            <input id="email" name="email" type="email" required autoComplete="email" className={input} />
          </div>
          <div>
            <label htmlFor="company" className={label}>Company</label>
            <input id="company" name="company" required autoComplete="organization" className={input} />
          </div>
          <div>
            <label htmlFor="role" className={label}>Role</label>
            <input id="role" name="role" autoComplete="organization-title" placeholder="e.g. Head of Data" className={input} />
          </div>
        </div>
        <div>
          <label htmlFor="team_size" className={label}>Team size</label>
          <select id="team_size" name="team_size" defaultValue="" className={`${input} select-chevron appearance-none`}>
            <option value="" disabled>Choose one</option>
            <option>1-10</option>
            <option>11-50</option>
            <option>51-200</option>
            <option>201-1000</option>
            <option>1000+</option>
          </select>
        </div>
        <div>
          <label htmlFor="need" className={label}>What do you need help with?</label>
          <textarea id="need" name="need" rows={2} className={`${input} short:h-11`} />
        </div>
        {/* Honeypot: hidden from people, tempting to bots. */}
        <div aria-hidden="true" className="hidden">
          <label htmlFor="website">Website</label>
          <input id="website" name="website" data-doorman-honeypot tabIndex={-1} autoComplete="off" />
        </div>
        <button
          type="submit"
          className="w-full bg-oxblood px-4 py-3 font-mono text-xs uppercase tracking-[0.24em] text-cream transition-colors hover:bg-oxblood-hover disabled:opacity-60"
        >
          Book a demo
        </button>
      </form>
      <SampleLeads formId="tallyline-demo-form" samples={SAMPLE_LEADS.map(({ expect, form }) => ({ expect, form }))} />
      <Script src="/embed.js" />
    </>
  );
}
