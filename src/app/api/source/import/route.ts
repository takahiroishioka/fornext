import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

const maxHtmlLength = 5 * 1024 * 1024;

function isAllowedNoteUrl(value: string) {
  try {
    const url = new URL(value);
    const isNoteHost =
      url.hostname === "note.com" || url.hostname.endsWith(".note.com");
    return url.protocol === "https:" && isNoteHost && url.pathname.includes("/n/");
  } catch {
    return false;
  }
}

function decodeHtmlEntities(value: string) {
  const namedEntities: Record<string, string> = {
    amp: "&",
    apos: "'",
    gt: ">",
    lt: "<",
    nbsp: " ",
    quot: '"',
  };

  return value.replace(
    /&(#\d+|#x[\da-f]+|[a-z]+);/gi,
    (entity, code: string) => {
      if (code.startsWith("#x")) {
        return String.fromCodePoint(Number.parseInt(code.slice(2), 16));
      }
      if (code.startsWith("#")) {
        return String.fromCodePoint(Number.parseInt(code.slice(1), 10));
      }
      return namedEntities[code.toLowerCase()] ?? entity;
    },
  );
}

function htmlToText(value: string) {
  return decodeHtmlEntities(
    value
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
      .replace(/<(?:br|hr)\s*\/?>/gi, "\n")
      .replace(/<\/(?:p|div|h[1-6]|li|blockquote|section)>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/\r/g, "")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
  );
}

function metaContent(html: string, property: string) {
  const escapedProperty = property.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const propertyFirst = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escapedProperty}["'][^>]+content=["']([^"']*)["'][^>]*>`,
    "i",
  );
  const contentFirst = new RegExp(
    `<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escapedProperty}["'][^>]*>`,
    "i",
  );
  const match = html.match(propertyFirst) ?? html.match(contentFirst);
  return match ? decodeHtmlEntities(match[1]).trim() : "";
}

function structuredArticle(html: string) {
  const scripts = html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );

  for (const match of scripts) {
    try {
      const parsed = JSON.parse(decodeHtmlEntities(match[1]));
      const candidates = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.["@graph"])
          ? parsed["@graph"]
          : [parsed];
      const article = candidates.find((item) => {
        const type = item?.["@type"];
        return type === "Article" || type === "BlogPosting" || type === "NewsArticle";
      });

      if (article) {
        return {
          title: typeof article.headline === "string" ? article.headline : "",
          content:
            typeof article.articleBody === "string" ? article.articleBody : "",
        };
      }
    } catch {
      // Continue with the remaining structured-data blocks.
    }
  }

  return { title: "", content: "" };
}

function articleBodyFromHtml(html: string) {
  const match = html.match(
    /<([a-z0-9]+)[^>]+itemprop=["']articleBody["'][^>]*>([\s\S]*?)<\/\1>/i,
  );
  return match ? htmlToText(match[2]) : "";
}

function noteBodyFromHtml(html: string) {
  const openingTag = /<div\b[^>]*\bdata-name=["']body["'][^>]*>/i.exec(html);
  if (!openingTag || openingTag.index === undefined) return "";

  const contentStart = openingTag.index + openingTag[0].length;
  const divTags = /<\/?div\b[^>]*>/gi;
  divTags.lastIndex = contentStart;
  let depth = 1;
  let match: RegExpExecArray | null;

  while ((match = divTags.exec(html))) {
    if (/^<\/div/i.test(match[0])) {
      depth -= 1;
      if (depth === 0) {
        return htmlToText(html.slice(contentStart, match.index));
      }
    } else {
      depth += 1;
    }
  }

  return "";
}

function longestContent(candidates: string[]) {
  return candidates
    .map((candidate) => htmlToText(candidate))
    .filter(Boolean)
    .sort((left, right) => right.length - left.length)[0] ?? "";
}

async function fetchNoteHtml(sourceUrl: string) {
  let currentUrl = sourceUrl;

  for (let redirectCount = 0; redirectCount < 4; redirectCount += 1) {
    if (!isAllowedNoteUrl(currentUrl)) {
      throw new Error("invalid_url");
    }

    const response = await fetch(currentUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; ForNEXT/1.0; +https://fornext-pied.vercel.app)",
      },
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error("fetch_failed");
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    if (!response.ok) {
      throw new Error("fetch_failed");
    }

    const contentLength = Number(response.headers.get("content-length") ?? 0);
    if (contentLength > maxHtmlLength) {
      throw new Error("content_too_large");
    }

    const html = await response.text();
    if (html.length > maxHtmlLength) {
      throw new Error("content_too_large");
    }

    return { html, resolvedUrl: currentUrl };
  }

  throw new Error("too_many_redirects");
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { url?: string } | null;
  const sourceUrl = body?.url?.trim() ?? "";

  if (!isAllowedNoteUrl(sourceUrl)) {
    return NextResponse.json({ error: "invalid_url" }, { status: 400 });
  }

  try {
    const { html, resolvedUrl } = await fetchNoteHtml(sourceUrl);
    const structured = structuredArticle(html);
    const title = structured.title || metaContent(html, "og:title");
    // note may expose a short summary in JSON-LD while keeping the complete
    // article in the page body. Compare every available source so the summary
    // cannot hide a longer article body.
    const content = longestContent([
      structured.content,
      noteBodyFromHtml(html),
      articleBodyFromHtml(html),
      metaContent(html, "description"),
    ]);

    if (!title) {
      return NextResponse.json({ error: "article_not_found" }, { status: 422 });
    }

    return NextResponse.json({
      content,
      resolvedUrl,
      title,
    });
  } catch (error) {
    const errorCode = error instanceof Error ? error.message : "fetch_failed";
    return NextResponse.json({ error: errorCode }, { status: 422 });
  }
}
