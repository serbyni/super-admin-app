import { render } from "@react-email/render";
import { Text } from "@react-email/components";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";
import { Card, EmailLayout, P, Title } from "./layout";
import { emailTheme as t } from "./theme";

/** 6-digit sign-in code for a café's customer (loyalty, lucky wheel, member promo codes). */

export type CustomerCodeData = {
  code: string;
  cafeName: string;
  locale: string;
  /** Absolute base URL of this app (logo). */
  siteUrl: string;
};

const TEXTS: Record<string, typeof en.customerCode> = {
  en: en.customerCode,
  fr: fr.customerCode,
  ar: ar.customerCode,
};
const fill = (s: string, v: Record<string, string>) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

function CustomerCode({ d }: { d: CustomerCodeData }) {
  const lang = TEXTS[d.locale] ? d.locale : "en";
  const r = TEXTS[lang];
  const v = { cafe: d.cafeName, code: d.code };
  return (
    <EmailLayout
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
      logoUrl={`${d.siteUrl}/brand/serbi-email-mark.png`}
      preview={fill(r.preview, v)}
      badge={r.badge}
      tagline={d.cafeName}
      hero={{ tone: "brand", label: r.heroLabel, title: d.cafeName, subtitle: r.title }}
      footer={{ tagline: fill(r.tagline, v), why: fill(r.why, v), links: [] }}
    >
      <Title>{r.title}</Title>
      <P muted>{fill(r.intro, v)}</P>
      <Card tint="mid">
        <Text
          style={{
            margin: 0,
            fontSize: "32px",
            fontWeight: 800,
            letterSpacing: "8px",
            textAlign: "center",
            color: t.color.text,
          }}
        >
          {d.code}
        </Text>
      </Card>
      <P small muted>
        {r.ignore}
      </P>
    </EmailLayout>
  );
}

export async function renderCustomerCode(d: CustomerCodeData) {
  const lang = TEXTS[d.locale] ? d.locale : "en";
  const element = <CustomerCode d={d} />;
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);
  return { subject: fill(TEXTS[lang].subject, { cafe: d.cafeName, code: d.code }), html, text };
}
