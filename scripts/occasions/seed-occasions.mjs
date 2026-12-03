/*
 * Uploads the default occasion decorations (supabase/seed/occasions/<key>/*) to the public
 * "occasions" storage bucket, replacing files of the same name. Run once per environment after
 * the occasions migration (the asset rows already point at these paths):
 *   NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SECRET_KEY=… node scripts/occasions/seed-occasions.mjs
 * The key comes from your environment only; nothing is stored.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY.");
  process.exit(1);
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../supabase/seed/occasions");
const TYPES = {
  svg: "image/svg+xml",
  json: "application/json",
  webp: "image/webp",
  png: "image/png",
};
const storage = createClient(url, key, { auth: { persistSession: false } }).storage.from(
  "occasions",
);

let count = 0;
for (const occasion of readdirSync(ROOT)) {
  for (const file of readdirSync(join(ROOT, occasion))) {
    const type = TYPES[file.split(".").pop()];
    if (!type) continue;
    const { error } = await storage.upload(
      `${occasion}/${file}`,
      readFileSync(join(ROOT, occasion, file)),
      {
        contentType: type,
        upsert: true,
        cacheControl: "86400",
      },
    );
    if (error) {
      console.error(`${occasion}/${file}: ${error.message}`);
      process.exitCode = 1;
    } else count++;
  }
}
console.log(`uploaded ${count} files`);
