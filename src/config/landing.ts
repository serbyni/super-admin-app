/*
 * Home page content map: which features, steps, questions and plan lines are shown, with their
 * icons. The texts live in messages/<locale>.json under "landing" (same keys).
 */

export const LANDING_SECTIONS = ["features", "how", "pricing", "faq"] as const;

export const PROBLEMS = [
  { key: "reprint", icon: "print" },
  { key: "language", icon: "translate" },
  { key: "rush", icon: "timer" },
] as const;

export const FEATURES = [
  { key: "menu", icon: "restaurant_menu" },
  { key: "book", icon: "auto_stories" },
  { key: "qr", icon: "qr_code_2" },
  { key: "orders", icon: "notifications_active" },
  { key: "website", icon: "language" },
  { key: "staff", icon: "groups" },
  { key: "stats", icon: "monitoring" },
  { key: "hours", icon: "schedule" },
] as const;

/** Feature close-ups (screenshot + 3 points), alternating sides. */
export const SPOTLIGHTS = [
  { key: "menu", image: "/landing/menu-phone.webp", width: 780, height: 1688, phone: true },
  { key: "orders", image: "/landing/orders-board.webp", width: 1600, height: 1000, phone: false },
  { key: "team", image: "/landing/staff-page.webp", width: 1600, height: 1000, phone: false },
] as const;

export const STEPS = [
  { key: "create", icon: "storefront" },
  { key: "menu", icon: "menu_book" },
  { key: "qr", icon: "qr_code_scanner" },
] as const;

export const PLAN_INCLUDES = ["menu", "qr", "orders", "website", "staff", "stats"] as const;

export const FAQ = ["hardware", "languages", "payment", "orders", "staff", "data", "cost"] as const;

/** Hero visual: phone (menu) over the orders board. */
export const HERO_IMAGES = {
  phone: { src: "/landing/hero-phone.webp", width: 780, height: 1688 },
  board: { src: "/landing/hero-board.webp", width: 1600, height: 1000 },
} as const;
