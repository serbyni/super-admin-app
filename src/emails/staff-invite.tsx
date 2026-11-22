import { render } from "@react-email/render";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";
import { Card, EmailLayout, Fields, P, PrimaryButton, SignOff, Title } from "./layout";

/** Invitation e-mailed to a future staff member (language chosen by the owner). */

export type InviteEmailData = {
  email: string;
  cafeName: string;
  /** Role name as shown to the invitee (built-in names already translated). */
  roleName: string;
  inviter: string;
  expiresAt: string;
  locale: string;
  /** /join/<token> */
  joinUrl: string;
  /** Absolute base URL of this app (logo). */
  siteUrl: string;
};

const TEXTS: Record<string, typeof en.inviteEmail> = {
  en: en.inviteEmail,
  fr: fr.inviteEmail,
  ar: ar.inviteEmail,
};
const ROLES: Record<string, typeof en.roles.builtin> = {
  en: en.roles.builtin,
  fr: fr.roles.builtin,
  ar: ar.roles.builtin,
};
const DATE_LOCALE: Record<string, string> = { en: "en-GB", fr: "fr-FR", ar: "ar-TN" };
const fill = (s: string, v: Record<string, string>) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

/** Built-in role names in the e-mail language (custom names as they are). */
export function inviteRoleName(roleKey: string | null, roleName: string, locale: string): string {
  const builtin = { owner: "Owner", manager: "Manager", waiter: "Waiter" } as const;
  const k = roleKey as keyof typeof builtin | null;
  const lang = ROLES[locale] ? locale : "en";
  return k && builtin[k] === roleName ? ROLES[lang][k] : roleName;
}

function Invite({ d }: { d: InviteEmailData }) {
  const lang = TEXTS[d.locale] ? d.locale : "en";
  const r = TEXTS[lang];
  const v = { cafe: d.cafeName, role: d.roleName, inviter: d.inviter, email: d.email };
  const until = new Intl.DateTimeFormat(DATE_LOCALE[lang], { dateStyle: "long" }).format(
    new Date(d.expiresAt),
  );
  return (
    <EmailLayout
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
      logoUrl={`${d.siteUrl}/brand/serbi-email-mark.png`}
      preview={fill(r.preview, v)}
      badge={r.badge}
      tagline={d.cafeName}
      hero={{
        tone: "success",
        label: r.heroLabel,
        title: fill(r.heroTitle, v),
        subtitle: d.roleName,
      }}
      footer={{ tagline: r.tagline, why: fill(r.why, v), links: [] }}
    >
      <Title>{r.title}</Title>
      <P muted>{fill(r.intro, v)}</P>
      <Card title={r.details} tint="mid">
        <Fields
          items={[
            { label: r.cafe, value: d.cafeName },
            { label: r.role, value: d.roleName },
            { label: r.expires, value: until },
          ]}
        />
      </Card>
      <PrimaryButton href={d.joinUrl}>{r.button} →</PrimaryButton>
      <P small muted>
        {fill(r.how, v)}
      </P>
      <P small muted>
        {r.ignore}
      </P>
      <SignOff line={r.signOff} team={d.cafeName} />
    </EmailLayout>
  );
}

export async function renderInvite(d: InviteEmailData) {
  const lang = TEXTS[d.locale] ? d.locale : "en";
  const element = <Invite d={d} />;
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);
  return {
    subject: fill(TEXTS[lang].subject, { cafe: d.cafeName, inviter: d.inviter }),
    html,
    text,
  };
}
