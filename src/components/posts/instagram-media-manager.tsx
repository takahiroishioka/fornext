"use client";

import { ChangeEvent, useState } from "react";

import { createClient } from "@/lib/supabase/client";

type MediaItem = {
  id: string;
  displayOrder: number;
  signedUrl: string;
  storagePath: string;
};

type InstagramMediaManagerProps = {
  accountLabel: string;
  destinationId: string;
  initialMedia: MediaItem[];
};

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const maxFileSize = 10 * 1024 * 1024;

function fileExtension(file: File) {
  if (file.type === "image/png") return "png";
  if (file.type === "image/webp") return "webp";
  return "jpg";
}

export function InstagramMediaManager({
  accountLabel,
  destinationId,
  initialMedia,
}: InstagramMediaManagerProps) {
  const [media, setMedia] = useState(initialMedia);
  const [activeSlot, setActiveSlot] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function uploadImage(
    event: ChangeEvent<HTMLInputElement>,
    displayOrder: number,
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    if (!allowedTypes.has(file.type) || file.size > maxFileSize) {
      setError("JPEG・PNG・WebP形式、10MB以下の画像を選択してください。");
      return;
    }

    setError("");
    setActiveSlot(displayOrder);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("ログイン状態を確認してください。");
      setActiveSlot(null);
      return;
    }

    const storagePath = `${user.id}/${destinationId}/${crypto.randomUUID()}.${fileExtension(file)}`;
    const { error: uploadError } = await supabase.storage
      .from("post-media")
      .upload(storagePath, file, { contentType: file.type, upsert: false });

    if (uploadError) {
      setError("画像をアップロードできませんでした。");
      setActiveSlot(null);
      return;
    }

    const { data: mediaRow, error: insertError } = await supabase
      .from("post_media")
      .insert({
        post_destination_id: destinationId,
        storage_path: storagePath,
        display_order: displayOrder,
        generation_status: "ready",
      })
      .select("id")
      .single();

    if (insertError || !mediaRow) {
      await supabase.storage.from("post-media").remove([storagePath]);
      setError("画像情報を保存できませんでした。");
      setActiveSlot(null);
      return;
    }

    const { data: signedData, error: signedError } = await supabase.storage
      .from("post-media")
      .createSignedUrl(storagePath, 3600);

    if (signedError) {
      setError("画像プレビューを作成できませんでした。");
      setActiveSlot(null);
      return;
    }

    setMedia((current) => [
      ...current,
      {
        id: mediaRow.id,
        displayOrder,
        signedUrl: signedData.signedUrl,
        storagePath,
      },
    ]);
    setActiveSlot(null);
  }

  async function deleteImage(item: MediaItem) {
    if (!window.confirm(`${item.displayOrder}枚目の画像を削除しますか？`)) {
      return;
    }

    setError("");
    setActiveSlot(item.displayOrder);
    const supabase = createClient();
    const { error: storageError } = await supabase.storage
      .from("post-media")
      .remove([item.storagePath]);

    if (storageError) {
      setError("Storageから画像を削除できませんでした。");
      setActiveSlot(null);
      return;
    }

    const { error: databaseError } = await supabase
      .from("post_media")
      .delete()
      .eq("id", item.id)
      .eq("post_destination_id", destinationId);

    if (databaseError) {
      setError("画像情報を削除できませんでした。");
      setActiveSlot(null);
      return;
    }

    setMedia((current) => current.filter((mediaItem) => mediaItem.id !== item.id));
    setActiveSlot(null);
  }

  return (
    <section className="mt-6 rounded-2xl bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Instagram画像9枚
          </h2>
          <p className="mt-1 text-sm text-slate-600">{accountLabel}</p>
        </div>
        <span className="text-sm font-semibold text-slate-500">
          {media.length} / 9枚
        </span>
      </div>

      <p className="mt-4 text-sm text-slate-600">
        各スロットがInstagramカルーセルの表示順です。JPEG・PNG・WebP、1枚10MBまで登録できます。
      </p>

      {error ? (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
        {Array.from({ length: 9 }, (_, index) => index + 1).map((displayOrder) => {
          const item = media.find(
            (mediaItem) => mediaItem.displayOrder === displayOrder,
          );
          const isLoading = activeSlot === displayOrder;

          return (
            <div
              className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
              key={displayOrder}
            >
              <div className="flex aspect-square items-center justify-center">
                {item ? (
                  <div
                    aria-label={`${displayOrder}枚目の画像`}
                    className="size-full bg-cover bg-center"
                    role="img"
                    style={{ backgroundImage: `url(${item.signedUrl})` }}
                  />
                ) : (
                  <span className="text-sm font-semibold text-slate-400">
                    {isLoading ? "処理中..." : `${displayOrder}枚目`}
                  </span>
                )}
              </div>

              <div className="border-t border-slate-200 bg-white p-3">
                {item ? (
                  <button
                    className="w-full text-sm font-semibold text-red-700 hover:underline disabled:opacity-50"
                    type="button"
                    disabled={isLoading}
                    onClick={() => deleteImage(item)}
                  >
                    削除
                  </button>
                ) : (
                  <label className="block cursor-pointer text-center text-sm font-semibold text-blue-700 hover:underline">
                    {isLoading ? "アップロード中" : "画像を選択"}
                    <input
                      className="sr-only"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={isLoading}
                      onChange={(event) => uploadImage(event, displayOrder)}
                    />
                  </label>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <p className="mt-4 text-xs text-slate-500">
        AIによる9枚一括生成は次の段階で追加します。
      </p>
    </section>
  );
}
