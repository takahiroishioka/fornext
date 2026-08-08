# ForNEXT Codex引き継ぎ

## 概要

ForNEXTは自分用のSNS運用・マーケティング管理Webアプリです。noteなどの元コンテンツからX・Instagram向け投稿を作成し、予約・公開結果・分析を管理します。現在はMVPを段階的に実装しています。

## 技術構成

- Next.js 16.2.10 / TypeScript / App Router
- Tailwind CSS 4 / Supabase / Vercel予定
- `src` 使用、import aliasは `@/*`、ESLint有効

## 完了済み

- Next.js初期化、依存関係インストール
- ESLint・本番ビルド成功
- `@supabase/supabase-js` と `@supabase/ssr` を追加
- メール＋パスワードのログイン画面
- ログアウト
- CookieベースSSRセッション
- Next.js 16の `src/proxy.ts` によるセッション更新とルート保護
- 未ログイン時は `/login`、ログイン後は `/posts`
- `.env.local` にSupabase接続情報を設定済み

未確認は、実際のSupabaseユーザーによるログイン成功です。DB、RLS、投稿機能、画像管理は未実装です。

## 認証方針

- 自分専用のメール＋パスワード認証
- アプリ内に新規登録画面を作らない
- Supabase管理画面で自分用ユーザーを作成
- 一般ユーザーの新規登録を無効化
- 全業務テーブルでRLSを有効化

環境変数名は以下です。実値はGitやこの文書へ記載しません。

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

## 主な実装ファイル

```text
src/app/login/page.tsx
src/app/posts/page.tsx
src/components/auth/logout-button.tsx
src/lib/supabase/client.ts
src/lib/supabase/server.ts
src/lib/supabase/proxy.ts
src/proxy.ts
```

## MVPのDB方針

SNS・画像・指標が増えても列追加ではなく行追加で拡張できる正規化構造にします。

- `posts`: 投稿企画。`user_id` は `auth.users.id` を参照
- `social_platforms`: X、InstagramなどのSNSマスタ
- `post_destinations`: SNS別本文、状態、予定日時、外部投稿ID、公開日時、エラー
- `post_media`: 画像のStorageパスと表示順
- `post_metrics`: 将来追加。MVPでは作らない

投稿ステータスは `draft / scheduled / publishing / published / failed`。

想定制約：

- `post_destinations`: `unique(post_id, platform_id)`
- `post_media`: `unique(post_id, display_order)`
- `posts.user_id = auth.uid()` を基準にRLSを設定
- 子テーブルは親の `posts` を通して所有者を検証

## 次の作業

1. `npm run dev` で起動
2. `/login` からログインし `/posts` へ遷移するか確認
3. 認証成功後、DBマイグレーション案をユーザーへ提示
4. ユーザー確認後にテーブル、制約、RLSを実装

## 制約

- 最初から全機能を実装しない
- 変更前に対象ファイルと内容を説明する
- 不要なライブラリを追加しない
- 複雑な抽象化を避ける
- SNS別の列、固定画像列、固定指標列を増やさない
- service role keyをブラウザへ公開しない
- `.env.local` をGitへコミットしない
- `npm audit fix --force` を安易に実行しない

## 検証コマンド

```powershell
npm install
npm run lint
npm run build
npm run dev
```

## 別PCのCodexへの依頼文

> `CODEX_HANDOFF.md` を最初にすべて読み、現在のコードと `package.json` を確認してください。変更前に変更対象と内容を説明してください。まず認証の動作確認から続け、確認なしにDBや投稿画面の実装へ進まないでください。
