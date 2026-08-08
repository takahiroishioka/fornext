import Link from "next/link";
import { redirect } from "next/navigation";

import {
  PostForm,
  type PostAccountOption,
} from "@/components/posts/post-form";
import { createClient } from "@/lib/supabase/server";

type NewPostPageProps = {
  searchParams: Promise<{ error?: string }>;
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
};

const errorMessages: Record<string, string> = {
  invalid_input: "入力内容と投稿先を確認してください。",
  invalid_accounts: "選択したSNSアカウントを確認してください。",
  create_failed: "投稿を保存できませんでした。",
};

export default async function NewPostPage({ searchParams }: NewPostPageProps) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: accountRows }, { data: platformRows }] = await Promise.all([
    supabase
      .from("social_accounts")
      .select("id, platform_id, account_name, account_handle")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("created_at"),
    supabase
      .from("social_platforms")
      .select("id, name")
      .eq("is_active", true),
  ]);

  const platforms = (platformRows ?? []) as PlatformRow[];
  const platformNames = new Map(platforms.map((row) => [row.id, row.name]));
  const accounts: PostAccountOption[] = ((accountRows ?? []) as AccountRow[]).map(
    (account) => ({
      id: account.id,
      accountName: account.account_name,
      accountHandle: account.account_handle,
      platformName: platformNames.get(account.platform_id) ?? "SNS",
    }),
  );
  const { error } = await searchParams;

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8">
      <div className="mx-auto max-w-4xl">
        <header className="flex items-center justify-between rounded-2xl bg-white p-6 shadow-sm">
          <div>
            <p className="text-sm font-semibold tracking-widest text-slate-500">
              ForNEXT
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              投稿を新規作成
            </h1>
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
            {errorMessages[error] ?? "投稿を保存できませんでした。"}
          </div>
        ) : null}

        {accounts.length === 0 ? (
          <section className="mt-6 rounded-2xl bg-white p-8 text-center shadow-sm">
            <p className="text-sm text-slate-600">
              投稿先となるSNSアカウントを先に登録してください。
            </p>
            <Link
              className="mt-4 inline-block font-semibold text-blue-700 hover:underline"
              href="/settings/social-accounts"
            >
              SNSアカウント設定へ
            </Link>
          </section>
        ) : (
          <section className="mt-6 rounded-2xl bg-white p-6 shadow-sm">
            <PostForm accounts={accounts} />
          </section>
        )}
      </div>
    </main>
  );
}
