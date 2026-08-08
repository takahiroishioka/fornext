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

function destinationCount(platformSlug: string) {
  return platformSlug === "x" ? 3 : 1;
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
    .select("id, platform_id")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .in("id", socialAccountIds);

  if (accountError || ownedAccounts?.length !== socialAccountIds.length) {
    redirect("/posts/new?error=invalid_accounts");
  }

  const platformIds = [
    ...new Set((ownedAccounts ?? []).map((account) => account.platform_id)),
  ];
  const { data: platformRows, error: platformError } = await supabase
    .from("social_platforms")
    .select("id, slug")
    .in("id", platformIds);

  if (platformError || platformRows?.length !== platformIds.length) {
    redirect("/posts/new?error=invalid_accounts");
  }

  const platformById = new Map(
    (platformRows ?? []).map((platform) => [platform.id, platform.slug]),
  );
  const accountById = new Map(
    (ownedAccounts ?? []).map((account) => [account.id, account]),
  );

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

  const destinations = socialAccountIds.flatMap((accountId) => {
    const account = accountById.get(accountId);
    const platformSlug = account ? platformById.get(account.platform_id) ?? "" : "";

    return Array.from(
      { length: destinationCount(platformSlug) },
      (_, index) => {
        const sequenceNo = index + 1;
        const scheduledAt = localDateTimeToIso(
          String(formData.get(`scheduled_at_${accountId}_${sequenceNo}`) ?? ""),
          timezoneOffset,
        );

        return {
          post_id: post.id,
          social_account_id: accountId,
          sequence_no: sequenceNo,
          body: String(
            formData.get(`body_${accountId}_${sequenceNo}`) ?? "",
          ).trim(),
          scheduled_at: scheduledAt,
          status: scheduledAt ? "scheduled" : "draft",
        };
      },
    );
  });

  const { data: createdDestinations, error: destinationError } = await supabase
    .from("post_destinations")
    .insert(destinations)
    .select("id, social_account_id, sequence_no");

  if (destinationError) {
    await supabase
      .from("posts")
      .delete()
      .eq("id", post.id)
      .eq("user_id", user.id);
    redirect("/posts/new?error=create_failed");
  }

  const instagramSections = (createdDestinations ?? []).flatMap((destination) => {
    const account = accountById.get(destination.social_account_id);
    if (!account || platformById.get(account.platform_id) !== "instagram") return [];

    return Array.from({ length: 9 }, (_, index) => ({
      post_destination_id: destination.id,
      section_order: index + 1,
      content: String(
        formData.get(`section_${destination.social_account_id}_${index + 1}`) ?? "",
      ).trim(),
    }));
  });

  if (instagramSections.length > 0) {
    const { error: sectionError } = await supabase
      .from("post_destination_sections")
      .insert(instagramSections);
    if (sectionError) {
      await supabase.from("posts").delete().eq("id", post.id).eq("user_id", user.id);
      redirect("/posts/new?error=create_failed");
    }
  }

  revalidatePath("/posts");
  redirect(`/posts/${post.id}/edit?success=created`);
}

export async function updatePost(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const postId = String(formData.get("post_id") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const sourceContent = String(formData.get("source_content") ?? "").trim();
  const rawSourceUrl = String(formData.get("source_url") ?? "").trim();
  const sourceUrl = normalizeSourceUrl(formData.get("source_url"));
  const socialAccountIds = [
    ...new Set(formData.getAll("social_account_ids").map(String)),
  ];
  const timezoneOffset = Number(formData.get("timezone_offset"));
  const errorPath = `/posts/${postId}/edit`;

  if (
    !postId ||
    !title ||
    title.length > 200 ||
    (rawSourceUrl && !sourceUrl) ||
    socialAccountIds.length === 0 ||
    !Number.isFinite(timezoneOffset)
  ) {
    redirect(`${errorPath}?error=invalid_input`);
  }

  const [{ data: ownedPost }, { data: ownedAccounts }, { data: existingRows }] =
    await Promise.all([
      supabase
        .from("posts")
        .select("id")
        .eq("id", postId)
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("social_accounts")
        .select("id, platform_id")
        .eq("user_id", user.id)
        .in("id", socialAccountIds),
      supabase
        .from("post_destinations")
        .select("id, social_account_id, sequence_no, status")
        .eq("post_id", postId),
    ]);

  if (!ownedPost) {
    redirect("/posts");
  }

  if (ownedAccounts?.length !== socialAccountIds.length) {
    redirect(`${errorPath}?error=invalid_accounts`);
  }

  const platformIds = [
    ...new Set((ownedAccounts ?? []).map((account) => account.platform_id)),
  ];
  const { data: platformRows } = await supabase
    .from("social_platforms")
    .select("id, slug")
    .in("id", platformIds);
  const platformById = new Map(
    (platformRows ?? []).map((platform) => [platform.id, platform.slug]),
  );
  const accountById = new Map(
    (ownedAccounts ?? []).map((account) => [account.id, account]),
  );

  const existingDestinations = existingRows ?? [];
  const protectedDestinationRemoved = existingDestinations.some(
    (destination) =>
      ["publishing", "published"].includes(destination.status) &&
      !socialAccountIds.includes(destination.social_account_id),
  );

  if (protectedDestinationRemoved) {
    redirect(`${errorPath}?error=published_destination`);
  }

  const { error: postError } = await supabase
    .from("posts")
    .update({
      title,
      source_url: sourceUrl,
      source_content: sourceContent,
    })
    .eq("id", postId)
    .eq("user_id", user.id);

  if (postError) {
    redirect(`${errorPath}?error=update_failed`);
  }

  const existingByAccountId = new Map(
    existingDestinations.map((destination) => [
      `${destination.social_account_id}:${destination.sequence_no}`,
      destination,
    ]),
  );
  const destinations = socialAccountIds.flatMap((accountId) => {
    const account = accountById.get(accountId);
    const platformSlug = account ? platformById.get(account.platform_id) ?? "" : "";

    return Array.from(
      { length: destinationCount(platformSlug) },
      (_, index) => {
        const sequenceNo = index + 1;
        const scheduledAt = localDateTimeToIso(
          String(formData.get(`scheduled_at_${accountId}_${sequenceNo}`) ?? ""),
          timezoneOffset,
        );
        const existingStatus = existingByAccountId.get(
          `${accountId}:${sequenceNo}`,
        )?.status;
        const preservedStatus = ["publishing", "published", "failed"].includes(
          existingStatus ?? "",
        )
          ? existingStatus
          : null;

        return {
          post_id: postId,
          social_account_id: accountId,
          sequence_no: sequenceNo,
          body: String(
            formData.get(`body_${accountId}_${sequenceNo}`) ?? "",
          ).trim(),
          scheduled_at: scheduledAt,
          status: preservedStatus ?? (scheduledAt ? "scheduled" : "draft"),
        };
      },
    );
  });

  const { data: savedDestinations, error: destinationError } = await supabase
    .from("post_destinations")
    .upsert(destinations, {
      onConflict: "post_id,social_account_id,sequence_no",
    })
    .select("id, social_account_id, sequence_no");

  if (destinationError) {
    redirect(`${errorPath}?error=update_failed`);
  }

  const instagramSections = (savedDestinations ?? []).flatMap((destination) => {
    const account = accountById.get(destination.social_account_id);
    if (!account || platformById.get(account.platform_id) !== "instagram") return [];

    return Array.from({ length: 9 }, (_, index) => ({
      post_destination_id: destination.id,
      section_order: index + 1,
      content: String(
        formData.get(`section_${destination.social_account_id}_${index + 1}`) ?? "",
      ).trim(),
    }));
  });

  if (instagramSections.length > 0) {
    const { error: sectionError } = await supabase
      .from("post_destination_sections")
      .upsert(instagramSections, {
        onConflict: "post_destination_id,section_order",
      });
    if (sectionError) redirect(`${errorPath}?error=update_failed`);
  }

  const destinationIdsToDelete = existingDestinations
    .filter(
      (destination) =>
        !destinations.some(
          (saved) =>
            saved.social_account_id === destination.social_account_id &&
            saved.sequence_no === destination.sequence_no,
        ),
    )
    .map((destination) => destination.id);

  if (destinationIdsToDelete.length > 0) {
    const { error: deleteError } = await supabase
      .from("post_destinations")
      .delete()
      .in("id", destinationIdsToDelete)
      .eq("post_id", postId);

    if (deleteError) {
      redirect(`${errorPath}?error=update_failed`);
    }
  }

  revalidatePath("/posts");
  revalidatePath(errorPath);
  redirect("/posts?success=updated");
}

export async function deletePost(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const postId = String(formData.get("post_id") ?? "").trim();

  if (!postId) {
    redirect("/posts?error=delete_failed");
  }

  const { error } = await supabase
    .from("posts")
    .delete()
    .eq("id", postId)
    .eq("user_id", user.id);

  if (error) {
    redirect(`/posts/${postId}/edit?error=delete_failed`);
  }

  revalidatePath("/posts");
  redirect("/posts?success=deleted");
}
