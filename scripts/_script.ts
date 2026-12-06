// Shared setup for the command-line scripts (they run outside Next.js, so they
// can't use lib/db.ts, which is server-only).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function loadEnv(): void {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // CI / Vercel: variables come from the environment instead.
  }
}

export function scriptDb(): SupabaseClient {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) fail("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (see .env.example).");
  return createClient(url, key, { auth: { persistSession: false } });
}

export function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

export const flag = (name: string) => process.argv.includes(`--${name}`);

export function fail(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

// Clear message if migration 0007 hasn't been run yet.
export async function requireSignalColumns(db: SupabaseClient): Promise<void> {
  const { error } = await db.from("leads").select("signal_score, signal_reasons, signal_updated_at").limit(0);
  if (error) fail("The signal columns are missing. Run supabase/migrations/0007_signals.sql in the Supabase SQL editor first.");
}
