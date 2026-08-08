import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import {
  PostForm,
  type PostAccountOption,
  type PostFormInitialValue,
} from "@/components/posts/post-form";
import { DeletePostButton } from "@/components/posts/delete-post-button";
import { InstagramMediaManager } from "@/components/posts/instagram-media-manager";
import { createClient } from "@/lib/supabase/server";

type EditPostPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; success?: string }>;
};

type AccountRow = {
  id: string;
  platform_id: string;
  account_name: string;
  account_handle: string | null;
};

type PlatformRow = {
  id: string;
  name: string;
  slug: string;
};

type DestinationRow = {
  id: string;
  social_account_id: string;
  sequence_no: number;
  body: string;
  scheduled_at: string | null;
};

type SectionRow = {
  post_destination_id: string;
  section_order: number;
  content: string;
};

type MediaRow = {
  id: string;
  post_destination_id: string;
  storage_path: string | null;
  display_order: number;
};

const errorMessages: Record<string, string> = {
  invalid_input: "入力内容と投稿先を確認してください。",
  invalid_accounts: "選択したSNSアカウントを確認してください。",
  published_destination:
    "公開済みまたは公開処理中の投稿先は解除できません。",
  update_failed: "投稿を更新できませんでした。",
  delete_failed: "投稿を削除できませんでした。",
};

function toLocalDateTime(value: string | null) {
  if (!value) {
    return "";
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Tokyo",
  }).formatToParts(new Date(value));
  const values = new Map(parts.map((part) => [part.type, part.value]));

  return `${values.get("year")}-${values.get("month")}-${values.get("day")}T${values.get("hour")}:${values.get("minute")}`;
}

export default async function EditPostPage({
  params,
  searchParams,
}: EditPostPageProps) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { id } = await params;
  const [
    { data: post },
    { data: destinationRows },
    { data: accountRows },
    { data: platformRows },
  ] = await Promise.all([
    supabase
      .from("posts")
      .select("id, title, source_url, source_content")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("post_destinations")
      .select("id, social_account_id, sequence_no, body, scheduled_at")
      .eq("post_id", id),
    supabase
      .from("social_accounts")
      .select("id, platform_id, account_name, account_handle")
      .eq("user_id", user.id)
      .order("created_at"),
    supabase
      .from("social_platforms")
      .select("id, name, slug")
      .eq("is_active", true),
  ]);

  if (!post) {
    notFound();
  }

  const platforms = (platformRows ?? []) as PlatformRow[];
  const platformNames = new Map(platforms.map((row) => [row.id, row.name]));
  const platformSlugs = new Map(platforms.map((row) => [row.id, row.slug]));
  const accountData = (accountRows ?? []) as AccountRow[];
  const accountById = new Map(accountData.map((account) => [account.id, account]));
  const accounts: PostAccountOption[] = accountData.map(
    (account) => ({
      id: account.id,
      accountName: account.account_name,
      accountHandle: account.account_handle,
      platformName: platformNames.get(account.platform_id) ?? "SNS",
    }),
  );
  const destinations = (destinationRows ?? []) as DestinationRow[];
  const instagramDestinations = destinations.filter((destination) => {
    const account = accountById.get(destination.social_account_id);
    return account && platformSlugs.get(account.platform_id) === "instagram";
  });
  let mediaRows: MediaRow[] = [];
  let sectionRows: SectionRow[] = [];

  if (instagramDestinations.length > 0) {
    const destinationIds = instagramDestinations.map(
      (destination) => destination.id,
    );
    const [{ data: mediaData }, { data: sectionData }] = await Promise.all([
      supabase
        .from("post_media")
        .select("id, post_destination_id, storage_path, display_order")
        .in("post_destination_id", destinationIds)
        .order("display_order"),
      supabase
        .from("post_destination_sections")
        .select("post_destination_id, section_order, content")
        .in("post_destination_id", destinationIds)
        .order("section_order"),
    ]);
    mediaRows = (mediaData ?? []) as MediaRow[];
    sectionRows = (sectionData ?? []) as SectionRow[];
  }

  const storagePaths = mediaRows
    .map((media) => media.storage_path)
    .filter((path): path is string => Boolean(path));
  const signedUrls = new Map<string, string>();

  if (storagePaths.length > 0) {
    const { data } = await supabase.storage
      .from("post-media")
      .createSignedUrls(storagePaths, 3600);

    data?.forEach((item) => {
      if (item.path && item.signedUrl) {
        signedUrls.set(item.path, item.signedUrl);
      }
    });
  }
  const initialValue: PostFormInitialValue = {
    id: post.id,
    title: post.title,
    sourceUrl: post.source_url,
    sourceContent: post.source_content,
    destinations: destinations.map((destination) => ({
      socialAccountId: destination.social_account_id,
      sequenceNo: destination.sequence_no,
      body: destination.body,
      scheduledAtLocal: toLocalDateTime(destination.scheduled_at),
      sections: sectionRows
        .filter((section) => section.post_destination_id === destination.id)
        .map((section) => section.content),
    })),
  };
  const { error, success } = await searchParams;

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8">
      <div className="mx-auto max-w-4xl">
        <header className="flex items-center justify-between rounded-2xl bg-white p-6 shadow-sm">
          <div>
            <p className="text-sm font-semibold tracking-widest text-slate-500">
              ForNEXT
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">投稿を編集</h1>
          </div>
          <Link
            className="text-sm font-semibold text-slate-700 hover:text-slate-950"
            href="/posts"
          >
            一覧へ戻る
          </Link>
        </header>

        {error ? (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {errorMessages[error] ?? "投稿を更新できませんでした。"}
          </div>
        ) : null}

        {success === "created" ? (
          <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
            投稿を保存しました。続けてInstagram用画像9枚を設定できます。
          </div>
        ) : null}

        <section className="mt-6 rounded-2xl bg-white p-6 shadow-sm">
          <PostForm accounts={accounts} initialValue={initialValue} />
        </section>

        {instagramDestinations.map((destination) => {
          const account = accountById.get(destination.social_account_id);
          const initialMedia = mediaRows
            .filter(
              (media) =>
                media.post_destination_id === destination.id &&
                Boolean(media.storage_path),
            )
            .map((media) => ({
              id: media.id,
              displayOrder: media.display_order,
              storagePath: media.storage_path!,
              signedUrl: signedUrls.get(media.storage_path!) ?? "",
            }));

          return (
            <InstagramMediaManager
              accountLabel={`Instagram・${account?.account_name ?? "アカウント"}`}
              destinationId={destination.id}
              initialMedia={initialMedia}
              key={destination.id}
            />
          );
        })}

        <section className="mt-6 rounded-2xl border border-red-200 bg-white p-6 shadow-sm">
          <h2 className="font-semibold text-red-800">投稿企画の削除</h2>
          <p className="mt-2 text-sm text-slate-600">
            投稿先と、今後紐付ける画像もすべて削除されます。この操作は元に戻せません。
          </p>
          <div className="mt-4">
            <DeletePostButton postId={post.id} />
          </div>
        </section>
      </div>
    </main>
  );
}
