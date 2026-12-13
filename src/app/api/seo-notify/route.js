import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

const SITE_URL = "https://pmii-uinmalang.or.id";
const HOST = "pmii-uinmalang.or.id";
const INDEXNOW_KEY = "pmii-uinmalang-indexnow-2026";
const WEBSUB_HUB = "https://pubsubhubbub.appspot.com/";

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawSlug = typeof body?.slug === "string" ? body.slug.trim() : "";
    const slug = rawSlug.replace(/[^a-z0-9-]/gi, "");
    const articleUrl = slug
      ? `${SITE_URL}/berita/${encodeURIComponent(slug)}`
      : `${SITE_URL}/berita`;

    // Segarkan cache Next.js agar sitemap, RSS, dan halaman berita langsung terbaru
    revalidatePath("/sitemap.xml");
    revalidatePath("/rss.xml");
    revalidatePath("/berita");
    if (slug) {
      revalidatePath(`/berita/${slug}`);
    }

    const urlList = Array.from(
      new Set([articleUrl, `${SITE_URL}/berita`, `${SITE_URL}/sitemap.xml`])
    );

    const [websubRes, indexNowRes] = await Promise.allSettled([
      // 1. Notifikasi real-time ke WebSub Hub Google (PubSubHubbub) untuk /rss.xml
      fetch(WEBSUB_HUB, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          "hub.mode": "publish",
          "hub.url": `${SITE_URL}/rss.xml`,
        }).toString(),
      }),
      // 2. Notifikasi instan IndexNow (Bing, Yandex, DuckDuckGo, dsb.)
      fetch("https://api.indexnow.org/indexnow", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          host: HOST,
          key: INDEXNOW_KEY,
          keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`,
          urlList,
        }),
      }),
    ]);

    return NextResponse.json({
      ok: true,
      articleUrl,
      websubStatus:
        websubRes.status === "fulfilled" ? websubRes.value.status : "error",
      indexNowStatus:
        indexNowRes.status === "fulfilled" ? indexNowRes.value.status : "error",
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error?.message || "SEO notify failed" },
      { status: 500 }
    );
  }
}
