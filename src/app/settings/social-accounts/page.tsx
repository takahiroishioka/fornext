import Link from "next/link";
import { redirect } from "next/navigation";

import {
  setSocialAccountActive,
} from "@/app/settings/social-accounts/actions";
import {
  SocialAccountForm,
  type PlatformOption,
} from "@/components/social-accounts/social-account-form";
import { createClient } from "@/lib/supabase/server";

type SocialAccount = {
  id: string;
  platform_id: string;
  account_name: string;
  account_handle: string | null;
  is_active: boolean;
};

type SocialAccountsPageProps = {
  searchParams: Promise<{ error?: string; success?: string }>;
};

const errorMessages: Record<string, string> = {
  invalid_input: "入力内容を確認してください。",
  duplicate: "同じSNSとハンドルのアカウントは既に登録されています。",
  create_failed: "アカウントを登録できませんでした。",
  update_failed: "アカウントの状態を変更できませんでした。",
};

export default async function SocialAccountsPage({
  searchParams,
}: SocialAccountsPageProps) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: platformRows, error: platformError }, { data: accountRows, error: accountError }] =
    await Promise.all([
      supabase
        .from("social_platforms")
        .select("id, name, slug")
        .eq("is_active", true)
        .order("name"),
      supabase
        .from("social_accounts")
        .select("id, platform_id, account_name, account_handle, is_active")
        .eq("user_id", user.id)
        .order("created_at"),
    ]);

  const platforms = (platformRows ?? []) as PlatformOption[];
  const accounts = (accountRows ?? []) as SocialAccount[];
  const platformNames = new Map(
    platforms.map((platform) => [platform.id, platform.name]),
  );
  const { error, success } = await searchParams;
  const databaseError = platformError ?? accountError;

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8">
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold tracking-widest text-slate-500">
              ForNEXT
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              SNSアカウント管理
            </h1>
          </div>
          <Link
            className="text-sm font-semibold text-slate-700 hover:text-slate-950"
            href="/posts"
          >
            投稿管理へ戻る
          </Link>
        </header>

        {databaseError ? (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            DBを読み込めませんでした。SupabaseでマイグレーションSQLが実行済みか確認してください。
          </div>
        ) : null}

        {error ? (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {errorMessages[error] ?? "処理に失敗しました。"}
          </div>
        ) : null}

        {success ? (
          <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
            {success === "created"
              ? "SNSアカウントを登録しました。"
              : "SNSアカウントの状態を更新しました。"}
          </div>
        ) : null}

        <section className="mt-6 rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">
            アカウントを追加
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            同じSNSのアカウントを複数登録できます。
          </p>
          <div className="mt-6">
            <SocialAccountForm platforms={platforms} />
          </div>
        </section>

        <section className="mt-6 rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">
            登録済みアカウント
          </h2>

          {accounts.length === 0 ? (
            <p className="mt-6 rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-600">
              SNSアカウントはまだ登録されていません。
            </p>
          ) : (
            <ul className="mt-6 divide-y divide-slate-200">
              {accounts.map((account) => (
                <li
                  className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                  key={account.id}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                        {platformNames.get(account.platform_id) ?? "SNS"}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          account.is_active ? "text-emerald-700" : "text-slate-400"
                        }`}
                      >
                        {account.is_active ? "有効" : "無効"}
                      </span>
                    </div>
                    <p className="mt-2 font-semibold text-slate-900">
                      {account.account_name}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {account.account_handle ?? "ハンドル未登録"}
                    </p>
                  </div>

                  <form action={setSocialAccountActive}>
                    <input name="account_id" type="hidden" value={account.id} />
                    <input
                      name="is_active"
                      type="hidden"
                      value={String(!account.is_active)}
                    />
                    <button
                      className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                      type="submit"
                    >
                      {account.is_active ? "無効にする" : "有効にする"}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
