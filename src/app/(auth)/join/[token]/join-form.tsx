"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { TextField } from "@/components/auth/fields";
import { FormAlert } from "@/components/auth/form-alert";
import { PasswordField } from "@/components/auth/password-field";
import { PasswordStrengthMeter } from "@/components/auth/password-strength-meter";
import { SubmitButton } from "@/components/auth/submit-button";
import { useMsg } from "@/i18n/use-msg";
import { useState } from "react";
import { acceptInvitation, joinWithNewAccount, type JoinState } from "./actions";

/** New account for the invited e-mail: name + password, then join. */
export function NewAccountForm({ token, email }: { token: string; email: string }) {
  const t = useTranslations("join");
  const m = useMsg();
  const [state, action] = useActionState<JoinState, FormData>(
    joinWithNewAccount.bind(null, token),
    {},
  );
  const [password, setPassword] = useState("");
  return (
    <form action={action} noValidate className="flex flex-col gap-md">
      <FormAlert message={state.error ? m(state.error) : undefined} />
      <TextField id="join-email" label={t("email")} value={email} readOnly icon="mail" dir="ltr" />
      <TextField
        id="name"
        name="name"
        label={t("name")}
        required
        autoComplete="name"
        maxLength={80}
        icon="person"
        error={state.errors?.name ? m(state.errors.name) : undefined}
      />
      <div>
        <PasswordField
          id="password"
          name="password"
          label={t("password")}
          required
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={state.errors?.password ? m(state.errors.password) : undefined}
        />
        <PasswordStrengthMeter password={password} />
      </div>
      <SubmitButton icon="how_to_reg" pendingLabel={t("joining")}>
        {t("create")}
      </SubmitButton>
    </form>
  );
}

/** Signed in with the invited e-mail: one button. */
export function AcceptForm({ token, label }: { token: string; label: string }) {
  const t = useTranslations("join");
  const m = useMsg();
  const [state, action] = useActionState<JoinState, FormData>(
    acceptInvitation.bind(null, token),
    {},
  );
  return (
    <form action={action} className="flex flex-col gap-md">
      <FormAlert message={state.error ? m(state.error) : undefined} />
      <SubmitButton icon="group_add" pendingLabel={t("joining")}>
        {label}
      </SubmitButton>
    </form>
  );
}
