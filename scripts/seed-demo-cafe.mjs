// Creates or refreshes the public demo café linked from the home page ("Voir la démo").
// Idempotent: run again to reset its menu and website. Nothing is hard-coded per environment.
//
//   node --env-file=.env.local scripts/seed-demo-cafe.mjs
//   (optional) DEMO_OWNER_EMAIL=demo@your-domain DEMO_PHOTOS=./demo-photos node --env-file=...
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY. The slug is NEXT_PUBLIC_DEMO_CAFE_SLUG
// (default "demo"). The demo owner account gets a random password that is never shown: the
// café is managed by this script, not through the dashboard.
//
// Photos (optional): DEMO_PHOTOS = a folder of your OWN or licensed images named after the item
// keys below (e.g. espresso.webp, croissant.jpg). They are uploaded to the café's media folder.
// Never use photos taken from other businesses or social media.
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { createInterface } from "node:readline/promises";
import { env, exit, stdin, stdout } from "node:process";
import { createClient } from "@supabase/supabase-js";

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const secret = env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY first.");
  exit(1);
}
const slug = env.NEXT_PUBLIC_DEMO_CAFE_SLUG || "demo";
if (!/^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/.test(slug)) {
  console.error("Invalid demo slug.");
  exit(1);
}
let ownerEmail = env.DEMO_OWNER_EMAIL;
if (!ownerEmail) {
  const rl = createInterface({ input: stdin, output: stdout });
  ownerEmail = await rl.question("E-mail of the demo owner account (never e-mailed): ");
  rl.close();
}
ownerEmail = ownerEmail.trim().toLowerCase();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ownerEmail)) {
  console.error("Invalid e-mail.");
  exit(1);
}

const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const must = (label, { data, error }) => {
  if (error) {
    console.error(`${label}: ${error.message}`);
    exit(1);
  }
  return data;
};

/* ── Content (FR main, AR + EN translations) ───────────────────────────── */

const CATEGORIES = [
  {
    key: "coffee",
    name: "Cafés",
    icon: "coffee",
    i18n: { ar: { name: "القهوة" }, en: { name: "Coffee" } },
    items: [
      [
        "espresso",
        "Espresso",
        "Notre mélange maison, torréfié à Tunis.",
        2.5,
        {
          ar: ["إسبريسو", "خلطتنا الخاصة، محمّصة في تونس."],
          en: ["Espresso", "Our house blend, roasted in Tunis."],
        },
        ["popular"],
        true,
      ],
      [
        "direct",
        "Café direct",
        "Espresso allongé de lait chaud, à la tunisienne.",
        3,
        {
          ar: ["قهوة ديريكت", "إسبريسو مع حليب ساخن على الطريقة التونسية."],
          en: ["Café direct", "Espresso with hot milk, Tunisian style."],
        },
        [],
        false,
      ],
      [
        "cappuccino",
        "Cappuccino",
        "Espresso, lait mousseux et une pointe de cacao.",
        4.5,
        {
          ar: ["كابتشينو", "إسبريسو وحليب رغوي ورشة كاكاو."],
          en: ["Cappuccino", "Espresso, frothy milk and a hint of cocoa."],
        },
        ["popular"],
        true,
      ],
      [
        "turkish",
        "Café turc",
        "Préparé à la zezwa, servi avec un verre d'eau.",
        3.5,
        {
          ar: ["قهوة تركية", "تُحضَّر في الززوة وتُقدَّم مع كأس ماء."],
          en: ["Turkish coffee", "Brewed in a zezwa, served with a glass of water."],
        },
        [],
        false,
      ],
    ],
  },
  {
    key: "tea",
    name: "Thés",
    icon: "emoji_food_beverage",
    i18n: { ar: { name: "الشاي" }, en: { name: "Tea" } },
    items: [
      [
        "mint-tea",
        "Thé à la menthe",
        "Thé vert et menthe fraîche.",
        2.5,
        {
          ar: ["شاي بالنعناع", "شاي أخضر ونعناع طازج."],
          en: ["Mint tea", "Green tea and fresh mint."],
        },
        ["popular"],
        false,
      ],
      [
        "pine-tea",
        "Thé aux pignons",
        "Le classique tunisien, servi avec des pignons.",
        5,
        {
          ar: ["شاي بالبوفريوة", "الكلاسيكية التونسية مع البوفريوة."],
          en: ["Pine nut tea", "The Tunisian classic, served with pine nuts."],
        },
        ["new"],
        true,
      ],
    ],
  },
  {
    key: "drinks",
    name: "Boissons fraîches",
    icon: "local_drink",
    i18n: { ar: { name: "مشروبات باردة" }, en: { name: "Cold drinks" } },
    items: [
      [
        "citronnade",
        "Citronnade",
        "Citron pressé, eau de fleur d'oranger.",
        4,
        {
          ar: ["عصير ليمون", "ليمون معصور وماء الزهر."],
          en: ["Lemonade", "Fresh lemon and orange blossom water."],
        },
        ["vegetarian"],
        false,
      ],
      [
        "strawberry",
        "Jus de fraise",
        "Fraises fraîches, mixées minute.",
        6,
        {
          ar: ["عصير فراولة", "فراولة طازجة تُخفق عند الطلب."],
          en: ["Strawberry juice", "Fresh strawberries, blended to order."],
        },
        [],
        false,
      ],
      [
        "orange",
        "Jus d'orange",
        "Oranges maltaises pressées.",
        5,
        {
          ar: ["عصير برتقال", "برتقال مالطي معصور."],
          en: ["Orange juice", "Freshly squeezed Maltese oranges."],
        },
        [],
        false,
      ],
    ],
  },
  {
    key: "pastries",
    name: "Douceurs",
    icon: "bakery_dining",
    i18n: { ar: { name: "الحلويات" }, en: { name: "Pastries" } },
    items: [
      [
        "croissant",
        "Croissant pur beurre",
        "Cuit chaque matin.",
        2,
        {
          ar: ["كرواسون بالزبدة", "يُخبز كل صباح."],
          en: ["Butter croissant", "Baked every morning."],
        },
        [],
        false,
      ],
      [
        "makroudh",
        "Makroudh",
        "Semoule, dattes et miel.",
        1.5,
        { ar: ["مقروض", "سميد وتمر وعسل."], en: ["Makroudh", "Semolina, dates and honey."] },
        ["vegetarian"],
        true,
      ],
      [
        "baklawa",
        "Baklawa",
        "Feuilles fines, amandes et sirop.",
        3,
        {
          ar: ["بقلاوة", "رقائق رقيقة ولوز وقطر."],
          en: ["Baklava", "Thin layers, almonds and syrup."],
        },
        ["popular"],
        false,
      ],
    ],
  },
];

const HOURS = Array.from({ length: 7 }, (_, d) => ({
  closed: false,
  open: d >= 5 ? "08:00" : "07:00",
  close: d >= 5 ? "23:30" : "22:00",
}));

const WEBSITE = (featured) => ({
  version: 1,
  hero: {
    badge: "Café de démo",
    title: "Bienvenue au Café Serbi",
    subtitle: "Découvrez le menu, en français, arabe ou anglais — scannez, choisissez, savourez.",
    image: null,
    highlights: [
      { icon: "qr_code_scanner", label: "Menu par QR code" },
      { icon: "local_cafe", label: "Torréfié à Tunis" },
      { icon: "wifi", label: "Wi-Fi gratuit" },
      { icon: "deck", label: "Terrasse" },
    ],
  },
  sections: [
    {
      type: "specialties",
      enabled: featured > 0,
      title: "Nos spécialités",
      text: "Les incontournables de la maison.",
    },
    {
      type: "story",
      enabled: true,
      title: "Notre histoire",
      text: "Le Café Serbi est un café de démonstration : il montre ce que vos clients verront avec Serbi — un menu clair, traduit, toujours à jour.",
      image: null,
      points: [
        { title: "Fait maison", text: "Pâtisseries cuites chaque matin." },
        { title: "Local", text: "Café torréfié à Tunis." },
      ],
      quote: "",
      quoteAuthor: "",
    },
  ],
  i18n: {
    ar: {
      "hero.badge": "مقهى العرض",
      "hero.title": "مرحبًا بكم في مقهى Serbi",
      "hero.subtitle": "اكتشف القائمة بالعربية أو الفرنسية أو الإنجليزية — امسح، اختر، استمتع.",
      "sections.specialties.title": "أطباقنا المميزة",
      "sections.story.title": "قصتنا",
    },
    en: {
      "hero.badge": "Demo café",
      "hero.title": "Welcome to Café Serbi",
      "hero.subtitle": "Browse the menu in French, Arabic or English — scan, choose, enjoy.",
      "sections.specialties.title": "Our specialities",
      "sections.story.title": "Our story",
    },
  },
});

/* ── Owner account (never signs in: random password, no owner application) ─ */

async function ownerId() {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const found = data.users.find((u) => u.email?.toLowerCase() === ownerEmail);
    if (found) return found.id;
    if (data.users.length < 200) break;
  }
  const { data } = must(
    "create owner",
    await db.auth.admin.createUser({
      email: ownerEmail,
      password: randomBytes(24).toString("base64url") + "Aa1!",
      email_confirm: true,
      user_metadata: { full_name: "Serbi Demo", signup_source: "demo" },
    }),
  );
  return data.user.id;
}

/* ── Run ─────────────────────────────────────────────────────────────────── */

const uid = await ownerId();
const cafeFields = {
  name: "Café Serbi (démo)",
  status: "active",
  country_code: "TN",
  city: "Tunis",
  address: "Avenue Habib Bourguiba",
  currency: "TND",
  timezone: "Africa/Tunis",
  default_locale: "fr",
  locales: ["fr", "ar", "en"],
  theme: { seed: "#7a4a2a" },
  accepting_orders: false,
  menu_mode: "menu_only",
  menu_display: "book",
  opening_hours: HOURS,
  latitude: 36.8008,
  longitude: 10.1866,
};
const existing = must(
  "find café",
  await db.from("cafes").select("id").eq("slug", slug).maybeSingle(),
);
let cafeId = existing?.id;
if (cafeId) {
  must("update café", await db.from("cafes").update(cafeFields).eq("id", cafeId));
} else {
  const created = must(
    "create café",
    await db
      .from("cafes")
      .insert({
        ...cafeFields,
        slug,
        terms_version: "demo",
        dpa_version: "demo",
        agreed_at: new Date().toISOString(),
        created_by: uid,
      })
      .select("id")
      .single(),
  );
  cafeId = created.id;
  must(
    "owner membership",
    await db.from("cafe_members").insert({ cafe_id: cafeId, user_id: uid, role: "owner" }),
  );
}

// Optional photos of your own: <item key>.<webp|jpg|png> → café media folder.
const photos = new Map();
if (env.DEMO_PHOTOS && existsSync(env.DEMO_PHOTOS)) {
  const types = {
    ".webp": "image/webp",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
  };
  for (const f of readdirSync(env.DEMO_PHOTOS)) {
    const type = types[extname(f).toLowerCase()];
    if (!type) continue;
    const body = readFileSync(join(env.DEMO_PHOTOS, f));
    const path = `${cafeId}/media/${createHash("sha256").update(body).digest("hex")}${extname(f).toLowerCase() === ".jpeg" ? ".jpg" : extname(f).toLowerCase()}`;
    must(
      "upload photo",
      await db.storage.from("cafe-media").upload(path, body, { contentType: type, upsert: true }),
    );
    photos.set(f.slice(0, -extname(f).length), path);
  }
}

// Menu: replaced on every run.
must("clear items", await db.from("menu_items").delete().eq("cafe_id", cafeId));
must("clear categories", await db.from("menu_categories").delete().eq("cafe_id", cafeId));
const tags = must("tags", await db.from("menu_tags").select("id,key").eq("cafe_id", cafeId));
const tagId = new Map(tags.map((t) => [t.key, t.id]));
let featured = 0;
for (const [ci, c] of CATEGORIES.entries()) {
  const cat = must(
    "category",
    await db
      .from("menu_categories")
      .insert({
        cafe_id: cafeId,
        name: c.name,
        icon: c.icon,
        i18n: c.i18n,
        sort_order: ci,
        is_visible: true,
      })
      .select("id")
      .single(),
  );
  const rows = c.items.map(([key, name, description, price, tr, itemTags, isFeatured], i) => {
    if (isFeatured) featured++;
    const photo = photos.get(key);
    return {
      cafe_id: cafeId,
      category_id: cat.id,
      name,
      description,
      price,
      sort_order: i,
      is_available: true,
      is_visible: true,
      is_featured: isFeatured,
      image: photo ? { path: photo, alt: name } : null,
      i18n: Object.fromEntries(
        Object.entries(tr).map(([l, [n, d]]) => [l, { name: n, description: d }]),
      ),
      tag_ids: itemTags.map((k) => tagId.get(k)).filter(Boolean),
    };
  });
  must("items", await db.from("menu_items").insert(rows));
}

// Website: same document as draft and published.
const doc = WEBSITE(featured);
const now = new Date().toISOString();
must(
  "website",
  await db
    .from("cafe_websites")
    .upsert(
      {
        cafe_id: cafeId,
        draft: doc,
        published: doc,
        draft_updated_at: now,
        published_at: now,
        updated_by: uid,
      },
      { onConflict: "cafe_id" },
    ),
);

console.log(
  `Demo café ready: ${slug} (${CATEGORIES.reduce((n, c) => n + c.items.length, 0)} items, ${photos.size} photos).`,
);
console.log(`Set NEXT_PUBLIC_DEMO_CAFE_SLUG=${slug} where the home page is deployed.`);
