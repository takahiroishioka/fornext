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
  instagram_body: string;
  x_body: string;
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
- Xは要点と興味を引く導入を含め、280文字以内にする
- Instagramは読みやすく改行し、記事への興味を促す。過剰な絵文字やハッシュタグは避ける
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
                x_body: { type: "string" },
                instagram_body: { type: "string" },
              },
              required: ["x_body", "instagram_body"],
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
      typeof generated.x_body !== "string" ||
      typeof generated.instagram_body !== "string"
    ) {
      throw new Error("invalid_generation");
    }

    return NextResponse.json({ bodies: generated });
  } catch {
    return NextResponse.json({ error: "generation_failed" }, { status: 502 });
  }
}
