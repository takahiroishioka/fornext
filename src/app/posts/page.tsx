import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/auth/logout-button";
import { createClient } from "@/lib/supabase/server";

export default async function PostsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between rounded-2xl bg-white p-6 shadow-sm">
          <div>
            <p className="text-sm font-semibold tracking-widest text-slate-500">ForNEXT</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">投稿管理</h1>
          </div>
          <LogoutButton />
        </header>
        <section className="mt-6 rounded-2xl bg-white p-8 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">ログインできました</h2>
          <p className="mt-2 text-sm text-slate-600">投稿管理機能は次のステップで実装します。</p>
        </section>
      </div>
    </main>
  );
}
