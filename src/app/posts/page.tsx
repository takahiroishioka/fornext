import Link from "next/link";
import { redirect } from "next/navigation";

import { LogoutButton } from "@/components/auth/logout-button";
import { PostList, type PostListItem } from "@/components/posts/post-list";
import { createClient } from "@/lib/supabase/server";

type PostsPageProps = {
  searchParams: Promise<{ success?: string }>;
};

type PostRow = {
  id: string;
  title: string;
  source_url: string | null;
  created_at: string;
};

type DestinationRow = {
  id: string;
  post_id: string;
  social_account_id: string;
  sequence_no: number;
  status: string;
  scheduled_at: string | null;
  published_at: string | null;
};

type AccountRow = {
  id: string;
  platform_id: string;
  account_name: string;
};

type PlatformRow = {
  id: string;
  name: string;
};

export default async function PostsPage({ searchParams }: PostsPageProps) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: postRows, error: postsError } = await supabase
    .from("posts")
    .select("id, title, source_url, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const posts = (postRows ?? []) as PostRow[];
  const postIds = posts.map((post) => post.id);
  let destinations: DestinationRow[] = [];
  let accounts: AccountRow[] = [];
  let platforms: PlatformRow[] = [];

  if (postIds.length > 0) {
    const { data } = await supabase
      .from("post_destinations")
      .select(
        "id, post_id, social_account_id, sequence_no, status, scheduled_at, published_at",
      )
      .in("post_id", postIds);
    destinations = (data ?? []) as DestinationRow[];
  }

  const accountIds = [
    ...new Set(destinations.map((destination) => destination.social_account_id)),
  ];

  if (accountIds.length > 0) {
    const { data } = await supabase
      .from("social_accounts")
      .select("id, platform_id, account_name")
      .in("id", accountIds);
    accounts = (data ?? []) as AccountRow[];
  }

  const platformIds = [
    ...new Set(accounts.map((account) => account.platform_id)),
  ];

  if (platformIds.length > 0) {
    const { data } = await supabase
      .from("social_platforms")
      .select("id, name")
      .in("id", platformIds);
    platforms = (data ?? []) as PlatformRow[];
  }

  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const platformNames = new Map(
    platforms.map((platform) => [platform.id, platform.name]),
  );
  const listItems: PostListItem[] = posts.map((post) => ({
    id: post.id,
    title: post.title,
    sourceUrl: post.source_url,
    createdAt: post.created_at,
    destinations: destinations
      .filter((destination) => destination.post_id === post.id)
      .map((destination) => {
        const account = accountsById.get(destination.social_account_id);
        return {
          id: destination.id,
          accountName: account?.account_name ?? "アカウント不明",
          platformName: account
            ? (platformNames.get(account.platform_id) ?? "SNS")
            : "SNS",
          sequenceNo: destination.sequence_no,
          scheduledAt: destination.scheduled_at,
          publishedAt: destination.published_at,
          status: destination.status,
        };
      }),
  }));
  const { success } = await searchParams;

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8">
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold tracking-widest text-slate-500">
              ForNEXT
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">投稿管理</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              href="/settings/social-accounts"
            >
              SNSアカウント設定
            </Link>
            <Link
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
              href="/posts/new"
            >
              新規投稿
            </Link>
            <LogoutButton />
          </div>
        </header>

        {success ? (
          <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
            {success === "updated"
              ? "投稿を更新しました。"
              : success === "deleted"
                ? "投稿を削除しました。"
                : "投稿を保存しました。"}
          </div>
        ) : null}

        {postsError ? (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            投稿を読み込めませんでした。追加マイグレーションが実行済みか確認してください。
          </div>
        ) : null}

        <section className="mt-6 rounded-2xl bg-white p-6 shadow-sm">
          <PostList posts={listItems} />
        </section>
      </div>
    </main>
  );
}
