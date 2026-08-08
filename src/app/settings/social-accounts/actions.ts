"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

function normalizeHandle(value: FormDataEntryValue | null) {
  const handle = String(value ?? "").trim();

  if (!handle) {
    return null;
  }

  return handle.startsWith("@") ? handle : `@${handle}`;
}

export async function createSocialAccount(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const platformId = String(formData.get("platform_id") ?? "").trim();
  const accountName = String(formData.get("account_name") ?? "").trim();
  const accountHandle = normalizeHandle(formData.get("account_handle"));

  if (!platformId || !accountName || accountName.length > 100) {
    redirect("/settings/social-accounts?error=invalid_input");
  }

  const { error } = await supabase.from("social_accounts").insert({
    user_id: user.id,
    platform_id: platformId,
    account_name: accountName,
    account_handle: accountHandle,
  });

  if (error) {
    const errorCode = error.code === "23505" ? "duplicate" : "create_failed";
    redirect(`/settings/social-accounts?error=${errorCode}`);
  }

  revalidatePath("/settings/social-accounts");
  redirect("/settings/social-accounts?success=created");
}

export async function setSocialAccountActive(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const accountId = String(formData.get("account_id") ?? "").trim();
  const isActive = String(formData.get("is_active")) === "true";

  if (!accountId) {
    redirect("/settings/social-accounts?error=invalid_input");
  }

  const { error } = await supabase
    .from("social_accounts")
    .update({ is_active: isActive })
    .eq("id", accountId)
    .eq("user_id", user.id);

  if (error) {
    redirect("/settings/social-accounts?error=update_failed");
  }

  revalidatePath("/settings/social-accounts");
  redirect("/settings/social-accounts?success=updated");
}
