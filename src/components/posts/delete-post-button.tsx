"use client";

import { deletePost } from "@/app/posts/actions";

export function DeletePostButton({ postId }: { postId: string }) {
  return (
    <form
      action={deletePost}
      onSubmit={(event) => {
        const confirmed = window.confirm(
          "この投稿企画とすべての投稿先を削除します。元に戻せません。削除しますか？",
        );

        if (!confirmed) {
          event.preventDefault();
        }
      }}
    >
      <input name="post_id" type="hidden" value={postId} />
      <button
        className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
        type="submit"
      >
        投稿を削除
      </button>
    </form>
  );
}
