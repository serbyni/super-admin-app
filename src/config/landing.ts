/*
 * Home page content map: which features, steps, questions and plan lines are shown, with their
 * icons. The texts live in messages/<locale>.json under "landing" (same keys).
 */

export const LANDING_SECTIONS = ["features", "how", "pricing", "faq"] as const;

/** Photos: Unsplash License, sources in public/landing/photos/CREDITS.md. */
export const PHOTOS = {
  reprint: { src: "/landing/photos/paper-menu.webp", width: 960, height: 618 },
  language: { src: "/landing/photos/reading-menu.webp", width: 960, height: 1440 },
  rush: { src: "/landing/photos/rush-hour.webp", width: 960, height: 640 },
  latte: { src: "/landing/photos/latte.webp", width: 900, height: 1350 },
  interior: { src: "/landing/photos/cafe-interior.webp", width: 1600, height: 2400 },
} as const;

export const PROBLEMS = [
  { key: "reprint", icon: "print" },
  { key: "language", icon: "translate" },
  { key: "rush", icon: "timer" },
] as const;

/**
 * Solution cards: front = icon + text; back (hover / focus / tap) = a capture of the feature.
 * `ready`: the capture is in public/landing/features (taken from the demo café); until then the
 * back shows a branded panel.
 */
export const FEATURES = [
  { key: "menu", icon: "restaurant_menu", shot: "/landing/features/menu.webp", ready: true },
  { key: "book", icon: "auto_stories", shot: "/landing/features/book.webp", ready: true },
  { key: "qr", icon: "qr_code_2", shot: "/landing/features/qr.webp", ready: true },
  {
    key: "orders",
    icon: "notifications_active",
    shot: "/landing/features/orders.webp",
    ready: true,
  },
  { key: "website", icon: "language", shot: "/landing/features/website.webp", ready: true },
  { key: "staff", icon: "groups", shot: "/landing/features/staff.webp", ready: true },
  { key: "stats", icon: "monitoring", shot: "/landing/features/stats.webp", ready: true },
  { key: "hours", icon: "schedule", shot: "/landing/features/hours.webp", ready: true },
] as const;

/** Size of the feature captures (4:3, cropped to the card). */
export const FEATURE_SHOT = { width: 800, height: 600 } as const;

/**
 * Feature close-ups (screenshot + 3 points), alternating sides. `ready`: the screenshot file is in
 * public/landing (captured from the demo café); until then an icon illustration is shown.
 */
export const SPOTLIGHTS = [
  {
    key: "menu",
    image: "/landing/menu-phone.webp",
    width: 780,
    height: 1688,
    phone: true,
    ready: true,
    icon: "restaurant_menu",
    extras: ["translate", "auto_stories", "sell"],
  },
  {
    key: "orders",
    image: "/landing/orders-board.webp",
    width: 1600,
    height: 1000,
    phone: false,
    ready: true,
    icon: "notifications_active",
    extras: ["table_restaurant", "payments", "receipt_long"],
  },
  {
    key: "team",
    image: "/landing/staff-page.webp",
    width: 1600,
    height: 1000,
    phone: false,
    ready: true,
    icon: "groups",
    extras: ["badge", "schedule", "monitoring"],
  },
] as const;

export const STEPS = [
  { key: "create", icon: "storefront" },
  { key: "menu", icon: "menu_book" },
  { key: "qr", icon: "qr_code_scanner" },
] as const;

export const PLAN_INCLUDES = ["menu", "qr", "orders", "website", "staff", "stats"] as const;

export const FAQ = [
  "hardware",
  "languages",
  "payment",
  "orders",
  "staff",
  "addons",
  "data",
  "cost",
] as const;

/** Hero: pre-rendered picture of the 3D scene, one per language (public/landing). */
export const HERO_POSTER = {
  src: (locale: string) =>
    `/landing/hero-3d-${["fr", "ar", "en"].includes(locale) ? locale : "en"}.webp`,
  width: 1104,
  height: 1104,
} as const;
