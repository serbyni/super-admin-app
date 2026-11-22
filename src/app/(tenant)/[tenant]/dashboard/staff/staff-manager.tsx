"use client";

import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { useState, useTransition } from "react";
import { TextField } from "@/components/auth/fields";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { useMsg } from "@/i18n/use-msg";
import { visibleSections } from "@/lib/access/permissions";
import { daysLabel, roleLabel, type Role, type Shift } from "@/lib/access/schema";
import { tenantSettings } from "@/lib/auth/routes";
import { inviteUrl, type Invite, type Member } from "@/lib/staff/schema";
import { AddButton } from "../menu/tables";
import {
  inviteAction,
  pauseMemberAction,
  removeMemberAction,
  resendInviteAction,
  revokeInviteAction,
  saveMemberAction,
  type StaffResult,
} from "./actions";

type Ctx = { slug: string; roles: Role[]; shifts: Shift[]; siteUrl: string; locale: string };

/** Run an action, toast its message, keep field errors for the open dialog. */
function useRun() {
  const m = useMsg();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const run = (
    fn: () => Promise<StaffResult>,
    after?: (r: Extract<StaffResult, { ok: true }>) => void,
  ) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) {
        setErrors(r.errors ?? {});
        toast.show({ variant: "error", title: m(r.message) });
        return;
      }
      setErrors({});
      if (r.message)
        toast.show({ variant: r.emailed === false ? "warning" : "success", title: m(r.message) });
      after?.(r);
    });
  return { pending, errors, setErrors, run };
}

function useRoleName() {
  const t = useTranslations("roles");
  return (r: {
    key?: string | null;
    roleKey?: string | null;
    name?: string | null;
    roleName?: string | null;
  }) =>
    roleLabel({ key: r.key ?? r.roleKey ?? null, name: r.name ?? r.roleName ?? null }, (k) =>
      t(`builtin.${k}`),
    );
}

/* ── Members ────────────────────────────────────────────────────────────── */

export function MembersTab({
  ctx,
  members,
  meId,
  now,
}: {
  ctx: Ctx;
  members: Member[];
  meId: string;
  now: number;
}) {
  const t = useTranslations("staff");
  const format = useFormatter();
  const roleName = useRoleName();
  const { pending, errors, setErrors, run } = useRun();
  const [editing, setEditing] = useState<Member | null>(null);
  const [inviting, setInviting] = useState(false);
  const [link, setLink] = useState<{ email: string; token: string } | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "pause" | "remove"; member: Member } | null>(null);
  const shiftName = new Map(ctx.shifts.map((s) => [s.id, s.name]));
  const staff = members.filter((m) => !m.isOwner);

  return (
    <div className="flex flex-col gap-md">
      <AddButton
        label={t("invite")}
        onClick={() => {
          setErrors({});
          setInviting(true);
        }}
      />
      <ul className="flex flex-col gap-sm">
        {members.map((m) => (
          <li
            key={m.userId}
            className={`flex flex-col gap-sm rounded-xl bg-surface-container-lowest p-md shadow-sm md:flex-row md:items-center ${m.paused ? "opacity-70" : ""}`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-sm">
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary-container font-bold text-primary"
              >
                {m.name.trim().charAt(0).toUpperCase() || "?"}
              </span>
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-xs font-semibold text-on-surface">
                  {m.name}
                  {m.userId === meId ? (
                    <span className="rounded-full bg-surface-container px-sm text-caption font-normal text-on-surface-variant">
                      {t("you")}
                    </span>
                  ) : null}
                </span>
                <span className="block truncate text-caption text-on-surface-variant">
                  {m.email}
                </span>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-xs text-body-sm md:w-80">
              <span
                className={`inline-flex items-center gap-xs rounded-full px-sm py-xs text-caption font-semibold ${m.isOwner ? "bg-primary-container text-on-primary-container" : "bg-surface-container text-on-surface"}`}
              >
                {m.isOwner ? <Icon name="lock" className="text-icon-sm" /> : null}
                {roleName(m)}
              </span>
              {m.isOwner ? null : (
                <span className="text-caption text-on-surface-variant">
                  {m.access === "always"
                    ? t("always")
                    : m.shiftIds
                        .map((id) => shiftName.get(id))
                        .filter(Boolean)
                        .join(", ")}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-sm text-caption md:w-56">
              {m.paused ? (
                <span className="bg-warning-container text-on-warning-container rounded-full px-sm py-xs font-semibold">
                  {t("statusPaused")}
                </span>
              ) : (
                <span className="inline-flex items-center gap-xs text-on-surface-variant">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${m.onShift ? "bg-success" : "bg-outline"}`}
                  />
                  {m.onShift ? t("onShiftNow") : t("offShiftNow")}
                </span>
              )}
              <span className="text-outline">
                {t("colLastSeen")}:{" "}
                {m.lastSeenAt ? format.relativeTime(new Date(m.lastSeenAt), now) : t("never")}
              </span>
            </div>
            {m.isOwner ? (
              <span className="text-caption text-outline md:w-40 md:text-end">—</span>
            ) : (
              <div className="flex flex-wrap justify-end gap-xs md:w-40">
                <IconAction
                  icon="edit"
                  tone="info"
                  label={`${t("edit")} ${m.name}`}
                  onClick={() => {
                    setErrors({});
                    setEditing(m);
                  }}
                />
                <IconAction
                  icon={m.paused ? "play_circle" : "pause_circle"}
                  label={`${m.paused ? t("resume") : t("pause")} ${m.name}`}
                  disabled={pending}
                  onClick={() =>
                    m.paused
                      ? run(() => pauseMemberAction(ctx.slug, m.userId, false))
                      : setConfirm({ kind: "pause", member: m })
                  }
                />
                <IconAction
                  icon="person_remove"
                  tone="danger"
                  label={`${t("remove")} ${m.name}`}
                  onClick={() => setConfirm({ kind: "remove", member: m })}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
      {staff.length === 0 ? (
        <p className="rounded-xl bg-surface-container-low p-lg text-center text-on-surface-variant">
          {t("noMembers")}
        </p>
      ) : null}

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing ? t("editTitle", { name: editing.name }) : ""}
        icon="manage_accounts"
      >
        {editing ? (
          <MemberForm
            key={editing.userId}
            ctx={ctx}
            mode="edit"
            initial={{
              email: editing.email,
              roleId: editing.roleId ?? "",
              access: editing.access,
              shiftIds: editing.shiftIds,
              locale: ctx.locale,
            }}
            pending={pending}
            errors={errors}
            onClose={() => setEditing(null)}
            onSubmit={(f) =>
              run(
                () => saveMemberAction(ctx.slug, editing.userId, f),
                () => setEditing(null),
              )
            }
          />
        ) : null}
      </Dialog>
      <InviteDialog
        ctx={ctx}
        open={inviting}
        pending={pending}
        errors={errors}
        onClose={() => setInviting(false)}
        onSubmit={(f) =>
          run(
            () => inviteAction(ctx.slug, f),
            (r) => {
              setInviting(false);
              if (r.token) setLink({ email: f.email, token: r.token });
            },
          )
        }
      />
      <LinkDialog link={link} siteUrl={ctx.siteUrl} onClose={() => setLink(null)} />
      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        pending={pending}
        tone={confirm?.kind === "remove" ? "danger" : "primary"}
        icon={confirm?.kind === "remove" ? "person_remove" : "pause_circle"}
        title={
          confirm
            ? t(confirm.kind === "remove" ? "removeTitle" : "pauseTitle", {
                name: confirm.member.name,
              })
            : ""
        }
        confirmLabel={confirm?.kind === "remove" ? t("remove") : t("pause")}
        onConfirm={() => {
          const c = confirm;
          if (c)
            run(
              () =>
                c.kind === "remove"
                  ? removeMemberAction(ctx.slug, c.member.userId)
                  : pauseMemberAction(ctx.slug, c.member.userId, true),
              () => setConfirm(null),
            );
        }}
      >
        {confirm ? t(confirm.kind === "remove" ? "removeBody" : "pauseBody") : ""}
      </ConfirmDialog>
    </div>
  );
}

/* ── Invitations ────────────────────────────────────────────────────────── */

export function InvitesTab({ ctx, invites, now }: { ctx: Ctx; invites: Invite[]; now: number }) {
  const t = useTranslations("staff");
  const format = useFormatter();
  const roleName = useRoleName();
  const toast = useToast();
  const { pending, errors, setErrors, run } = useRun();
  const [inviting, setInviting] = useState(false);
  const [link, setLink] = useState<{ email: string; token: string } | null>(null);
  const [confirm, setConfirm] = useState<Invite | null>(null);
  const copy = async (token: string) => {
    try {
      await navigator.clipboard.writeText(inviteUrl(ctx.siteUrl, token));
      toast.show({ variant: "success", title: t("linkCopied") });
    } catch {
      setLink({ email: "", token });
    }
  };

  return (
    <div className="flex flex-col gap-md">
      <AddButton
        label={t("invite")}
        onClick={() => {
          setErrors({});
          setInviting(true);
        }}
      />
      {invites.length === 0 ? (
        <p className="rounded-xl bg-surface-container-low p-lg text-center text-on-surface-variant">
          {t("noInvites")}
        </p>
      ) : (
        <ul className="flex flex-col gap-sm">
          {invites.map((i) => {
            const days = Math.max(
              0,
              Math.ceil((new Date(i.expiresAt).getTime() - now) / 86_400_000),
            );
            return (
              <li
                key={i.id}
                className="flex flex-col gap-sm rounded-xl bg-surface-container-lowest p-md shadow-sm md:flex-row md:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-sm">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-container text-on-surface-variant">
                    <Icon name="mail" className="text-icon-lg" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-on-surface">{i.email}</span>
                    <span className="block text-caption text-on-surface-variant">
                      {roleName(i)} ·{" "}
                      {i.emailSentAt
                        ? `${t("colSent")} ${format.relativeTime(new Date(i.emailSentAt), now)}`
                        : t("notSent")}
                    </span>
                  </span>
                </div>
                <span
                  className={`w-fit rounded-full px-sm py-xs text-caption font-semibold ${i.expired ? "bg-error-container text-on-error-container" : "bg-surface-container text-on-surface-variant"}`}
                >
                  {i.expired
                    ? t("expired")
                    : `${t("colExpires")} ${t("expiresIn", { count: days })}`}
                </span>
                <div className="flex flex-wrap justify-end gap-xs">
                  <IconAction
                    icon="content_copy"
                    label={`${t("copyLink")} ${i.email}`}
                    onClick={() => copy(i.token)}
                  />
                  <IconAction
                    icon="send"
                    tone="info"
                    label={`${t("resend")} ${i.email}`}
                    disabled={pending}
                    onClick={() => run(() => resendInviteAction(ctx.slug, i.id))}
                  />
                  <IconAction
                    icon="cancel"
                    tone="danger"
                    label={`${t("revoke")} ${i.email}`}
                    onClick={() => setConfirm(i)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <InviteDialog
        ctx={ctx}
        open={inviting}
        pending={pending}
        errors={errors}
        onClose={() => setInviting(false)}
        onSubmit={(f) =>
          run(
            () => inviteAction(ctx.slug, f),
            (r) => {
              setInviting(false);
              if (r.token) setLink({ email: f.email, token: r.token });
            },
          )
        }
      />
      <LinkDialog link={link} siteUrl={ctx.siteUrl} onClose={() => setLink(null)} />
      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        pending={pending}
        tone="danger"
        icon="cancel"
        title={confirm ? t("revokeTitle", { email: confirm.email }) : ""}
        confirmLabel={t("revoke")}
        onConfirm={() => {
          const i = confirm;
          if (i)
            run(
              () => revokeInviteAction(ctx.slug, i.id),
              () => setConfirm(null),
            );
        }}
      >
        {t("revokeBody")}
      </ConfirmDialog>
    </div>
  );
}

/* ── Dialogs ────────────────────────────────────────────────────────────── */

type MemberFormValue = {
  email: string;
  roleId: string;
  access: "always" | "shifts";
  shiftIds: string[];
  locale: string;
};

function InviteDialog({
  ctx,
  open,
  pending,
  errors,
  onClose,
  onSubmit,
}: {
  ctx: Ctx;
  open: boolean;
  pending: boolean;
  errors: Record<string, string>;
  onClose: () => void;
  onSubmit: (f: MemberFormValue) => void;
}) {
  const t = useTranslations("staff");
  const firstRole =
    ctx.roles.find((r) => !r.isLocked && r.key === "waiter") ?? ctx.roles.find((r) => !r.isLocked);
  return (
    <Dialog open={open} onClose={onClose} title={t("inviteTitle")} icon="person_add">
      {open ? (
        <MemberForm
          ctx={ctx}
          mode="invite"
          initial={{
            email: "",
            roleId: firstRole?.id ?? "",
            access: "always",
            shiftIds: [],
            locale: ctx.locale,
          }}
          pending={pending}
          errors={errors}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      ) : null}
    </Dialog>
  );
}

/** Invite (e-mail + language) or edit: role (with what it sees), Always / On shifts + shifts. */
function MemberForm({
  ctx,
  mode,
  initial,
  pending,
  errors,
  onClose,
  onSubmit,
}: {
  ctx: Ctx;
  mode: "invite" | "edit";
  initial: MemberFormValue;
  pending: boolean;
  errors: Record<string, string>;
  onClose: () => void;
  onSubmit: (f: MemberFormValue) => void;
}) {
  const t = useTranslations("staff");
  const tr = useTranslations("roles");
  const tn = useTranslations("nav");
  const tc = useTranslations("common");
  const m = useMsg();
  const roleName = useRoleName();
  const [f, setF] = useState<MemberFormValue>(initial);
  const set = (p: Partial<MemberFormValue>) => setF((x) => ({ ...x, ...p }));
  const roles = ctx.roles.filter((r) => !r.isLocked);
  const role = roles.find((r) => r.id === f.roleId);
  const sees = role
    ? visibleSections(role.permissions).filter(
        (s) => s !== "settings" || role.permissions.some((p) => p.startsWith("settings.")),
      )
    : [];
  const dayNames = tr("dayNames").split("|");
  const valid =
    (mode === "edit" || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) &&
    !!role &&
    (f.access === "always" || f.shiftIds.length > 0);

  return (
    <form
      noValidate
      className="flex flex-col gap-md"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ ...f, email: f.email.trim().toLowerCase() });
      }}
    >
      {mode === "invite" ? (
        <TextField
          id="invite-email"
          type="email"
          label={t("email")}
          required
          autoComplete="off"
          maxLength={254}
          value={f.email}
          onChange={(e) => set({ email: e.target.value })}
          hint={t("emailHint")}
          error={errors.email ? m(errors.email) : undefined}
        />
      ) : null}

      <fieldset className="flex flex-col gap-xs">
        <legend className="mb-xs text-body-sm font-semibold text-on-surface">{t("role")}</legend>
        <div className="flex flex-wrap gap-xs">
          {roles.map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={r.id === f.roleId}
              onClick={() => set({ roleId: r.id })}
              className={`rounded-full px-md py-xs text-body-sm font-semibold ${
                r.id === f.roleId
                  ? "bg-primary text-on-primary"
                  : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
              }`}
            >
              {roleName(r)}
            </button>
          ))}
        </div>
        {role ? (
          <p className="flex flex-wrap items-center gap-xs text-caption text-on-surface-variant">
            {t("roleSees")}:
            {sees.map((s) => (
              <span
                key={s}
                className="rounded-full border border-outline-variant px-sm text-on-surface"
              >
                {tn(s)}
              </span>
            ))}
          </p>
        ) : null}
      </fieldset>

      <fieldset className="flex flex-col gap-xs">
        <legend className="mb-xs text-body-sm font-semibold text-on-surface">{t("access")}</legend>
        {(["always", "shifts"] as const).map((a) => (
          <label
            key={a}
            className={`flex cursor-pointer items-start gap-sm rounded-lg border p-sm ${f.access === a ? "border-primary bg-secondary-container/40" : "border-outline-variant"}`}
          >
            <input
              type="radio"
              name="access"
              checked={f.access === a}
              onChange={() => set({ access: a })}
              className="mt-1 h-4 w-4 accent-primary"
            />
            <span>
              <span className="block text-body-sm font-semibold text-on-surface">
                {a === "always" ? t("always") : t("onShifts")}
              </span>
              <span className="block text-caption text-on-surface-variant">
                {a === "always" ? t("alwaysHint") : t("onShiftsHint")}
              </span>
            </span>
          </label>
        ))}
        {f.access === "shifts" ? (
          ctx.shifts.length ? (
            <ul className="flex flex-col gap-xs ps-lg">
              {ctx.shifts.map((s) => (
                <li key={s.id}>
                  <label className="flex items-center gap-sm text-body-sm text-on-surface">
                    <input
                      type="checkbox"
                      checked={f.shiftIds.includes(s.id)}
                      onChange={(e) =>
                        set({
                          shiftIds: e.target.checked
                            ? [...f.shiftIds, s.id]
                            : f.shiftIds.filter((x) => x !== s.id),
                        })
                      }
                      className="h-4 w-4 accent-primary"
                    />
                    <span className="font-semibold">{s.name}</span>
                    <span className="text-caption text-on-surface-variant" dir="ltr">
                      {daysLabel(s.days, dayNames, tr("everyDay"))} · {s.starts} – {s.ends}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ps-lg text-caption text-on-surface-variant">
              {t("noShifts")}{" "}
              <Link
                href={`${tenantSettings(ctx.slug)}?tab=roles`}
                className="font-semibold text-primary underline underline-offset-2"
              >
                {t("manageShifts")}
              </Link>
            </p>
          )
        ) : null}
        {errors.shiftIds ? <p className="text-caption text-error">{m(errors.shiftIds)}</p> : null}
      </fieldset>

      {mode === "invite" ? (
        <fieldset className="flex flex-col gap-xs">
          <legend className="mb-xs text-body-sm font-semibold text-on-surface">
            {t("language")}
          </legend>
          <div className="flex flex-wrap gap-xs">
            {(["fr", "ar", "en"] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={f.locale === l}
                onClick={() => set({ locale: l })}
                className={`rounded-full px-md py-xs text-body-sm font-semibold ${
                  f.locale === l
                    ? "bg-primary text-on-primary"
                    : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
                }`}
              >
                {l === "fr" ? "Français" : l === "ar" ? "العربية" : "English"}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div className="mt-xs flex flex-col-reverse gap-sm sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onClose}
          disabled={pending}
          className="rounded-xl px-lg py-sm font-semibold text-on-surface-variant hover:bg-surface-container disabled:opacity-50"
        >
          {tc("cancel")}
        </button>
        <button
          type="submit"
          disabled={pending || !valid}
          className="inline-flex items-center justify-center gap-xs rounded-xl bg-primary px-lg py-sm font-semibold text-on-primary shadow-button-warm hover:bg-primary-container disabled:opacity-60"
        >
          {pending ? (
            <Icon name="progress_activity" className="animate-spin text-icon-lg" />
          ) : (
            <Icon name={mode === "invite" ? "send" : "save"} className="text-icon-lg" />
          )}
          {mode === "invite" ? t("send") : t("save")}
        </button>
      </div>
    </form>
  );
}

/** The invitation link, to copy and share another way (always shown after inviting). */
function LinkDialog({
  link,
  siteUrl,
  onClose,
}: {
  link: { email: string; token: string } | null;
  siteUrl: string;
  onClose: () => void;
}) {
  const t = useTranslations("staff");
  const toast = useToast();
  const url = link ? inviteUrl(siteUrl, link.token) : "";
  return (
    <Dialog open={link !== null} onClose={onClose} title={t("linkTitle")} icon="link">
      {link ? (
        <div className="flex flex-col gap-md">
          {link.email ? (
            <p className="text-body-sm text-on-surface-variant">
              {t("linkBody", { email: link.email })}
            </p>
          ) : null}
          <input
            readOnly
            value={url}
            dir="ltr"
            onFocus={(e) => e.target.select()}
            aria-label={t("linkTitle")}
            className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-sm py-sm font-mono text-caption text-on-surface"
          />
          <div className="flex flex-col-reverse gap-sm sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-lg py-sm font-semibold text-on-surface-variant hover:bg-surface-container"
            >
              {t("close")}
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  toast.show({ variant: "success", title: t("linkCopied") });
                } catch {
                  /* the field is selectable */
                }
              }}
              className="inline-flex items-center justify-center gap-xs rounded-xl bg-primary px-lg py-sm font-semibold text-on-primary shadow-button-warm hover:bg-primary-container"
            >
              <Icon name="content_copy" className="text-icon-lg" /> {t("copyLink")}
            </button>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}

function IconAction({
  icon,
  label,
  tone,
  disabled,
  onClick,
}: {
  icon: string;
  label: string;
  tone?: "info" | "danger";
  disabled?: boolean;
  onClick: () => void;
}) {
  const color =
    tone === "danger"
      ? "text-error hover:bg-error-container"
      : tone === "info"
        ? "text-info hover:bg-info-container"
        : "text-on-surface-variant hover:bg-surface-container";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg disabled:opacity-40 ${color}`}
    >
      <Icon name={icon} className="text-icon-md" />
    </button>
  );
}
