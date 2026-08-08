import { createSocialAccount } from "@/app/settings/social-accounts/actions";

export type PlatformOption = {
  id: string;
  name: string;
  slug: string;
};

type SocialAccountFormProps = {
  platforms: PlatformOption[];
};

export function SocialAccountForm({ platforms }: SocialAccountFormProps) {
  return (
    <form action={createSocialAccount} className="grid gap-5 md:grid-cols-2">
      <label className="block text-sm font-medium text-slate-700">
        SNS
        <select
          className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-slate-600"
          name="platform_id"
          required
          defaultValue=""
        >
          <option value="" disabled>
            SNSを選択
          </option>
          {platforms.map((platform) => (
            <option key={platform.id} value={platform.id}>
              {platform.name}
            </option>
          ))}
        </select>
      </label>

      <label className="block text-sm font-medium text-slate-700">
        管理用アカウント名
        <input
          className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-slate-600"
          name="account_name"
          type="text"
          maxLength={100}
          placeholder="例：メインアカウント"
          required
        />
      </label>

      <label className="block text-sm font-medium text-slate-700 md:col-span-2">
        アカウントハンドル
        <input
          className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-slate-600"
          name="account_handle"
          type="text"
          placeholder="例：@fornext"
        />
      </label>

      <div className="md:col-span-2">
        <button
          className="rounded-lg bg-slate-900 px-5 py-2.5 font-semibold text-white transition hover:bg-slate-700 disabled:opacity-60"
          type="submit"
          disabled={platforms.length === 0}
        >
          アカウントを登録
        </button>
      </div>
    </form>
  );
}
