import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import fr from "../../messages/fr.json";
import { emailTheme } from "@/emails/theme";

/*
 * Social preview of the home page (1200×630), shared links on WhatsApp / Facebook / X. Static,
 * in French (main market). Colours: the brand constants mirrored for e-mails (src/emails/theme).
 */

const c = emailTheme.color;
const hero = fr.landing.hero;

export const alt = fr.landing.meta.title;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const mark = await readFile(join(process.cwd(), "public/brand/serbi-mark.png"));
  const logo = `data:image/png;base64,${mark.toString("base64")}`;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        background: c.page,
        color: c.text,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <img src={logo} width={88} height={88} alt="" />
        <span style={{ fontSize: 48, fontWeight: 700, color: c.primary }}>Serbi</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div
          style={{
            fontSize: 64,
            fontWeight: 800,
            lineHeight: 1.08,
            display: "flex",
            flexWrap: "wrap",
          }}
        >
          {hero.title} <span style={{ color: c.primary, marginLeft: 16 }}>{hero.titleAccent}</span>
        </div>
        <div style={{ fontSize: 30, color: c.textMuted }}>
          {fr.landing.solution.features.menu.title} · {fr.landing.solution.features.qr.title} ·{" "}
          {fr.landing.solution.features.orders.title}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          alignSelf: "flex-start",
          padding: "14px 28px",
          borderRadius: 999,
          background: c.primary,
          color: c.onPrimary,
          fontSize: 28,
          fontWeight: 700,
        }}
      >
        {hero.badge}
      </div>
    </div>,
    size,
  );
}
