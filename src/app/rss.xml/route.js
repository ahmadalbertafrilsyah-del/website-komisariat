import { db } from "@/lib/firebase";
import { collection, getDocs } from "firebase/firestore";

export const revalidate = 60;

const BASE_URL = "https://pmii-uinmalang.or.id";
const WEBSUB_HUB = "https://pubsubhubbub.appspot.com/";

const createSlug = (title = "") =>
  String(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");

const escapeXml = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const stripHtml = (html = "") =>
  String(html)
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

const toDate = (value) => {
  if (!value) return new Date(0);
  if (typeof value.toDate === "function") return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === "object" && Number.isFinite(value.seconds)) {
    return new Date(value.seconds * 1000);
  }
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? parsed : new Date(0);
};

export async function GET() {
  const snapshot = await getDocs(collection(db, "berita"));
  const articles = [];

  for (const docSnap of snapshot.docs) {
    const data = docSnap.data();
    const title = typeof data.title === "string" ? data.title.trim() : "";
    if (!title) continue;
    if (String(data.status || "").toLowerCase() === "draft") continue;

    const slug = createSlug(title) || docSnap.id;
    const pubDate = toDate(data.createdAt || data.updatedAt);
    const plain = stripHtml(data.excerpt || data.content || title);
    const description =
      plain.length > 280 ? `${plain.slice(0, 277).replace(/\s+\S*$/, "")}...` : plain;

    articles.push({
      id: docSnap.id,
      title,
      link: `${BASE_URL}/berita/${encodeURIComponent(slug)}`,
      description,
      author: data.penulis || "Tim Redaksi PMII Sunan Ampel Malang",
      category: data.kategori || data.category || "Berita Utama",
      imageUrl: typeof data.imageUrl === "string" && data.imageUrl.startsWith("http") ? data.imageUrl : null,
      pubDate,
    });
  }

  articles.sort((a, b) => b.pubDate.getTime() - a.pubDate.getTime());
  const latest = articles.slice(0, 50);

  const itemsXml = latest
    .map((item) => {
      const enclosure = item.imageUrl
        ? `\n      <enclosure url="${escapeXml(item.imageUrl)}" length="0" type="image/jpeg" />`
        : "";
      return `    <item>
      <title>${escapeXml(item.title)}</title>
      <link>${escapeXml(item.link)}</link>
      <guid isPermaLink="true">${escapeXml(item.link)}</guid>
      <description>${escapeXml(item.description)}</description>
      <category>${escapeXml(item.category)}</category>
      <dc:creator>${escapeXml(item.author)}</dc:creator>
      <pubDate>${item.pubDate.toUTCString()}</pubDate>${enclosure}
    </item>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>Wara Pergerakan — PK. PMII Sunan Ampel Malang</title>
    <link>${BASE_URL}/berita</link>
    <description>Portal Berita, Opini Kader, dan Kajian Intelektual PK. PMII Sunan Ampel UIN Malang</description>
    <language>id-ID</language>
    <atom:link href="${BASE_URL}/rss.xml" rel="self" type="application/rss+xml" />
    <atom:link href="${WEBSUB_HUB}" rel="hub" />
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${itemsXml}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
    },
  });
}
