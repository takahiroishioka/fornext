"use client";

import { useState } from "react";

import { createPost } from "@/app/posts/actions";

export type PostAccountOption = {
  id: string;
  accountName: string;
  accountHandle: string | null;
  platformName: string;
};

export function PostForm({ accounts }: { accounts: PostAccountOption[] }) {
  const [selectedAccountIds, setSelectedAccountIds] = useState<Set<string>>(
    new Set(),
  );
  const [timezoneOffset] = useState(() => new Date().getTimezoneOffset());

  function toggleAccount(accountId: string) {
    setSelectedAccountIds((current) => {
      const next = new Set(current);
      if (next.has(accountId)) {
        next.delete(accountId);
      } else {
        next.add(accountId);
      }
      return next;
    });
  }

  return (
    <form action={createPost} className="space-y-6">
      <input name="timezone_offset" type="hidden" value={timezoneOffset} />

      <label className="block text-sm font-medium text-slate-700">
        投稿タイトル
        <input
          className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-slate-600"
          name="title"
          type="text"
          maxLength={200}
          required
        />
      </label>

      <label className="block text-sm font-medium text-slate-700">
        元コンテンツURL
        <input
          className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-slate-600"
          name="source_url"
          type="url"
          placeholder="https://note.com/..."
        />
      </label>

      <label className="block text-sm font-medium text-slate-700">
        元コンテンツ本文
        <textarea
          className="mt-2 min-h-48 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-slate-600"
          name="source_content"
          placeholder="noteの記事本文などを入力"
        />
      </label>

      <fieldset>
        <legend className="text-sm font-semibold text-slate-900">
          投稿先と本文
        </legend>
        <p className="mt-1 text-sm text-slate-600">
          投稿するSNSアカウントを選び、アカウントごとに本文と予定日時を設定してください。
        </p>

        <div className="mt-4 space-y-4">
          {accounts.map((account) => {
            const isSelected = selectedAccountIds.has(account.id);
            return (
              <div
                className={`rounded-xl border p-4 ${
                  isSelected
                    ? "border-slate-500 bg-slate-50"
                    : "border-slate-200 bg-white"
                }`}
                key={account.id}
              >
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    className="mt-1 size-4"
                    name="social_account_ids"
                    type="checkbox"
                    value={account.id}
                    checked={isSelected}
                    onChange={() => toggleAccount(account.id)}
                  />
                  <span>
                    <span className="font-semibold text-slate-900">
                      {account.platformName}・{account.accountName}
                    </span>
                    <span className="ml-2 text-sm text-slate-500">
                      {account.accountHandle ?? "ハンドル未登録"}
                    </span>
                  </span>
                </label>

                {isSelected ? (
                  <div className="mt-4 grid gap-4">
                    <label className="block text-sm font-medium text-slate-700">
                      投稿本文
                      <textarea
                        className="mt-2 min-h-32 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-slate-600"
                        name={`body_${account.id}`}
                      />
                    </label>
                    <label className="block text-sm font-medium text-slate-700">
                      投稿予定日時
                      <input
                        className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-slate-600 sm:max-w-sm"
                        name={`scheduled_at_${account.id}`}
                        type="datetime-local"
                      />
                    </label>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </fieldset>

      <button
        className="rounded-lg bg-slate-900 px-5 py-2.5 font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
        type="submit"
        disabled={selectedAccountIds.size === 0}
      >
        投稿を保存
      </button>
    </form>
  );
}
