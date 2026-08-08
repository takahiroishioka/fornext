import Link from "next/link";

import { StatusBadge } from "@/components/posts/status-badge";

export type PostListItem = {
  id: string;
  title: string;
  sourceUrl: string | null;
  createdAt: string;
  destinations: Array<{
    id: string;
    accountName: string;
    platformName: string;
    sequenceNo: number;
    scheduledAt: string | null;
    publishedAt: string | null;
    status: string;
  }>;
};

function formatDate(value: string | null) {
  if (!value) {
    return "日時未設定";
  }

  return new Intl.DateTimeFormat("ja-JP", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Tokyo",
  }).format(new Date(value));
}

export function PostList({ posts }: { posts: PostListItem[] }) {
  if (posts.length === 0) {
    return (
      <p className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-600">
        投稿はまだありません。
      </p>
    );
  }

  return (
    <ul className="space-y-4">
      {posts.map((post) => (
        <li className="rounded-xl border border-slate-200 p-5" key={post.id}>
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-semibold text-slate-900">{post.title}</h2>
            {post.sourceUrl ? (
              <a
                className="mt-1 block truncate text-sm text-blue-700 hover:underline"
                href={post.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                {post.sourceUrl}
              </a>
            ) : null}
            </div>
            <Link
              className="shrink-0 text-sm font-semibold text-blue-700 hover:underline"
              href={`/posts/${post.id}/edit`}
            >
              編集
            </Link>
          </div>

          <ul className="mt-4 divide-y divide-slate-100">
            {post.destinations.map((destination) => (
              <li
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                key={destination.id}
              >
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    {destination.platformName}・{destination.accountName}
                    {destination.sequenceNo > 1
                      ? `・投稿${destination.sequenceNo}`
                      : ""}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatDate(
                      destination.publishedAt ?? destination.scheduledAt,
                    )}
                  </p>
                </div>
                <StatusBadge status={destination.status} />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
