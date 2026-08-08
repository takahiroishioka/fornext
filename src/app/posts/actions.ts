"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

function normalizeSourceUrl(value: FormDataEntryValue | null) {
  const sourceUrl = String(value ?? "").trim();

  if (!sourceUrl) {
    return null;
  }

  try {
    const url = new URL(sourceUrl);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

function localDateTimeToIso(value: string, timezoneOffset: number) {
  if (!value) {
    return null;
  }

  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    return null;
  }

  const isoOffsetMinutes = -timezoneOffset;
  const sign = isoOffsetMinutes >= 0 ? "+" : "-";
  const absoluteMinutes = Math.abs(isoOffsetMinutes);
  const hours = String(Math.floor(absoluteMinutes / 60)).padStart(2, "0");
  const minutes = String(absoluteMinutes % 60).padStart(2, "0");
  const date = new Date(`${value}:00${sign}${hours}:${minutes}`);

  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export async function createPost(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const title = String(formData.get("title") ?? "").trim();
  const sourceContent = String(formData.get("source_content") ?? "").trim();
  const rawSourceUrl = String(formData.get("source_url") ?? "").trim();
  const sourceUrl = normalizeSourceUrl(formData.get("source_url"));
  const socialAccountIds = [
    ...new Set(formData.getAll("social_account_ids").map(String)),
  ];
  const timezoneOffset = Number(formData.get("timezone_offset"));

  if (
    !title ||
    title.length > 200 ||
    (rawSourceUrl && !sourceUrl) ||
    socialAccountIds.length === 0 ||
    !Number.isFinite(timezoneOffset)
  ) {
    redirect("/posts/new?error=invalid_input");
  }

  const { data: ownedAccounts, error: accountError } = await supabase
    .from("social_accounts")
    .select("id")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .in("id", socialAccountIds);

  if (accountError || ownedAccounts?.length !== socialAccountIds.length) {
    redirect("/posts/new?error=invalid_accounts");
  }

  const { data: post, error: postError } = await supabase
    .from("posts")
    .insert({
      user_id: user.id,
      title,
      source_url: sourceUrl,
      source_content: sourceContent,
    })
    .select("id")
    .single();

  if (postError || !post) {
    redirect("/posts/new?error=create_failed");
  }

  const destinations = socialAccountIds.map((accountId) => {
    const scheduledValue = String(
      formData.get(`scheduled_at_${accountId}`) ?? "",
    );
    const scheduledAt = localDateTimeToIso(scheduledValue, timezoneOffset);

    return {
      post_id: post.id,
      social_account_id: accountId,
      body: String(formData.get(`body_${accountId}`) ?? "").trim(),
      scheduled_at: scheduledAt,
      status: scheduledAt ? "scheduled" : "draft",
    };
  });

  const { error: destinationError } = await supabase
    .from("post_destinations")
    .insert(destinations);

  if (destinationError) {
    await supabase
      .from("posts")
      .delete()
      .eq("id", post.id)
      .eq("user_id", user.id);
    redirect("/posts/new?error=create_failed");
  }

  revalidatePath("/posts");
  redirect("/posts?success=created");
}
