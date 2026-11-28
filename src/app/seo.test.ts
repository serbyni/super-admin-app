import { beforeEach, describe, expect, it, vi } from "vitest";

// No request in a unit test: connection() resolves at once.
vi.mock("next/server", () => ({ connection: async () => {} }));

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_0123456789abcdef");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://dev.serbi.example/");
});

describe("robots and sitemap", () => {
  it("lets crawlers see only public pages", async () => {
    const robots = await (await import("./robots")).default();
    const rule = Array.isArray(robots.rules) ? robots.rules[0] : robots.rules;
    expect(rule.disallow).toEqual(expect.arrayContaining(["/admin", "/*/dashboard", "/join/"]));
    expect(robots.sitemap).toBe("https://dev.serbi.example/sitemap.xml");
  });

  it("lists the public pages with absolute URLs", async () => {
    const urls = (await (await import("./sitemap")).default()).map((e) => e.url);
    expect(urls[0]).toBe("https://dev.serbi.example/");
    expect(urls).toContain("https://dev.serbi.example/privacy");
    expect(urls.every((u) => u.startsWith("https://dev.serbi.example/"))).toBe(true);
  });
});
