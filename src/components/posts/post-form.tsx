"use client";

import { useState } from "react";

import { createPost, updatePost } from "@/app/posts/actions";

export type PostAccountOption = {
  id: string;
  accountName: string;
  accountHandle: string | null;
  platformName: string;
};

export type PostFormInitialValue = {
  id: string;
  title: string;
  sourceUrl: string | null;
  sourceContent: string;
  destinations: Array<{
    socialAccountId: string;
    sequenceNo: number;
    body: string;
    scheduledAtLocal: string;
    sections: string[];
  }>;
};

type PostFormProps = {
  accounts: PostAccountOption[];
  initialValue?: PostFormInitialValue;
};

function destinationKey(accountId: string, sequenceNo: number) {
  return `${accountId}:${sequenceNo}`;
}

function formatSectionList(sections: string[]) {
  return Array.from({ length: 9 }, (_, index) =>
    `${index + 1}枚目：${(sections[index] ?? "").replace(/\s+/g, " ").trim()}`,
  ).join("\n");
}

function parseSectionList(value: string) {
  const lines = value.split(/\r?\n/);
  return Array.from({ length: 9 }, (_, index) =>
    (lines[index] ?? "")
      .replace(/^\s*\d+\s*枚目\s*[：:]\s*/, "")
      .replace(/^\s*\d+\s*[.．、:：)]\s*/, "")
      .trim(),
  );
}

export function PostForm({ accounts, initialValue }: PostFormProps) {
  const initialAccountIds = initialValue?.destinations.map(
    (destination) => destination.socialAccountId,
  );
  const [selectedAccountIds, setSelectedAccountIds] = useState<Set<string>>(
    new Set(initialAccountIds ?? []),
  );
  const [timezoneOffset] = useState(() => new Date().getTimezoneOffset());
  const [sourceUrl, setSourceUrl] = useState(initialValue?.sourceUrl ?? "");
  const [title, setTitle] = useState(initialValue?.title ?? "");
  const [sourceContent, setSourceContent] = useState(
    initialValue?.sourceContent ?? "",
  );
  const [isSourceLoaded, setIsSourceLoaded] = useState(Boolean(initialValue));
  const [isLoadingSource, setIsLoadingSource] = useState(false);
  const [sourceError, setSourceError] = useState("");
  const [bodyByAccountId, setBodyByAccountId] = useState<Record<string, string>>(
    Object.fromEntries(
      initialValue?.destinations.map((destination) => [
        destinationKey(destination.socialAccountId, destination.sequenceNo),
        destination.body,
      ]) ?? [],
    ),
  );
  const [sectionsByAccountId, setSectionsByAccountId] = useState<
    Record<string, string[]>
  >(
    Object.fromEntries(
      initialValue?.destinations
        .filter((destination) => destination.sections.length > 0)
        .map((destination) => [
          destination.socialAccountId,
          destination.sections,
        ]) ?? [],
    ),
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState("");
  const [copiedAccountId, setCopiedAccountId] = useState<string | null>(null);
  const formAction = initialValue ? updatePost : createPost;
  const hasSelectedInstagram = accounts.some(
    (account) =>
      selectedAccountIds.has(account.id) &&
      account.platformName.toLowerCase() === "instagram",
  );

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

  async function importSource() {
    setSourceError("");
    setIsLoadingSource(true);

    try {
      const response = await fetch("/api/source/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: sourceUrl }),
      });
      const result = (await response.json()) as {
        content?: string;
        error?: string;
        resolvedUrl?: string;
        title?: string;
      };

      if (!response.ok || !result.title) {
        setSourceError(
          result.error === "invalid_url"
            ? "公開されているnote記事のURLを入力してください。"
            : "記事を読み込めませんでした。手動入力へ切り替えることもできます。",
        );
        return;
      }

      setSourceUrl(result.resolvedUrl ?? sourceUrl);
      setTitle(result.title);
      setSourceContent(result.content ?? "");
      setIsSourceLoaded(true);
    } catch {
      setSourceError("記事を読み込めませんでした。通信状態を確認してください。");
    } finally {
      setIsLoadingSource(false);
    }
  }

  async function generatePosts() {
    setGenerationError("");
    setIsGenerating(true);

    const selectedAccounts = accounts.filter((account) =>
      selectedAccountIds.has(account.id),
    );

    try {
      const response = await fetch("/api/posts/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          sourceContent,
          platforms: selectedAccounts.map((account) => account.platformName),
        }),
      });
      const result = (await response.json()) as {
        bodies?: {
          instagram_caption: string;
          instagram_sections: string[];
          x_posts: string[];
        };
        error?: string;
      };

      if (!response.ok || !result.bodies) {
        setGenerationError(
          result.error === "api_key_missing"
            ? "OpenAI APIキーが設定されていません。"
            : "投稿文を生成できませんでした。もう一度お試しください。",
        );
        return;
      }

      setBodyByAccountId((current) => {
        const next = { ...current };
        for (const account of selectedAccounts) {
          const platform = account.platformName.toLowerCase();
          if (platform === "x") {
            result.bodies?.x_posts.forEach((post, index) => {
              next[destinationKey(account.id, index + 1)] = post;
            });
          }
          if (platform === "instagram") {
            next[destinationKey(account.id, 1)] =
              result.bodies?.instagram_caption ?? "";
          }
        }
        return next;
      });
      setSectionsByAccountId((current) => {
        const next = { ...current };
        for (const account of selectedAccounts) {
          if (account.platformName.toLowerCase() === "instagram") {
            next[account.id] = result.bodies?.instagram_sections ?? [];
          }
        }
        return next;
      });
    } catch {
      setGenerationError("投稿文を生成できませんでした。通信状態を確認してください。");
    } finally {
      setIsGenerating(false);
    }
  }

  async function copySections(accountId: string) {
    await navigator.clipboard.writeText(
      formatSectionList(sectionsByAccountId[accountId] ?? []),
    );
    setCopiedAccountId(accountId);
    window.setTimeout(() => setCopiedAccountId(null), 2000);
  }

  return (
    <form action={formAction} className="space-y-6">
      <input name="timezone_offset" type="hidden" value={timezoneOffset} />
      {initialValue ? (
        <input name="post_id" type="hidden" value={initialValue.id} />
      ) : null}

      <label className="block text-sm font-medium text-slate-700">
        note記事URL
        <input
          className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-slate-600"
          name="source_url"
          type="url"
          placeholder="https://note.com/..."
          value={sourceUrl}
          onChange={(event) => {
            setSourceUrl(event.target.value);
            if (!initialValue) setIsSourceLoaded(false);
          }}
          required={!initialValue}
        />
      </label>

      {!initialValue && !isSourceLoaded ? (
        <div>
          <button
            className="rounded-lg bg-blue-700 px-5 py-2.5 font-semibold text-white hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
            type="button"
            disabled={!sourceUrl || isLoadingSource}
            onClick={importSource}
          >
            {isLoadingSource ? "記事を読み込み中..." : "記事を読み込む"}
          </button>

          {sourceError ? (
            <div className="mt-4 rounded-lg bg-red-50 p-4 text-sm text-red-700">
              <p>{sourceError}</p>
              <button
                className="mt-3 font-semibold underline"
                type="button"
                onClick={() => setIsSourceLoaded(true)}
              >
                手動入力へ切り替える
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {isSourceLoaded ? (
        <>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
            {initialValue ? "登録済みの記事情報" : "note記事を読み込みました。内容を確認してください。"}
          </div>

          <details open={Boolean(initialValue)}>
            <summary className="cursor-pointer text-sm font-semibold text-slate-700">
              取得した記事情報を確認・編集
            </summary>
            <div className="mt-4 space-y-5">
              <label className="block text-sm font-medium text-slate-700">
                投稿タイトル
                <input
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-slate-600"
                  name="title"
                  type="text"
                  maxLength={200}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  required
                />
              </label>

              <label className="block text-sm font-medium text-slate-700">
                元コンテンツ本文
                <textarea
                  className="mt-2 min-h-48 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-slate-600"
                  name="source_content"
                  placeholder="noteの記事本文などを入力"
                  value={sourceContent}
                  onChange={(event) => setSourceContent(event.target.value)}
                />
              </label>
            </div>
          </details>
        </>
      ) : null}

      {isSourceLoaded ? <fieldset>
        <legend className="text-sm font-semibold text-slate-900">
          投稿先と本文
        </legend>
        <p className="mt-1 text-sm text-slate-600">
          投稿するSNSアカウントを選び、アカウントごとに本文と予定日時を設定してください。
        </p>

        <div className="mt-4">
          <button
            className="rounded-lg bg-violet-700 px-5 py-2.5 font-semibold text-white hover:bg-violet-600 disabled:cursor-not-allowed disabled:opacity-50"
            type="button"
            disabled={
              selectedAccountIds.size === 0 ||
              !sourceContent.trim() ||
              isGenerating
            }
            onClick={generatePosts}
          >
            {isGenerating ? "AIで投稿文を生成中..." : "AIで投稿文を生成"}
          </button>
          {generationError ? (
            <p className="mt-2 text-sm text-red-700">{generationError}</p>
          ) : null}
        </div>

        <div className="mt-4 space-y-4">
          {accounts.map((account) => {
            const isSelected = selectedAccountIds.has(account.id);
            const platform = account.platformName.toLowerCase();
            const destinationCount = platform === "x" ? 3 : 1;
            const sections = sectionsByAccountId[account.id] ??
              Array.from({ length: 9 }, () => "");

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
                    {Array.from({ length: destinationCount }, (_, index) => {
                      const sequenceNo = index + 1;
                      const key = destinationKey(account.id, sequenceNo);
                      const initialDestination = initialValue?.destinations.find(
                        (destination) =>
                          destination.socialAccountId === account.id &&
                          destination.sequenceNo === sequenceNo,
                      );

                      return (
                        <div className="rounded-lg border border-slate-200 bg-white p-4" key={key}>
                          <p className="font-semibold text-slate-800">
                            {platform === "x"
                              ? `X投稿 ${sequenceNo}`
                              : "Instagramキャプション"}
                          </p>
                          <label className="mt-3 block text-sm font-medium text-slate-700">
                            投稿本文
                            <textarea
                              className="mt-2 min-h-32 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-slate-600"
                              name={`body_${account.id}_${sequenceNo}`}
                              value={bodyByAccountId[key] ?? ""}
                              onChange={(event) =>
                                setBodyByAccountId((current) => ({
                                  ...current,
                                  [key]: event.target.value,
                                }))
                              }
                            />
                          </label>
                          <label className="mt-3 block text-sm font-medium text-slate-700">
                            投稿予定日時
                            <input
                              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-slate-600 sm:max-w-sm"
                              name={`scheduled_at_${account.id}_${sequenceNo}`}
                              type="datetime-local"
                              defaultValue={initialDestination?.scheduledAtLocal ?? ""}
                            />
                          </label>
                        </div>
                      );
                    })}
                    {platform === "instagram" ? (
                      <div className="rounded-lg border border-violet-200 bg-violet-50 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="font-semibold text-violet-950">
                            画像9枚の構成案
                          </p>
                          <button
                            className="rounded-lg border border-violet-300 bg-white px-3 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-100"
                            type="button"
                            onClick={() => copySections(account.id)}
                          >
                            {copiedAccountId === account.id
                              ? "コピーしました"
                              : "箇条書きをコピー"}
                          </button>
                        </div>
                        <textarea
                          className="mt-3 min-h-72 w-full rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm leading-7 text-slate-900 outline-none focus:border-violet-500"
                          aria-label="Instagram画像9枚の構成案"
                          value={formatSectionList(sections)}
                          onChange={(event) =>
                            setSectionsByAccountId((current) => ({
                              ...current,
                              [account.id]: parseSectionList(event.target.value),
                            }))
                          }
                        />
                        {sections.map((section, index) => (
                          <input
                            name={`section_${account.id}_${index + 1}`}
                            type="hidden"
                            value={section}
                            key={index}
                          />
                        ))}
                      </div>
                    ) : null}
                    {!initialValue &&
                    account.platformName.toLowerCase() === "instagram" ? (
                      <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-700">
                        投稿を保存すると次の画面に移動し、Instagram用画像9枚を設定できます。
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </fieldset> : null}

      {isSourceLoaded ? <button
        className="rounded-lg bg-slate-900 px-5 py-2.5 font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
        type="submit"
        disabled={selectedAccountIds.size === 0}
      >
        {initialValue
          ? "変更を保存"
          : hasSelectedInstagram
            ? "保存して画像9枚を設定"
            : "投稿を保存"}
      </button> : null}
    </form>
  );
}
