import Link from "next/link";
import { redirect } from "next/navigation";

import { LogoutButton } from "@/components/auth/logout-button";
import { createClient } from "@/lib/supabase/server";

export default async function PostsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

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
          <div className="flex items-center gap-3">
            <Link
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              href="/settings/social-accounts"
            >
              SNSアカウント設定
            </Link>
            <LogoutButton />
          </div>
        </header>

        <section className="mt-6 rounded-2xl bg-white p-8 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">
            投稿管理を準備中です
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            先に投稿先となるSNSアカウントを登録してください。
          </p>
        </section>
      </div>
    </main>
  );
}
