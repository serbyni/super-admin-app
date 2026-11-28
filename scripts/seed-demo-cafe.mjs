// Step 1 of the demo café (home page "Voir la démo"): the owner account it belongs to.
// Step 2 is supabase/seed/demo-cafe.sql (café, menu, tables, website), run per environment in the
// Supabase SQL editor — it needs database rights the service key does not have.
//
//   DEMO_OWNER_EMAIL=demo-owner@example.test node --env-file=.env.local scripts/seed-demo-cafe.mjs
//
// The account gets a random password that is never shown (nobody signs in as the demo owner).
// Use the same e-mail as v_owner_email in the SQL file.
import { randomBytes } from "node:crypto";
import { env, exit } from "node:process";
import { createClient } from "@supabase/supabase-js";

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const secret = env.SUPABASE_SECRET_KEY;
const email = env.DEMO_OWNER_EMAIL?.trim().toLowerCase();
if (!url || !secret || !email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY and DEMO_OWNER_EMAIL first.");
  exit(1);
}

const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

for (let page = 1; page < 50; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
  if (error) throw error;
  if (data.users.some((u) => u.email?.toLowerCase() === email)) {
    console.log("Demo owner account already exists. Now run supabase/seed/demo-cafe.sql.");
    exit(0);
  }
  if (data.users.length < 200) break;
}
const { error } = await db.auth.admin.createUser({
  email,
  password: randomBytes(24).toString("base64url") + "Aa1!",
  email_confirm: true,
  // Not "owner": the sign-up trigger creates no owner application for it.
  user_metadata: { full_name: "Serbi Demo", signup_source: "demo" },
});
if (error) {
  console.error(`create owner: ${error.message}`);
  exit(1);
}
console.log("Demo owner account created. Now run supabase/seed/demo-cafe.sql.");
