type LoginPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <section className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-sm">
        <div className="mb-8">
          <p className="text-sm font-semibold tracking-widest text-slate-500">
            ForNEXT
          </p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">ログイン</h1>
          <p className="mt-2 text-sm text-slate-600">
            SNS運用・マーケティング管理
          </p>
        </div>

        <form action="/auth/login" className="space-y-5" method="post">
          <label className="block text-sm font-medium text-slate-700">
            メールアドレス
            <input
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-slate-600"
              name="email"
              type="email"
              autoComplete="email"
              required
            />
          </label>

          <label className="block text-sm font-medium text-slate-700">
            パスワード
            <input
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-slate-600"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>

          {error ? (
            <p className="text-sm text-red-600" role="alert">
              メールアドレスまたはパスワードを確認してください。
              <span className="mt-1 block font-mono text-xs">
                Error code: {error}
              </span>
            </p>
          ) : null}

          <button
            className="w-full rounded-lg bg-slate-900 px-4 py-2.5 font-semibold text-white transition hover:bg-slate-700"
            type="submit"
          >
            ログイン
          </button>
        </form>
      </section>
    </main>
  );
}
