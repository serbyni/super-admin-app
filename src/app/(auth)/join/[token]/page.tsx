import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Icon } from "@/components/ui/icon";
import { applyOwnerLocale } from "@/i18n/owner-locale";
import { roleLabel } from "@/lib/access/schema";
import { loginWithNext, ROUTES } from "@/lib/auth/routes";
import { serverApi } from "@/lib/data/server-api";
import { signOutAndContinue } from "./actions";
import { AcceptForm, NewAccountForm } from "./join-form";

export const metadata: Metadata = { title: "Join the team", robots: { index: false } };

const TOKEN = /^[a-f0-9]{64}$/;

/**
 * Invitation link (/join/<token>): new members create their account here (name + password) and
 * join; existing users sign in first; a wrong account can switch; used / expired / cancelled
 * links explain what to do.
 */
async function Join({ params }: { params: PageProps<"/join/[token]">["params"] }) {
  const { token } = await params;
  await applyOwnerLocale();
  const [t, tr] = await Promise.all([getTranslations("join"), getTranslations("roles")]);
  const api = serverApi();
  const invite = TOKEN.test(token) ? await api.staff.invitation(token).catch(() => null) : null;
  const user = await api.auth.currentUser();
  const owner = user ? await api.owners.me() : null;
  const role = invite
    ? roleLabel({ key: invite.roleKey, name: invite.roleName }, (k) => tr(`builtin.${k}`))
    : "";
  const v = invite
    ? { cafe: invite.cafeName, role, inviter: invite.inviter ?? invite.cafeName }
    : null;

  const problem = !invite
    ? { icon: "link_off", title: t("unknownTitle"), body: t("askOwner") }
    : invite.state !== "open"
      ? {
          icon: invite.state === "used" ? "task_alt" : "schedule",
          title: t(`${invite.state}Title`),
          body: t("askOwner"),
        }
      : owner
        ? { icon: "storefront", title: t("ownerTitle"), body: t("ownerBody") }
        : null;

  return (
    <AuthShell>
      <div className="mx-auto w-full max-w-card-sm">
        <div className="flex flex-col gap-lg rounded-xl bg-surface-container-lowest/90 p-8 shadow-card-warm backdrop-blur-xl sm:p-10">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-surface-container text-primary shadow-sm">
            <Icon name={problem?.icon ?? "group_add"} filled className="text-icon-xl" />
          </div>
          {problem ? (
            <>
              <h1 className="text-headline-md font-semibold tracking-tight text-on-surface">
                {problem.title}
              </h1>
              <p className="leading-relaxed text-on-surface-variant">{problem.body}</p>
              <Link
                href={user ? ROUTES.home : ROUTES.login}
                className="w-fit font-label-sm text-label-sm tracking-wider text-primary uppercase"
              >
                {t("goHome")}
              </Link>
            </>
          ) : invite && v ? (
            <>
              <div className="space-y-sm">
                <h1 className="text-headline-md font-semibold tracking-tight text-on-surface">
                  {t("title", v)}
                </h1>
                <p className="leading-relaxed text-on-surface-variant">{t("intro", v)}</p>
              </div>
              {!user ? (
                <>
                  <NewAccountForm token={token} email={invite.email} />
                  <p className="text-center text-body-sm text-on-surface-variant">
                    {t("haveAccount")}{" "}
                    <Link
                      href={loginWithNext(`/join/${token}`)}
                      className="font-semibold text-primary underline underline-offset-2"
                    >
                      {t("signIn")}
                    </Link>
                  </p>
                </>
              ) : user.email?.toLowerCase() === invite.email ? (
                <>
                  <p className="text-body-sm text-on-surface-variant">
                    {t("signedInAs", { email: user.email })}
                  </p>
                  <AcceptForm token={token} label={t("accept", v)} />
                </>
              ) : (
                <>
                  <p className="bg-warning-container text-on-warning-container rounded-lg p-md text-body-sm">
                    {t("wrongAccount", { invited: invite.email, email: user.email ?? "" })}
                  </p>
                  <form action={signOutAndContinue.bind(null, token)}>
                    <button
                      type="submit"
                      className="flex w-full items-center justify-center gap-sm rounded-xl border border-outline-variant py-md font-semibold text-primary hover:bg-secondary-container"
                    >
                      <Icon name="logout" className="text-icon-lg" flipRtl /> {t("signOut")}
                    </button>
                  </form>
                </>
              )}
            </>
          ) : null}
        </div>
      </div>
    </AuthShell>
  );
}

export default function JoinPage({ params }: PageProps<"/join/[token]">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <Join params={params} />
    </Suspense>
  );
}
