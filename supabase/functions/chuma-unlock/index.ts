// chuma-unlock: makes a Cham-Chuma unlock code from Admin > Cham-Chuma on staff.html,
// the same code tools/chuma-unlock.py (bells-n-barz-android) makes on the computer.
// Admins only (is_admin(), so two-step sign-in counts). Each code is kept in
// public.chuma_unlocks (sql/147) so it can be found and sent again.
//
// Secret (Edge Functions > Secrets in the Supabase dashboard):
//   CHUMA_UNLOCK_KEY  the whole of ~/.config/bells-n-barz/chuma-unlock-private.pem
//                     (-----BEGIN PRIVATE KEY----- … -----END PRIVATE KEY-----). Never in the repo.
// SUPABASE_URL and SUPABASE_ANON_KEY are provided automatically.
// Deploy with JWT verification ON (the default).

import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const PLANS: Record<string, number> = { "1": 30, "3": 90, "6": 180 };
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

export function b32(data: Uint8Array): string {
  let out = "", buf = 0, bits = 0;
  for (const b of data) {
    buf = ((buf << 8) | b) & 0xffff; bits += 8;
    while (bits >= 5) { bits -= 5; out += ALPHABET[(buf >> bits) & 31]; }
  }
  if (bits) out += ALPHABET[(buf << (5 - bits)) & 31];
  return out;
}

export function cleanDevice(s: string): string {
  return String(s || "").toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1").split("").filter((c) => ALPHABET.includes(c)).join("");
}

/** Today in Kenya, as YYYY-MM-DD (the computer tool uses the local date). */
const kenyaToday = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
const dayNumber = (iso: string) => Math.round(Date.parse(iso + "T00:00:00Z") / 86400_000);
const isoOf = (day: number) => new Date(day * 86400_000).toISOString().slice(0, 10);

let keyPromise: Promise<CryptoKey> | null = null;
function signingKey(pem: string): Promise<CryptoKey> {
  if (!keyPromise) {
    const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
    keyPromise = crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  }
  return keyPromise;
}

/** The code for one device until `end` (a day number since 1970): day (2 bytes) + raw r||s signature, base32. */
export async function makeCode(pem: string, device: string, end: number): Promise<string> {
  const key = await signingKey(pem);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(`CC1|${device}|${end}`)));
  const data = new Uint8Array(2 + sig.length);
  data[0] = (end >> 8) & 0xff; data[1] = end & 0xff; data.set(sig, 2);
  const code = b32(data);
  return code.match(/.{1,6}/g)!.join(" ");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);
  const pem = Deno.env.get("CHUMA_UNLOCK_KEY");
  if (!pem) return reply({ error: "The CHUMA_UNLOCK_KEY secret isn't set in Supabase yet." }, 500);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    auth: { persistSession: false },
  });
  const { data: admin } = await db.rpc("is_admin");
  if (admin !== true) return reply({ error: "Only admins can make unlock codes." }, 403);

  let a: { device?: string; plan?: string; days?: number; from?: string; client?: string };
  try { a = await req.json(); } catch { return reply({ error: "Bad request" }, 400); }
  const device = cleanDevice(a.device || "");
  if (device.length !== 8) return reply({ error: "A device code is 8 letters and digits, like 7K3MQ9RT." }, 400);
  const days = a.days && a.days > 0 && a.days <= 3660 ? Math.floor(a.days) : PLANS[String(a.plan || "1")];
  if (!days) return reply({ error: "Pick a plan." }, 400);
  if (a.from && !/^\d{4}-\d{2}-\d{2}$/.test(a.from)) return reply({ error: "Their end date should look like 2027-01-01." }, 400);

  const today = dayNumber(kenyaToday());
  const start = a.from ? Math.max(today, dayNumber(a.from)) : today;
  const end = start + days;
  const code = await makeCode(pem, device, end);
  const row = { device, days, starts: isoOf(start), ends: isoOf(end), code, client: (a.client || "").trim().slice(0, 120) || null };
  const { error } = await db.from("chuma_unlocks").insert([row]);
  return reply({ ...row, saved: !error, note: error ? error.message : undefined });
});
