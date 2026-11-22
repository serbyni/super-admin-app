import "server-only";
import { createServiceClient } from "@/lib/supabase/service";

/**
 * Account for an invited staff member (service role): confirmed — the invitation link proves the
 * address — and marked "staff" so the sign-up trigger creates no owner account.
 */
export async function createStaffAccount(a: {
  email: string;
  password: string;
  name: string;
  locale: string;
}): Promise<"created" | "exists" | "failed"> {
  const admin = createServiceClient();
  if (!admin) return "failed";
  const { error } = await admin.auth.admin.createUser({
    email: a.email,
    password: a.password,
    email_confirm: true,
    user_metadata: { full_name: a.name, signup_source: "staff", locale: a.locale },
  });
  if (!error) return "created";
  if (error.code === "email_exists" || /already/i.test(error.message)) return "exists";
  console.error("[join] create user failed:", error.code ?? error.message);
  return "failed";
}
