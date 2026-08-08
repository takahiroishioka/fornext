import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

const allowedPlatforms = new Set(["x", "instagram"]);
const maxSourceLength = 60_000;

type GenerationRequest = {
  platforms?: string[];
  sourceContent?: string;
  title?: string;
};

type GeneratedPosts = {
  instagram_caption: string;
  instagram_sections: string[];
  x_posts: string[];
};

function extractOutputText(response: unknown) {
  if (!response || typeof response !== "object" || !("output" in response)) {
    return "";
  }

  const output = (response as { output?: unknown }).output;
  if (!Array.isArray(output)) return "";

  for (const item of output) {
    if (!item || typeof item !== "object" || !("content" in item)) continue;
    const content = (item as { content?: unknown }).content;
    if (!Array.isArray(content)) continue;

    for (const part of content) {
      if (
        part &&
        typeof part === "object" &&
        "type" in part &&
        part.type === "output_text" &&
        "text" in part &&
        typeof part.text === "string"
      ) {
        return part.text;
      }
    }
  }

  return "";
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "api_key_missing" }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as GenerationRequest | null;
  const title = body?.title?.trim() ?? "";
  const sourceContent = body?.sourceContent?.trim() ?? "";
  const platforms = [
    ...new Set(
      (body?.platforms ?? []).map((platform) => platform.toLowerCase()),
    ),
  ].filter((platform) => allowedPlatforms.has(platform));

  if (
    !title ||
    !sourceContent ||
    sourceContent.length > maxSourceLength ||
    platforms.length === 0
  ) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const prompt = `以下のnote記事をもとにSNS投稿文を作成してください。

対象SNS: ${platforms.join(", ")}
記事タイトル: ${title}
記事本文:
${sourceContent}

要件:
- 記事にない事実を追加しない
- 筆者本人が自然に話す日本語にする
- Xは切り口の異なる独立した投稿を3本作り、各280文字以内にする
- Xの3本は単なる分割ではなく、それぞれ単独で読める内容にする
- Instagramのキャプションは読みやすく改行し、記事への興味を促す。過剰な絵文字やハッシュタグは避ける
- Instagramの9枚構成案は、画像制作をそのまま依頼できる詳細な指示書にする
- 各項目には、その画像の役割、見出し、サブ見出し、画像内に掲載する文章を具体的に含める
- 1枚目は表紙としてタイトルとサブタイトル、2〜8枚目は記事内容の展開、9枚目はまとめにする
- instagram_sectionsの各要素には「1枚目」などの番号を含めない
- 対象外SNSの値は空文字にする`;

  try {
    const openAiResponse = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.OPENAI_TEXT_MODEL ?? "gpt-4o-mini",
        input: prompt,
        text: {
          format: {
            type: "json_schema",
            name: "social_post_drafts",
            strict: true,
            schema: {
              type: "object",
              properties: {
                x_posts: {
                  type: "array",
                  items: { type: "string" },
                  minItems: 3,
                  maxItems: 3,
                },
                instagram_caption: { type: "string" },
                instagram_sections: {
                  type: "array",
                  items: { type: "string" },
                  minItems: 9,
                  maxItems: 9,
                },
              },
              required: [
                "x_posts",
                "instagram_caption",
                "instagram_sections",
              ],
              additionalProperties: false,
            },
          },
        },
      }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!openAiResponse.ok) {
      return NextResponse.json({ error: "generation_failed" }, { status: 502 });
    }

    const responseBody = (await openAiResponse.json()) as unknown;
    const outputText = extractOutputText(responseBody);
    const generated = JSON.parse(outputText) as GeneratedPosts;

    if (
      !Array.isArray(generated.x_posts) ||
      generated.x_posts.length !== 3 ||
      generated.x_posts.some((post) => typeof post !== "string") ||
      typeof generated.instagram_caption !== "string" ||
      !Array.isArray(generated.instagram_sections) ||
      generated.instagram_sections.length !== 9 ||
      generated.instagram_sections.some((section) => typeof section !== "string")
    ) {
      throw new Error("invalid_generation");
    }

    return NextResponse.json({ bodies: generated });
  } catch {
    return NextResponse.json({ error: "generation_failed" }, { status: 502 });
  }
}
