"use client";
import React, { useState, useEffect, useRef } from "react";
import {
  Globe,
  Mail,
  MapPin,
  BookOpen,
  Calendar,
  Clock,
  User,
  FileText,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  QrCode,
} from "lucide-react";
import { drawQrToCanvas, generateQrSvgDataUrl } from "@/lib/qrCode";

// Dimensi A4 standar (21 x 29.7 cm pada 96 DPI)
const A4_WIDTH_PX = 794;
const A4_HEIGHT_PX = 1123;

const SITE_URL = "https://pmii-uinmalang.or.id";

const FONT_SERIF_FORMAL = "'Georgia', 'Times New Roman', Times, serif";
const FONT_SANS_FORMAL = "'Geist', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif";

const InstagramIcon = ({ size = 12 }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
  </svg>
);

// Helper membuat slug URL artikel
export const createArticleSlug = (title) => {
  if (!title) return "";
  return String(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
};

// Helper memecah HTML artikel menjadi blok paragraf & subjudul yang bersih
export function parseArticleBlocksForNewspaper(htmlContent = "") {
  if (!htmlContent) return [];

  const cleaned = String(htmlContent)
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&mdash;/gi, "—")
    .replace(/&ndash;/gi, "–")
    .replace(/[\u00AD\u200B-\u200D\uFEFF]/g, "");

  const blockRegex = /<(h1|h2|h3|h4|blockquote|p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  const blocks = [];
  let match;

  while ((match = blockRegex.exec(cleaned)) !== null) {
    const tag = match[1].toLowerCase();
    const rawInner = match[2]
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (!rawInner) continue;

    if (tag === "h1" || tag === "h2" || tag === "h3" || tag === "h4") {
      blocks.push({ type: "heading", text: rawInner });
    } else if (tag === "blockquote") {
      blocks.push({ type: "quote", text: rawInner });
    } else if (tag === "li") {
      blocks.push({ type: "bullet", text: rawInner });
    } else {
      blocks.push({ type: "paragraph", text: rawInner });
    }
  }

  if (blocks.length === 0) {
    const plain = cleaned
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .trim();
    plain
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((p) => blocks.push({ type: "paragraph", text: p }));
  }

  return blocks;
}

// Format tanggal lengkap formal (Contoh: Selasa, 21 Juli 2026)
export function formatNewspaperFullDate(dateInput) {
  if (!dateInput) return "Edisi Terbaru";
  const d = dateInput?.toDate ? dateInput.toDate() : new Date(dateInput);
  if (!Number.isFinite(d.getTime())) return String(dateInput);
  return d.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Format tanggal ringkas di dateline (Contoh: 21 Juli 2026)
export function formatDatelineDate(dateInput) {
  if (!dateInput) return "";
  const d = dateInput?.toDate ? dateInput.toDate() : new Date(dateInput);
  if (!Number.isFinite(d.getTime())) return String(dateInput);
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Warna tema rubrik khas PMII
export function getRubrikTheme(kategori = "Berita Utama") {
  switch (kategori) {
    case "Opini Kader":
      return {
        badgeBg: "#065f46",
        accentColor: "#047857",
        lightBg: "#f0fdf4",
        borderColor: "#bbf7d0",
        label: "OPINI & GAGASAN KADER",
      };
    case "Kajian & Artikel":
      return {
        badgeBg: "#3730a3",
        accentColor: "#4338ca",
        lightBg: "#eef2ff",
        borderColor: "#c7d2fe",
        label: "KAJIAN & INTELEKTUAL",
      };
    case "Pengumuman":
      return {
        badgeBg: "#92400e",
        accentColor: "#b45309",
        lightBg: "#fffbeb",
        borderColor: "#fde68a",
        label: "MAKLUMAT KOMISARIAT",
      };
    default:
      return {
        badgeBg: "#0b2559",
        accentColor: "#1e3a8a",
        lightBg: "#f0f5ff",
        borderColor: "#bfdbfe",
        label: "LAPORAN & BERITA UTAMA",
      };
  }
}

/**
 * ============================================================================
 * 1. KOMPONEN LEMBAR E-KORAN PMII (MODE DOKUMEN PDF — TATA LETAK TETAP)
 * ============================================================================
 * Menggunakan ukuran lembar koran cetak tetap (920px, 3 Kolom) di dalam
 * penampil bergaya PDF (PDF Viewer Mode) yang otomatis menyesuaikan skala layar
 * (auto-scale fit-to-page) di HP maupun Laptop sehingga tata letak E-Koran
 * TIDAK PERNAH BERUBAH atau rusak di ukuran layar mana pun.
 */
/**
 * ============================================================================
 * PEMBUNGKUS HALAMAN A4 RESPONSIF (21 x 29.7 CM)
 * ============================================================================
 * Menjaga rasio dan tata letak A4 tetap konsisten di layar HP maupun Laptop,
 * lengkap dengan kontrol zoom seperti pembaca PDF.
 */
function A4ScaledSheet({
  children,
  sheetRef = null,
  toolbarTitle = "Pratinjau Lembar Cetak A4 (21 × 29.7 cm)",
  toolbarSubtitle = "Ukuran A4 standar • Tata letak dikunci tetap di HP maupun Laptop",
  showToolbar = true,
  sheetClassName = "bg-[#fcfbf8] text-slate-900 border border-slate-300",
}) {
  const viewerContainerRef = useRef(null);
  const internalSheetRef = useRef(null);
  const [baseScale, setBaseScale] = useState(1);
  const [zoomMultiplier, setZoomMultiplier] = useState(1);

  useEffect(() => {
    const updateScale = () => {
      if (viewerContainerRef.current) {
        const availableW = viewerContainerRef.current.clientWidth - 24;
        const nextScale =
          availableW < A4_WIDTH_PX
            ? Math.max(0.3, availableW / A4_WIDTH_PX)
            : 1;
        setBaseScale(nextScale);
      }
    };

    updateScale();
    const timer = setTimeout(updateScale, 150);

    let ro;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(updateScale);
      if (viewerContainerRef.current) ro.observe(viewerContainerRef.current);
    }

    window.addEventListener("resize", updateScale);
    return () => {
      clearTimeout(timer);
      if (ro) ro.disconnect();
      window.removeEventListener("resize", updateScale);
    };
  }, []);

  const effectiveScale = +(baseScale * zoomMultiplier).toFixed(3);
  const scaledWidth = Math.round(A4_WIDTH_PX * effectiveScale);
  const scaledHeight = Math.round(A4_HEIGHT_PX * effectiveScale);
  const activeSheetRef = sheetRef || internalSheetRef;

  return (
    <div className="w-full max-w-[860px] mx-auto rounded-2xl bg-[#1e293b] border border-slate-700 shadow-2xl overflow-hidden ekoran-viewer-shell">
      {showToolbar && (
        <div
          className="ekoran-toolbar bg-[#0f172a] text-white px-3.5 sm:px-5 py-2.5 border-b border-slate-700 flex flex-wrap items-center justify-between gap-2 print:hidden"
          style={{ fontFamily: FONT_SANS_FORMAL }}
        >
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-red-600/20 border border-red-500/40 text-red-400 flex items-center justify-center shrink-0">
              <FileText size={14} />
            </span>
            <div>
              <span className="text-[11px] sm:text-xs font-bold text-white block leading-tight">
                {toolbarTitle}
              </span>
              <span className="text-[10px] text-slate-400 block">
                {toolbarSubtitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-900 px-2 py-1 rounded-xl border border-slate-700">
            <button
              type="button"
              onClick={() =>
                setZoomMultiplier((z) => Math.max(0.75, +(z - 0.2).toFixed(2)))
              }
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white transition"
              title="Perkecil Tampilan"
            >
              <ZoomOut size={14} />
            </button>
            <span className="text-[11px] font-mono font-bold text-[#facc15] px-1.5 min-w-[48px] text-center">
              {Math.round(effectiveScale * 100)}%
            </span>
            <button
              type="button"
              onClick={() =>
                setZoomMultiplier((z) => Math.min(2.2, +(z + 0.2).toFixed(2)))
              }
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white transition"
              title="Perbesar Tampilan"
            >
              <ZoomIn size={14} />
            </button>
            {zoomMultiplier !== 1 && (
              <button
                type="button"
                onClick={() => setZoomMultiplier(1)}
                className="ml-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200 flex items-center gap-1"
                title="Sesuaikan Lebar Layar"
              >
                <RotateCcw size={11} /> Pas Layar
              </button>
            )}
          </div>
        </div>
      )}

      <div
        ref={viewerContainerRef}
        className="ekoran-viewport w-full overflow-x-auto py-4 sm:py-6 px-3 flex justify-center bg-[#334155]"
      >
        <div
          className="ekoran-scaled-wrapper"
          style={{
            width: `${scaledWidth}px`,
            height: `${scaledHeight}px`,
            position: "relative",
          }}
        >
          <div
            ref={activeSheetRef}
            className={`ekoran-printable-sheet shadow-[0_14px_45px_rgba(0,0,0,0.45)] overflow-hidden flex flex-col ${sheetClassName}`}
            style={{
              width: `${A4_WIDTH_PX}px`,
              height: `${A4_HEIGHT_PX}px`,
              transform: `scale(${effectiveScale})`,
              transformOrigin: "top left",
              fontFamily: FONT_SERIF_FORMAL,
            }}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export function EkoranSheet({
  article,
  editionLabel = "LEMBAR E-KORAN RESMI",
  pageNumber = null,
  totalPages = null,
  sheetRef = null,
}) {
  const bodyContainerRef = useRef(null);
  const [isOverflowing, setIsOverflowing] = useState(false);

  useEffect(() => {
    const checkOverflow = () => {
      const el = bodyContainerRef.current;
      if (!el) return;
      const hasOverflow =
        el.scrollWidth > el.clientWidth + 2 ||
        el.scrollHeight > el.clientHeight + 2;
      setIsOverflowing(hasOverflow);
    };

    checkOverflow();
    const t1 = setTimeout(checkOverflow, 120);
    const t2 = setTimeout(checkOverflow, 450);

    let ro;
    if (typeof ResizeObserver !== "undefined" && bodyContainerRef.current) {
      ro = new ResizeObserver(checkOverflow);
      ro.observe(bodyContainerRef.current);
    }

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (ro) ro.disconnect();
    };
  }, [article]);

  if (!article) return null;

  const kategori = article.category || article.kategori || "Berita Utama";
  const rubrik = getRubrikTheme(kategori);
  const blocks = parseArticleBlocksForNewspaper(article.content || "");

  const wordCount = (article.content || "")
    .replace(/<[^>]*>?/gm, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const readTime = article.readTime || Math.max(1, Math.ceil(wordCount / 200));

  const rawDate = article.rawDate || article.createdAt || article.date;
  const fullFormalDate = formatNewspaperFullDate(rawDate);
  const datelineDate = formatDatelineDate(rawDate) || article.date || "";

  const slug = createArticleSlug(article.title) || article.id || "";
  const articleUrl = `${SITE_URL}/berita/${encodeURIComponent(slug)}`;
  const qrCodeUrl = generateQrSvgDataUrl(articleUrl);

  const datelinePrefix = article.dateline
    ? article.dateline.toUpperCase()
    : "MALANG";

  const tagsList = article.tags
    ? String(article.tags)
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  return (
    <A4ScaledSheet
      sheetRef={sheetRef}
      toolbarTitle="Pratinjau Lembar Cetak A4 E-Koran (21 × 29.7 cm)"
      toolbarSubtitle="Ukuran A4 • Tata letak koran 3 kolom dikunci tetap"
    >
      {/* HEADER BANNER IDENTITAS PMII (BIRU PERGERAKAN & EMAS) */}
      <div className="bg-[#07193f] text-white px-6 py-4 border-b-4 border-[#facc15] relative overflow-hidden shrink-0">
        <div
          className="absolute inset-0 opacity-10 pointer-events-none"
          style={{
            backgroundImage:
              "radial-gradient(circle at 85% 20%, #facc15 0%, transparent 55%)",
          }}
        />
        <div className="relative z-10 flex flex-row items-center justify-between gap-3">
          {/* Kiri: Logo & Nama Terbitan PMII */}
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-14 rounded-xl bg-white/10 border border-[#facc15]/50 p-1.5 flex items-center justify-center shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt="Logo PMII"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <div
                className="flex items-center gap-2 mb-0.5"
                style={{ fontFamily: FONT_SANS_FORMAL }}
              >
                <span className="px-2 py-0.5 rounded bg-[#facc15] text-[#07193f] text-[9px] font-extrabold uppercase tracking-wider">
                  {editionLabel}
                </span>
                <span className="text-[9.5px] text-amber-200/90 font-semibold uppercase tracking-widest">
                  • PK. PMII Sunan Ampel Malang
                </span>
              </div>
              <h2
                className="text-[26px] font-bold tracking-tight text-white leading-none"
                style={{ fontFamily: FONT_SERIF_FORMAL }}
              >
                WARA PERGERAKAN
              </h2>
              <p
                className="text-[10.5px] text-blue-200 mt-1 font-medium"
                style={{ fontFamily: FONT_SANS_FORMAL }}
              >
                Buletin &amp; Lembar Koran Digital Pergerakan Mahasiswa Islam Indonesia — UIN Malang
              </p>
            </div>
          </div>

          {/* Kanan: Kotak Informasi Edisi & Tanggal */}
          <div
            className="bg-white/8 border border-white/15 rounded-xl px-3.5 py-2 flex flex-col items-end justify-between gap-1 shrink-0"
            style={{ fontFamily: FONT_SANS_FORMAL }}
          >
            <span
              className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider text-white"
              style={{ backgroundColor: rubrik.accentColor }}
            >
              {rubrik.label}
            </span>
            <div className="text-right">
              <p className="text-[11px] font-bold text-[#facc15]">
                {fullFormalDate}
              </p>
              <p className="text-[9.5px] text-slate-300">
                Estimasi Baca {readTime} Menit
                {pageNumber
                  ? ` • Lembar ${pageNumber}${totalPages ? `/${totalPages}` : ""}`
                  : ""}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* PITA MOTTO TRILOGI PMII */}
      <div
        className="bg-[#f3f0e6] border-b border-slate-300 px-6 py-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-700 font-semibold shrink-0"
        style={{ fontFamily: FONT_SANS_FORMAL }}
      >
        <span className="text-[#0b2559] font-bold uppercase tracking-wider">
          Dzikir, Fikir, dan Amal Shaleh
        </span>
        <span className="text-slate-500">•</span>
        <span className="text-slate-600">
          Koran Digital A4 (21 × 29.7 cm) &amp; Dokumentasi Karya Kader
        </span>
        <span className="text-slate-500">•</span>
        <span className="font-mono text-[9.5px] text-slate-600">
          pmii-uinmalang.or.id
        </span>
      </div>

      {/* KONTEN UTAMA LEMBAR E-KORAN A4 */}
      <div className="px-7 pt-5 pb-5 flex-1 flex flex-col min-h-0">
        {/* Bagian Atas: Judul Formal + Baris Penulis + Foto */}
        <div className="mb-3.5 pb-3.5 border-b-2 border-slate-800 shrink-0">
          <div
            className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest mb-1.5"
            style={{ color: rubrik.badgeBg, fontFamily: FONT_SANS_FORMAL }}
          >
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: rubrik.badgeBg }}
            />
            <span>Rubrik {kategori}</span>
          </div>

          <h1
            className="text-[23px] font-bold text-slate-950 leading-[1.22] tracking-tight mb-2.5 line-clamp-3"
            style={{ fontFamily: FONT_SERIF_FORMAL }}
          >
            {article.title}
          </h1>

          {/* Baris Informasi Penulis, Penyunting & Tanggal Terbit */}
          <div
            className="bg-white rounded-lg border border-slate-200 px-3.5 py-2 mb-3 flex flex-row items-center justify-between gap-3"
            style={{ fontFamily: FONT_SANS_FORMAL }}
          >
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-[#0b2559] text-[#facc15] font-bold text-xs flex items-center justify-center shrink-0 uppercase">
                {(article.penulis || "R").charAt(0)}
              </div>
              <div className="min-w-0">
                <span className="block text-[8.5px] font-bold uppercase tracking-wider text-slate-400">
                  PENULIS / KONTRIBUTOR
                </span>
                <p className="text-xs font-bold text-slate-900">
                  {article.penulis || "Tim Redaksi PMII"}
                </p>
              </div>
              {article.editorName && (
                <div className="pl-2.5 border-l border-slate-200 text-[11px] text-slate-600">
                  <span className="block text-[8.5px] font-bold uppercase tracking-wider text-slate-400">
                    PENYUNTING
                  </span>
                  <span className="font-semibold text-slate-800">
                    {article.editorName}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-col items-end justify-between text-[10px] text-slate-500">
              <span>Diterbitkan: {datelineDate || fullFormalDate}</span>
              <span className="font-semibold text-[#0b2559]">
                Arsip Terverifikasi
              </span>
            </div>
          </div>

          {/* Foto Dokumentasi Artikel (proporsional untuk A4) */}
          {article.imageUrl ? (
            <div className="flex flex-col">
              <div className="w-full h-[205px] bg-slate-900 rounded-xl overflow-hidden border border-slate-300 relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={article.imageUrl}
                  alt={article.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div
                className="mt-1 flex items-center justify-between gap-2 text-[9.5px] text-slate-600 font-medium"
                style={{ fontFamily: FONT_SANS_FORMAL }}
              >
                <span>Dokumentasi Kegiatan &amp; Wacana PMII</span>
                <span className="font-semibold text-slate-700 truncate max-w-[420px]">
                  Foto:{" "}
                  {article.fotografer ||
                    article.sumber ||
                    "Dokumentasi PK. PMII Sunan Ampel Malang"}
                </span>
              </div>
            </div>
          ) : null}
        </div>

        {/* ISI NASKAH E-KORAN 3 KOLOM (TERKUNCI DALAM BATAS HALAMAN A4) */}
        <div className="flex-1 min-h-0 relative overflow-hidden">
          <div
            ref={bodyContainerRef}
            className="h-full columns-3 gap-5 text-[11.5px] leading-[1.58] text-slate-800 text-justify [column-rule:1px_solid_#cbd5e1]"
            style={{ fontFamily: FONT_SERIF_FORMAL, columnFill: "auto" }}
          >
            {blocks.map((block, idx) => {
              if (idx === 0 && block.type === "paragraph") {
                const firstChar = block.text.charAt(0);
                const restText = block.text.slice(1);
                return (
                  <p key={idx} className="mb-2.5 break-inside-avoid-column">
                    <span
                      className="float-left text-[32px] font-bold leading-[0.85] mr-2 mt-0.5 px-1.5 py-0.5 rounded bg-[#0b2559] text-[#facc15]"
                      style={{ fontFamily: FONT_SERIF_FORMAL }}
                    >
                      {firstChar}
                    </span>
                    <strong
                      className="font-bold uppercase tracking-wide text-[#0b2559] text-[10.5px]"
                      style={{ fontFamily: FONT_SANS_FORMAL }}
                    >
                      {datelinePrefix}
                      {datelineDate ? ` (${datelineDate})` : ""} —{" "}
                    </strong>
                    {firstChar}
                    {restText}
                  </p>
                );
              }

              if (block.type === "heading") {
                return (
                  <h3
                    key={idx}
                    className="font-bold text-[12.5px] text-[#07193f] mt-3 mb-1.5 pb-0.5 border-b border-slate-300 leading-snug break-after-avoid text-left"
                    style={{ fontFamily: FONT_SERIF_FORMAL }}
                  >
                    {block.text}
                  </h3>
                );
              }

              if (block.type === "quote") {
                return (
                  <blockquote
                    key={idx}
                    className="my-2.5 p-2.5 rounded-lg border-l-4 italic text-[11.2px] font-medium text-slate-900 break-inside-avoid text-left"
                    style={{
                      backgroundColor: rubrik.lightBg,
                      borderLeftColor: rubrik.badgeBg,
                    }}
                  >
                    &ldquo;{block.text}&rdquo;
                  </blockquote>
                );
              }

              if (block.type === "bullet") {
                return (
                  <p
                    key={idx}
                    className="mb-2 pl-3.5 relative break-inside-avoid text-left"
                  >
                    <span className="absolute left-0 font-bold text-[#0b2559]">
                      •
                    </span>
                    {block.text}
                  </p>
                );
              }

              return (
                <p key={idx} className="mb-2.5">
                  {block.text}
                </p>
              );
            })}

            {/* Tagar Artikel */}
            {tagsList.length > 0 && (
              <div
                className="mt-3 mb-2 pt-2 border-t border-dashed border-slate-300 flex flex-wrap gap-1 break-inside-avoid text-left"
                style={{ fontFamily: FONT_SANS_FORMAL }}
              >
                {tagsList.map((t, i) => (
                  <span
                    key={i}
                    className="text-[9px] font-semibold px-2 py-0.5 rounded bg-slate-200/70 text-slate-700"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Indikator Bersambung jika tulisan melebihi batas halaman A4 */}
          {isOverflowing && (
            <div
              className="absolute bottom-0 inset-x-0 pt-6 pb-1.5 px-3 bg-gradient-to-t from-[#fcfbf8] via-[#fcfbf8]/95 to-transparent flex items-center justify-end pointer-events-none"
              style={{ fontFamily: FONT_SANS_FORMAL }}
            >
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#07193f] text-[#facc15] text-[10px] font-bold shadow-sm border border-[#facc15]/50">
                <QrCode size={12} />
                Naskah bersambung — Pindai Barcode (QR) di bawah untuk baca selengkapnya ↓
              </span>
            </div>
          )}
        </div>

        {/* KOLOFON REDAKSI & KOTAK QR CODE BACA SELENGKAPNYA */}
        <div
          className="mt-3.5 pt-3.5 border-t-2 border-[#07193f] flex flex-row items-stretch justify-between gap-3 shrink-0"
          style={{ fontFamily: FONT_SANS_FORMAL }}
        >
          <div className="flex-1 bg-white rounded-xl border border-slate-200 p-3 grid grid-cols-[0.95fr_1.2fr] gap-2.5 text-[10px]">
            <div className="flex items-start gap-2">
              <div className="w-6 h-6 rounded-lg bg-[#0b2559] text-[#facc15] flex items-center justify-center shrink-0 mt-0.5">
                <MapPin size={12} />
              </div>
              <div className="min-w-0">
                <span className="block text-[8.5px] font-bold uppercase tracking-wider text-slate-400">
                  SEKRETARIAT REDAKSI
                </span>
                <p className="font-bold text-slate-800 leading-snug">
                  Jl. Sunan Kalijaga Dalam III B-17, Dinoyo, Kota Malang
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <div className="w-6 h-6 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0 mt-0.5">
                <Mail size={12} />
              </div>
              <div className="min-w-0">
                <span className="block text-[8.5px] font-bold uppercase tracking-wider text-slate-400">
                  SURAT ELEKTRONIK &amp; MEDIA
                </span>
                <p className="font-bold text-slate-800 whitespace-nowrap">
                  pmiikomsunanampel@gmail.com
                </p>
                <p className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                  <InstagramIcon size={10} /> @pmiisunanampelmalang
                </p>
              </div>
            </div>
          </div>

          <div
            className={`w-[280px] bg-[#07193f] text-white rounded-xl p-2.5 flex items-center gap-2.5 shrink-0 border ${
              isOverflowing
                ? "border-[#facc15] ring-2 ring-[#facc15]/40"
                : "border-[#facc15]/40"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrCodeUrl}
              alt="QR Code Artikel"
              className="w-14 h-14 object-contain bg-white p-1 rounded-lg shrink-0"
            />
            <div className="min-w-0">
              <span className="inline-block text-[8.5px] font-extrabold uppercase tracking-widest text-[#facc15] mb-0.5">
                {isOverflowing
                  ? "LANJUTKAN MEMBACA (BARCODE)"
                  : "TAUTAN ARSIP DIGITAL"}
              </span>
              <p className="text-[11px] font-bold text-white leading-snug">
                {isOverflowing
                  ? "Pindai QR untuk Membaca Artikel Selengkapnya"
                  : "Pindai QR untuk Membaca Artikel di Portal Web"}
              </p>
              <p className="text-[9.5px] text-blue-200 truncate mt-0.5 flex items-center gap-1">
                <Globe size={10} className="shrink-0" /> pmii-uinmalang.or.id
              </p>
            </div>
          </div>
        </div>
      </div>
    </A4ScaledSheet>
  );
}

/**
 * ============================================================================
 * 2. KOMPONEN MAJALAH BULANAN YANG DIBUKUKAN (BOOK-BOUND MAGAZINE LAYOUT)
 * ============================================================================
 * Menampilkan kompilasi bulanan seperti buku/majalah cetak yang dijilid rapi,
 * lengkap dengan efek punggung buku (book spine), nomor halaman formal,
 * dan tipografi buku yang formal serta nyaman dibaca di HP maupun Laptop.
 */
export function MonthlyMagazineCover({ edition, onSelectArticleIndex }) {
  if (!edition) return null;
  const { monthLabel, articles = [] } = edition;
  const mainArticle = articles[0] || {};
  const secondaryHighlights = articles.slice(1, 4);
  const maxTocItems = 10;
  const visibleTocArticles = articles.slice(0, maxTocItems);
  const remainingTocCount = Math.max(0, articles.length - maxTocItems);

  const countByCat = {
    berita: articles.filter(
      (a) => (a.category || a.kategori) === "Berita Utama"
    ).length,
    opini: articles.filter(
      (a) => (a.category || a.kategori) === "Opini Kader"
    ).length,
    kajian: articles.filter(
      (a) => (a.category || a.kategori) === "Kajian & Artikel"
    ).length,
    pengumuman: articles.filter(
      (a) => (a.category || a.kategori) === "Pengumuman"
    ).length,
  };

  const uniqueAuthors = Array.from(
    new Set(articles.map((a) => a.penulis || "Tim Redaksi"))
  );

  return (
    <div className="space-y-8">
      {/* BAGIAN 1: SAMPUL BUKU MAJALAH A4 (21 x 29.7 CM) */}
      <A4ScaledSheet
        toolbarTitle={`Sampul Majalah A4 — Edisi ${monthLabel} (21 × 29.7 cm)`}
        toolbarSubtitle="Ukuran A4 standar • Sampul depan edisi bulanan"
        sheetClassName="bg-[#07193f] text-white border border-slate-700 relative"
      >
        {/* Efek Punggung Jilid Buku (Book Spine) di Sisi Kiri */}
        <div
          className="absolute top-0 bottom-0 left-0 w-6 z-20 pointer-events-none"
          style={{
            background:
              "linear-gradient(90deg, #020617 0%, #1e293b 35%, #facc15 55%, #051029 75%, rgba(7,25,63,0) 100%)",
          }}
        />

        {/* Lipatan Dalam Buku */}
        <div className="pl-10 pr-8 py-8 relative z-10 flex-1 flex flex-col justify-between min-h-0">
          {/* Kop Atas Sampul Majalah */}
          <div>
            <div
              className="flex items-center justify-between gap-2 pb-3.5 mb-5 border-b border-[#facc15]/40 text-[11px]"
              style={{ fontFamily: FONT_SANS_FORMAL }}
            >
              <span className="font-bold uppercase tracking-[0.16em] text-[#facc15]">
                TERBITAN BERKALA BULANAN • PK. PMII SUNAN AMPEL MALANG
              </span>
              <span className="px-2.5 py-0.5 rounded bg-white/10 text-amber-200 font-semibold">
                Edisi {monthLabel}
              </span>
            </div>

            {/* Judul Besar Majalah Formal */}
            <div className="flex items-center justify-between gap-4 pb-5 mb-6 border-b-2 border-white/15">
              <div className="flex items-center gap-4">
                <div className="w-16 h-20 rounded-xl bg-white/10 border border-[#facc15]/60 p-2 flex items-center justify-center shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/logo.png"
                    alt="Logo PMII"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <p
                    className="text-[10.5px] font-bold uppercase tracking-[0.2em] text-amber-300 mb-1"
                    style={{ fontFamily: FONT_SANS_FORMAL }}
                  >
                    JURNAL &amp; MAJALAH KOMISARIAT
                  </p>
                  <h1
                    className="text-[36px] font-bold tracking-tight text-white leading-none"
                    style={{ fontFamily: FONT_SERIF_FORMAL }}
                  >
                    CAKRAWALA <span className="text-[#facc15]">PERGERAKAN</span>
                  </h1>
                  <p
                    className="text-xs text-blue-100/90 mt-2 italic"
                    style={{ fontFamily: FONT_SERIF_FORMAL }}
                  >
                    Bundel Dokumentasi Berita, Opini Kader, dan Karya Intelektual Bulanan
                  </p>
                </div>
              </div>

              <div
                className="bg-slate-950/55 border border-[#facc15]/40 rounded-xl px-4 py-2.5 text-right shrink-0"
                style={{ fontFamily: FONT_SANS_FORMAL }}
              >
                <span className="block text-[8.5px] font-bold uppercase tracking-widest text-[#facc15]">
                  VOLUME A4 BULANAN
                </span>
                <p className="text-base font-extrabold text-white mt-0.5">
                  {monthLabel}
                </p>
                <p className="text-[10.5px] text-slate-300">
                  {articles.length} Naskah Terbit
                </p>
              </div>
            </div>
          </div>

          {/* Sorotan Utama Sampul Buku */}
          <div className="grid grid-cols-12 gap-5 items-stretch flex-1 min-h-0 my-2">
            <div
              onClick={() => onSelectArticleIndex && onSelectArticleIndex(0)}
              className="col-span-7 group cursor-pointer rounded-xl overflow-hidden border border-white/20 bg-slate-950/60 flex flex-col justify-between relative"
            >
              {mainArticle.imageUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={mainArticle.imageUrl}
                  alt={mainArticle.title}
                  className="absolute inset-0 w-full h-full object-cover opacity-55 group-hover:scale-105 transition-transform duration-500"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#020617] via-[#020617]/65 to-transparent" />

              <div
                className="relative z-10 p-4 flex items-center justify-between"
                style={{ fontFamily: FONT_SANS_FORMAL }}
              >
                <span className="px-2.5 py-1 rounded bg-[#facc15] text-slate-950 text-[10px] font-extrabold uppercase tracking-wider">
                  Sorotan Utama Edisi Ini
                </span>
                <span className="text-[11px] font-mono text-amber-200 bg-slate-950/75 px-2.5 py-1 rounded">
                  Halaman 01
                </span>
              </div>

              <div className="relative z-10 p-5">
                <p
                  className="text-[10.5px] font-semibold uppercase tracking-wider text-amber-300 mb-1.5"
                  style={{ fontFamily: FONT_SANS_FORMAL }}
                >
                  {mainArticle.category ||
                    mainArticle.kategori ||
                    "Berita Utama"}{" "}
                  • {mainArticle.date}
                </p>
                <h2
                  className="text-[22px] font-bold text-white leading-snug group-hover:text-[#facc15] transition-colors line-clamp-4"
                  style={{ fontFamily: FONT_SERIF_FORMAL }}
                >
                  {mainArticle.title}
                </h2>
                <p
                  className="text-xs text-slate-300 mt-2"
                  style={{ fontFamily: FONT_SANS_FORMAL }}
                >
                  Penulis: <strong>{mainArticle.penulis || "Tim Redaksi"}</strong>
                </p>
              </div>
            </div>

            {/* Daftar Judul Pilihan di Sampul */}
            <div className="col-span-5 flex flex-col justify-between bg-white/8 rounded-xl p-4 border border-white/15 space-y-3">
              <div>
                <h3
                  className="text-[11px] font-bold uppercase tracking-widest text-[#facc15] pb-2 border-b border-white/15"
                  style={{ fontFamily: FONT_SANS_FORMAL }}
                >
                  ISI DALAM BUKU EDISI INI
                </h3>

                <div className="mt-3 space-y-2.5">
                  {secondaryHighlights.length > 0 ? (
                    secondaryHighlights.map((item, idx) => (
                      <button
                        key={item.id || idx}
                        type="button"
                        onClick={() =>
                          onSelectArticleIndex && onSelectArticleIndex(idx + 1)
                        }
                        className="w-full text-left p-2.5 rounded-lg bg-white/5 hover:bg-white/12 border border-white/10 transition group"
                      >
                        <div
                          className="flex items-center justify-between text-[9.5px] text-amber-300 font-semibold mb-0.5"
                          style={{ fontFamily: FONT_SANS_FORMAL }}
                        >
                          <span>{item.category || item.kategori || "Rubrik"}</span>
                          <span>Hal. 0{idx + 2}</span>
                        </div>
                        <p
                          className="text-xs font-bold text-white group-hover:text-[#facc15] line-clamp-2 leading-snug"
                          style={{ fontFamily: FONT_SERIF_FORMAL }}
                        >
                          {item.title}
                        </p>
                      </button>
                    ))
                  ) : (
                    <p className="text-xs text-slate-300 italic py-2">
                      Klik tombol di bawah untuk mulai membuka lembar bacaan majalah.
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectArticleIndex && onSelectArticleIndex(0)}
                className="w-full py-2.5 px-4 rounded-xl bg-[#facc15] hover:bg-amber-300 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2 transition shadow"
                style={{ fontFamily: FONT_SANS_FORMAL }}
              >
                <BookOpen size={15} /> Buka Lembar Pertama Majalah →
              </button>
            </div>
          </div>

          {/* Footer Sampul A4 */}
          <div
            className="pt-4 mt-4 border-t border-white/15 flex items-center justify-between text-[10px] text-blue-200/80"
            style={{ fontFamily: FONT_SANS_FORMAL }}
          >
            <span>Dzikir, Fikir, dan Amal Shaleh • Edisi Cetak A4 (21 × 29.7 cm)</span>
            <span className="font-mono">pmii-uinmalang.or.id</span>
          </div>
        </div>
      </A4ScaledSheet>

      {/* BAGIAN 2: HALAMAN PEMBUKA BUKU A4 (PENGANTAR REDAKSI & DAFTAR ISI BUKU) */}
      <A4ScaledSheet
        toolbarTitle={`Pengantar & Daftar Isi A4 — Edisi ${monthLabel} (21 × 29.7 cm)`}
        toolbarSubtitle="Ukuran A4 standar • 1 halaman daftar isi formal"
        sheetClassName="bg-[#fcfbf7] text-slate-900 border border-slate-300 relative"
      >
        {/* Efek Lipatan Jilid Buku di Sisi Kiri */}
        <div
          className="absolute top-0 bottom-0 left-0 w-4 pointer-events-none"
          style={{
            background:
              "linear-gradient(90deg, rgba(15,23,42,0.22) 0%, rgba(15,23,42,0.06) 55%, transparent 100%)",
          }}
        />

        <div className="pl-9 pr-7 py-7 flex-1 flex flex-col justify-between min-h-0">
          {/* Header Halaman Buku */}
          <div
            className="flex items-center justify-between gap-2 pb-2.5 mb-5 border-b border-slate-300 text-[10px] text-slate-500 font-semibold uppercase tracking-wider shrink-0"
            style={{ fontFamily: FONT_SANS_FORMAL }}
          >
            <span>CAKRAWALA PERGERAKAN • PK. PMII SUNAN AMPEL MALANG</span>
            <span>PENGANTAR &amp; DAFTAR ISI — EDISI {monthLabel.toUpperCase()}</span>
          </div>

          <div className="grid grid-cols-12 gap-6 flex-1 min-h-0">
            {/* Kolom Kiri Buku: Dewan Redaksi & Statistik Karya */}
            <div className="col-span-4 space-y-4 border-r border-slate-300 pr-5">
              <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                <span
                  className="text-[9.5px] font-extrabold uppercase tracking-widest text-[#0b2559] block mb-1"
                  style={{ fontFamily: FONT_SANS_FORMAL }}
                >
                  CATATAN REDAKSI
                </span>
                <h3
                  className="text-base font-bold text-slate-900 mb-2"
                  style={{ fontFamily: FONT_SERIF_FORMAL }}
                >
                  Merawat Ingatan &amp; Dialektika Intelektual Kader
                </h3>
                <p
                  className="text-xs text-slate-700 leading-relaxed"
                  style={{ fontFamily: FONT_SERIF_FORMAL }}
                >
                  Setiap karya tulis, laporan kegiatan, serta opini kader yang
                  terbit sepanjang bulan <strong>{monthLabel}</strong> dihimpun
                  dalam bundel majalah A4 ini (1 berita/opini per halaman) sebagai
                  arsip literasi resmi Komisariat PMII Sunan Ampel Malang.
                </p>
              </div>

              <div
                className="bg-[#07193f] text-white p-3.5 rounded-xl space-y-2"
                style={{ fontFamily: FONT_SANS_FORMAL }}
              >
                <span className="text-[9.5px] font-bold uppercase tracking-widest text-[#facc15] block">
                  KOMPOSISI NASKAH BULAN INI
                </span>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-white/10 p-2 rounded-lg">
                    <span className="text-base font-extrabold text-white block">
                      {countByCat.berita}
                    </span>
                    <span className="text-[9.5px] text-blue-200">
                      Berita Utama
                    </span>
                  </div>
                  <div className="bg-white/10 p-2 rounded-lg">
                    <span className="text-base font-extrabold text-emerald-300 block">
                      {countByCat.opini}
                    </span>
                    <span className="text-[9.5px] text-blue-200">
                      Opini Kader
                    </span>
                  </div>
                  <div className="bg-white/10 p-2 rounded-lg">
                    <span className="text-base font-extrabold text-indigo-300 block">
                      {countByCat.kajian}
                    </span>
                    <span className="text-[9.5px] text-blue-200">
                      Kajian Ilmiah
                    </span>
                  </div>
                  <div className="bg-white/10 p-2 rounded-lg">
                    <span className="text-base font-extrabold text-amber-300 block">
                      {uniqueAuthors.length}
                    </span>
                    <span className="text-[9.5px] text-blue-200">
                      Penulis Aktif
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Kolom Kanan Buku: Daftar Isi Formal */}
            <div className="col-span-8 flex flex-col min-h-0">
              <div className="pb-2.5 mb-3 border-b-2 border-slate-900 flex items-baseline justify-between shrink-0">
                <h3
                  className="text-xl font-bold text-slate-950"
                  style={{ fontFamily: FONT_SERIF_FORMAL }}
                >
                  Daftar Isi Majalah
                </h3>
                <span
                  className="text-xs font-semibold text-slate-600"
                  style={{ fontFamily: FONT_SANS_FORMAL }}
                >
                  {articles.length} Halaman A4 (1 Naskah / Hal)
                </span>
              </div>

              <div className="divide-y divide-slate-200 flex-1 overflow-hidden">
                {visibleTocArticles.map((art, idx) => {
                  const cat = art.category || art.kategori || "Berita Utama";
                  const theme = getRubrikTheme(cat);
                  return (
                    <button
                      key={art.id || idx}
                      type="button"
                      onClick={() =>
                        onSelectArticleIndex && onSelectArticleIndex(idx)
                      }
                      className="w-full text-left py-2 px-2 hover:bg-amber-50/70 rounded-lg transition group flex items-start justify-between gap-2.5"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className="w-6 h-6 rounded-md bg-[#0b2559] text-[#facc15] font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5"
                          style={{ fontFamily: FONT_SERIF_FORMAL }}
                        >
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <div className="min-w-0">
                          <div
                            className="flex flex-wrap items-center gap-1.5 mb-0.5"
                            style={{ fontFamily: FONT_SANS_FORMAL }}
                          >
                            <span
                              className="text-[8.5px] font-bold uppercase px-1.5 py-0.5 rounded text-white"
                              style={{ backgroundColor: theme.badgeBg }}
                            >
                              {cat}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              {art.date}
                            </span>
                          </div>
                          <h4
                            className="font-bold text-slate-900 group-hover:text-[#0b2559] text-[13px] leading-snug line-clamp-1"
                            style={{ fontFamily: FONT_SERIF_FORMAL }}
                          >
                            {art.title}
                          </h4>
                          <p
                            className="text-[10.5px] text-slate-600"
                            style={{ fontFamily: FONT_SANS_FORMAL }}
                          >
                            Oleh: <strong>{art.penulis}</strong>
                          </p>
                        </div>
                      </div>

                      <span
                        className="text-[11px] font-bold text-[#0b2559] bg-slate-100 group-hover:bg-[#facc15] group-hover:text-slate-950 px-2 py-0.5 rounded-md shrink-0 transition"
                        style={{ fontFamily: FONT_SANS_FORMAL }}
                      >
                        Hal. {String(idx + 1).padStart(2, "0")}
                      </span>
                    </button>
                  );
                })}
                {remainingTocCount > 0 && (
                  <p
                    className="pt-2 text-[11px] text-slate-500 italic text-center"
                    style={{ fontFamily: FONT_SANS_FORMAL }}
                  >
                    + {remainingTocCount} naskah lainnya tersedia pada halaman berikutnya
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Nomor Halaman Bawah Buku */}
          <div
            className="mt-4 pt-2.5 border-t border-slate-300 text-center text-[11px] text-slate-500 italic shrink-0"
            style={{ fontFamily: FONT_SERIF_FORMAL }}
          >
            — Halaman Daftar Isi • Majalah Cakrawala Pergerakan ({monthLabel}) • Format A4 (21 × 29.7 cm) —
          </div>
        </div>
      </A4ScaledSheet>
    </div>
  );
}

/**
 * ============================================================================
 * 3. KOMPONEN HALAMAN ISI MAJALAH YANG DIBUKUKAN (MAGAZINE BOOK PAGE)
 * ============================================================================
 * Menampilkan setiap artikel di dalam Majalah Bulanan dengan tata letak
 * halaman buku/majalah yang dijilid (ada lipatan buku di samping, header
 * halaman buku, 2 kolom formal yang enak dibaca di layar lebar & 1 kolom di HP,
 * serta nomor halaman buku di bagian bawah).
 */
export function MagazineBookPage({
  article,
  monthLabel = "Edisi Bulanan",
  pageNumber = 1,
  totalPages = 1,
  sheetRef = null,
}) {
  const bodyContainerRef = useRef(null);
  const [isOverflowing, setIsOverflowing] = useState(false);

  useEffect(() => {
    const checkOverflow = () => {
      const el = bodyContainerRef.current;
      if (!el) return;
      const hasOverflow =
        el.scrollWidth > el.clientWidth + 2 ||
        el.scrollHeight > el.clientHeight + 2;
      setIsOverflowing(hasOverflow);
    };

    checkOverflow();
    const t1 = setTimeout(checkOverflow, 120);
    const t2 = setTimeout(checkOverflow, 450);

    let ro;
    if (typeof ResizeObserver !== "undefined" && bodyContainerRef.current) {
      ro = new ResizeObserver(checkOverflow);
      ro.observe(bodyContainerRef.current);
    }

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (ro) ro.disconnect();
    };
  }, [article]);

  if (!article) return null;

  const kategori = article.category || article.kategori || "Berita Utama";
  const rubrik = getRubrikTheme(kategori);
  const blocks = parseArticleBlocksForNewspaper(article.content || "");
  const rawDate = article.rawDate || article.createdAt || article.date;
  const datelineDate = formatDatelineDate(rawDate) || article.date || "";

  const slug = createArticleSlug(article.title) || article.id || "";
  const articleUrl = `${SITE_URL}/berita/${encodeURIComponent(slug)}`;
  const qrCodeUrl = generateQrSvgDataUrl(articleUrl);

  return (
    <A4ScaledSheet
      sheetRef={sheetRef}
      toolbarTitle={`Lembar Majalah A4 — Hal. ${String(pageNumber).padStart(2, "0")}/${String(totalPages).padStart(2, "0")} (21 × 29.7 cm)`}
      toolbarSubtitle="1 berita / opini per halaman A4 • Pindai QR jika naskah bersambung"
      sheetClassName="bg-[#fcfbf7] text-slate-900 border border-slate-300 relative"
    >
      {/* Efek Lipatan Jilid Buku (Book Spine Shadow) di Sisi Kiri */}
      <div
        className="absolute top-0 bottom-0 left-0 w-5 pointer-events-none z-10"
        style={{
          background:
            "linear-gradient(90deg, rgba(15,23,42,0.24) 0%, rgba(15,23,42,0.07) 55%, rgba(255,255,255,0.5) 80%, transparent 100%)",
        }}
      />
      {/* Efek Tumpukan Kertas Buku di Sisi Kanan */}
      <div className="absolute top-2 bottom-2 right-0 w-1.5 bg-gradient-to-l from-slate-300 via-slate-100 to-transparent pointer-events-none z-10" />

      <div className="pl-9 pr-7 py-6 flex-1 flex flex-col min-h-0">
        {/* KOP ATAS HALAMAN BUKU MAJALAH (RUNNING HEADER) */}
        <div
          className="flex items-center justify-between gap-2 pb-2.5 mb-4 border-b-2 border-slate-800 text-[10px] font-semibold uppercase tracking-wider text-slate-600 shrink-0"
          style={{ fontFamily: FONT_SANS_FORMAL }}
        >
          <span className="text-[#0b2559] font-extrabold">
            MAJALAH CAKRAWALA PERGERAKAN • {monthLabel.toUpperCase()}
          </span>
          <span
            className="px-2.5 py-0.5 rounded text-white text-[9.5px] font-bold"
            style={{ backgroundColor: rubrik.badgeBg }}
          >
            Rubrik: {kategori}
          </span>
        </div>

        {/* JUDUL & PENULIS GAYA JURNAL/MAJALAH BUKU */}
        <header className="mb-3.5 shrink-0">
          <h1
            className="text-[23px] font-bold text-slate-950 leading-[1.24] mb-2.5 line-clamp-3"
            style={{ fontFamily: FONT_SERIF_FORMAL }}
          >
            {article.title}
          </h1>

          <div
            className="flex items-center flex-wrap gap-x-4 gap-y-1.5 py-2 px-3 rounded-lg bg-[#f3f0e6] border border-slate-300/80 text-[11px] text-slate-700"
            style={{ fontFamily: FONT_SANS_FORMAL }}
          >
            <span className="flex items-center gap-1.5 font-bold text-[#0b2559]">
              <User size={12} /> {article.penulis || "Tim Redaksi PMII"}
            </span>
            <span className="flex items-center gap-1.5">
              <Calendar size={12} className="text-slate-500" /> {datelineDate}
            </span>
            {article.readTime && (
              <span className="flex items-center gap-1.5">
                <Clock size={12} className="text-slate-500" /> {article.readTime} Menit Baca
              </span>
            )}
          </div>
        </header>

        {/* FOTO ARTIKEL DALAM BINGKAI BUKU (PROPORSIONAL UNTUK A4) */}
        {article.imageUrl && (
          <figure className="mb-3.5 bg-white p-2 rounded-xl border border-slate-200 shadow-2xs shrink-0">
            <div className="w-full h-[205px] bg-slate-900 rounded-lg overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={article.imageUrl}
                alt={article.title}
                className="w-full h-full object-cover"
              />
            </div>
            <figcaption
              className="pt-1.5 px-1 flex items-center justify-between gap-2 text-[9.5px] text-slate-600 italic"
              style={{ fontFamily: FONT_SERIF_FORMAL }}
            >
              <span className="truncate max-w-[330px]">
                Ilustrasi &amp; Dokumentasi Naskah: {article.title}
              </span>
              <span className="not-italic font-semibold text-slate-700 truncate max-w-[290px]">
                Sumber:{" "}
                {article.fotografer ||
                  article.sumber ||
                  "Dokumentasi PK. PMII Sunan Ampel Malang"}
              </span>
            </figcaption>
          </figure>
        )}

        {/* ISI NASKAH BUKU MAJALAH A4 (2 KOLOM FORMAL TERKUNCI DALAM BATAS A4) */}
        <div className="flex-1 min-h-0 relative overflow-hidden">
          <div
            ref={bodyContainerRef}
            className="h-full columns-2 gap-6 text-[12px] leading-[1.64] text-slate-800 text-justify [column-rule:1px_solid_#e2e8f0]"
            style={{ fontFamily: FONT_SERIF_FORMAL, columnFill: "auto" }}
          >
            {blocks.map((block, idx) => {
              if (idx === 0 && block.type === "paragraph") {
                const firstChar = block.text.charAt(0);
                const restText = block.text.slice(1);
                return (
                  <p key={idx} className="mb-3 break-inside-avoid-column">
                    <span className="float-left text-3xl font-bold leading-[0.85] mr-2 mt-0.5 px-1.5 py-0.5 rounded bg-[#0b2559] text-[#facc15]">
                      {firstChar}
                    </span>
                    {firstChar}
                    {restText}
                  </p>
                );
              }

              if (block.type === "heading") {
                return (
                  <h3
                    key={idx}
                    className="font-bold text-[13.5px] text-[#07193f] mt-3 mb-1.5 leading-snug break-after-avoid text-left"
                  >
                    {block.text}
                  </h3>
                );
              }

              if (block.type === "quote") {
                return (
                  <blockquote
                    key={idx}
                    className="my-3 p-2.5 rounded-lg border-l-4 italic text-[11.5px] text-slate-900 break-inside-avoid text-left"
                    style={{
                      backgroundColor: rubrik.lightBg,
                      borderLeftColor: rubrik.badgeBg,
                    }}
                  >
                    &ldquo;{block.text}&rdquo;
                  </blockquote>
                );
              }

              if (block.type === "bullet") {
                return (
                  <p
                    key={idx}
                    className="mb-2 pl-3.5 relative break-inside-avoid text-left"
                  >
                    <span className="absolute left-0 font-bold text-[#0b2559]">
                      •
                    </span>
                    {block.text}
                  </p>
                );
              }

              return (
                <p key={idx} className="mb-2.5">
                  {block.text}
                </p>
              );
            })}
          </div>

          {isOverflowing && (
            <div
              className="absolute bottom-0 inset-x-0 pt-6 pb-1.5 px-3 bg-gradient-to-t from-[#fcfbf7] via-[#fcfbf7]/95 to-transparent flex items-center justify-end pointer-events-none"
              style={{ fontFamily: FONT_SANS_FORMAL }}
            >
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#07193f] text-[#facc15] text-[10px] font-bold shadow-sm border border-[#facc15]/50">
                <QrCode size={12} />
                Naskah bersambung — Pindai Barcode (QR) di bawah untuk baca selengkapnya ↓
              </span>
            </div>
          )}
        </div>

        {/* CATATAN KAKI BUKU & NOMOR HALAMAN FORMAL */}
        <footer className="mt-3.5 pt-3 border-t-2 border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div
            className={`flex items-center gap-3 rounded-xl px-2.5 py-1.5 ${
              isOverflowing
                ? "bg-[#07193f] text-white border border-[#facc15]"
                : ""
            }`}
            style={{ fontFamily: FONT_SANS_FORMAL }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrCodeUrl}
              alt="QR Artikel"
              className="w-12 h-12 rounded border border-slate-300 bg-white p-0.5 shrink-0"
            />
            <div
              className={`text-[10.5px] leading-snug ${
                isOverflowing ? "text-blue-100" : "text-slate-600"
              }`}
            >
              <p
                className={`font-bold ${
                  isOverflowing ? "text-[#facc15]" : "text-slate-900"
                }`}
              >
                {isOverflowing
                  ? "Baca Selengkapnya via Barcode (QR)"
                  : "Arsip Digital PK. PMII Sunan Ampel Malang"}
              </p>
              <p>
                {isOverflowing
                  ? "Teks melebihi batas halaman A4 — pindai QR untuk membaca penuh"
                  : "Pindai QR untuk membaca versi web interaktif"}
              </p>
            </div>
          </div>

          <div
            className="text-right shrink-0"
            style={{ fontFamily: FONT_SERIF_FORMAL }}
          >
            <span className="inline-block px-3.5 py-1 rounded-full bg-[#0b2559] text-[#facc15] font-bold text-xs">
              Halaman {String(pageNumber).padStart(2, "0")} dari{" "}
              {String(totalPages).padStart(2, "0")}
            </span>
          </div>
        </footer>
      </div>
    </A4ScaledSheet>
  );
}

// ============================================================================
// 4. GENERATOR E-KORAN PNG RESOLUSI TINGGI (MURNI HTML5 CANVAS 2D — ANTI ERROR)
// Menggambar desain orisinal "WARA PERGERAKAN" PMII Sunan Ampel Malang
// ============================================================================

function loadImageSafe(url) {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    const isExternal =
      /^https?:\/\//i.test(url) && !url.startsWith(window.location.origin);
    const finalSrc = isExternal
      ? `/api/image-proxy?url=${encodeURIComponent(url)}`
      : url;

    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = finalSrc;
  });
}

function wrapCanvasText(ctx, text, maxWidth) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let currentLine = "";

  for (let i = 0; i < words.length; i++) {
    const testLine = currentLine ? `${currentLine} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = words[i];
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines;
}

function drawJustifiedLine(ctx, line, x, y, maxWidth, isLastLine) {
  const words = line.trim().split(/\s+/);
  if (isLastLine || words.length <= 1) {
    ctx.fillText(line, x, y);
    return;
  }
  const totalWordsWidth = words.reduce(
    (sum, w) => sum + ctx.measureText(w).width,
    0
  );
  const extraSpace = maxWidth - totalWordsWidth;
  if (extraSpace <= 0 || extraSpace > maxWidth * 0.35) {
    ctx.fillText(line, x, y);
    return;
  }
  const gap = extraSpace / (words.length - 1);
  let cursorX = x;
  for (let i = 0; i < words.length; i++) {
    ctx.fillText(words[i], cursorX, y);
    cursorX += ctx.measureText(words[i]).width + gap;
  }
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export async function downloadArticleAsEkoranPng(
  article,
  filename = "E-Koran-PMII.png",
  editionLabel = "LEMBAR E-KORAN RESMI"
) {
  if (!article) return;

  const kategori = article.category || article.kategori || "Berita Utama";
  const rubrik = getRubrikTheme(kategori);
  const blocks = parseArticleBlocksForNewspaper(article.content || "");

  const wordCount = (article.content || "")
    .replace(/<[^>]*>?/gm, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const readTime = article.readTime || Math.max(1, Math.ceil(wordCount / 200));

  const rawDate = article.rawDate || article.createdAt || article.date;
  const fullFormalDate = formatNewspaperFullDate(rawDate);
  const datelineDate = formatDatelineDate(rawDate) || article.date || "";
  const datelinePrefix = article.dateline
    ? article.dateline.toUpperCase()
    : "MALANG";

  const slug = createArticleSlug(article.title) || article.id || "";
  const articleUrl = `${SITE_URL}/berita/${encodeURIComponent(slug)}`;

  const [logoImg, coverImg] = await Promise.all([
    loadImageSafe("/logo.png"),
    article.imageUrl ? loadImageSafe(article.imageUrl) : Promise.resolve(null),
  ]);

  const W = 1600;
  const PAD = 68;
  const CONTENT_W = W - PAD * 2;
  const COL_GAP = 38;
  const COL_W = Math.floor((CONTENT_W - COL_GAP * 2) / 3);

  const measureCanvas = document.createElement("canvas");
  const mCtx = measureCanvas.getContext("2d");

  mCtx.font = "700 42px Georgia, 'Times New Roman', serif";
  const titleLines = wrapCanvasText(
    mCtx,
    article.title || "Wara Pergerakan PMII",
    CONTENT_W
  );

  const bodyItems = [];
  const BODY_FONT = "400 21px Georgia, 'Times New Roman', serif";
  const BODY_BOLD_FONT = "700 22px Georgia, 'Times New Roman', serif";
  const QUOTE_FONT = "italic 20px Georgia, 'Times New Roman', serif";
  const LINE_H = 34;

  blocks.forEach((b, idx) => {
    if (idx === 0 && b.type === "paragraph") {
      const fullFirstPara = `${datelinePrefix}${
        datelineDate ? ` (${datelineDate})` : ""
      } — ${b.text}`;
      mCtx.font = BODY_FONT;
      const lines = wrapCanvasText(mCtx, fullFirstPara, COL_W);
      lines.forEach((line, lIdx) => {
        bodyItems.push({
          type: "line",
          text: line,
          isLast: lIdx === lines.length - 1,
          isFirstParaLine: lIdx === 0,
          height: LINE_H,
        });
      });
      bodyItems.push({ type: "spacer", height: 14 });
      return;
    }

    if (b.type === "heading") {
      bodyItems.push({ type: "spacer", height: 10 });
      mCtx.font = BODY_BOLD_FONT;
      const hLines = wrapCanvasText(mCtx, b.text, COL_W);
      hLines.forEach((line) => {
        bodyItems.push({
          type: "headingLine",
          text: line,
          height: 33,
        });
      });
      bodyItems.push({ type: "spacer", height: 6 });
      return;
    }

    if (b.type === "quote") {
      mCtx.font = QUOTE_FONT;
      const qLines = wrapCanvasText(mCtx, `"${b.text}"`, COL_W - 28);
      bodyItems.push({
        type: "quoteBox",
        lines: qLines,
        height: qLines.length * 29 + 28,
      });
      bodyItems.push({ type: "spacer", height: 12 });
      return;
    }

    const prefix = b.type === "bullet" ? "• " : "";
    mCtx.font = BODY_FONT;
    const pLines = wrapCanvasText(mCtx, prefix + b.text, COL_W);
    pLines.forEach((line, lIdx) => {
      bodyItems.push({
        type: "line",
        text: line,
        isLast: lIdx === pLines.length - 1,
        height: LINE_H,
      });
    });
    bodyItems.push({ type: "spacer", height: 14 });
  });

  const totalItemsHeight = bodyItems.reduce((acc, it) => acc + it.height, 0);

  const coverSectionH = coverImg ? 520 : 120;
  const headerTopH = 260 + titleLines.length * 52 + coverSectionH;
  const footerH = 160;
  // Ukuran A4 tetap (rasio 21 x 29.7 cm -> 1600 x 2263 px)
  const H = Math.round((W * 29.7) / 21);
  const colTargetHeight = Math.max(420, H - headerTopH - footerH - 40);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // Background kertas hangat formal (#fcfbf8)
  ctx.fillStyle = "#fcfbf8";
  ctx.fillRect(0, 0, W, H);

  // 1. Header Banner Biru Pergerakan (#07193f) + Garis Emas (#facc15)
  const bannerH = 165;
  ctx.fillStyle = "#07193f";
  ctx.fillRect(0, 0, W, bannerH);
  ctx.fillStyle = "#facc15";
  ctx.fillRect(0, bannerH, W, 7);

  if (logoImg) {
    ctx.drawImage(logoImg, PAD, 28, 86, 108);
  }

  ctx.textAlign = "left";
  ctx.fillStyle = "#facc15";
  ctx.font = "800 15px Arial, Helvetica, sans-serif";
  ctx.fillText(
    `${editionLabel.toUpperCase()}  •  PK. PMII SUNAN AMPEL MALANG`,
    PAD + 106,
    52
  );

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 50px Georgia, 'Times New Roman', serif";
  ctx.fillText("WARA PERGERAKAN", PAD + 106, 104);

  ctx.fillStyle = "#bfdbfe";
  ctx.font = "600 17px Arial, Helvetica, sans-serif";
  ctx.fillText(
    "Buletin & Lembar Koran Digital Pergerakan Mahasiswa Islam Indonesia — UIN Malang",
    PAD + 106,
    134
  );

  // Kotak Info Kanan di Banner
  const badgeText = rubrik.label;
  ctx.font = "800 15px Arial, Helvetica, sans-serif";
  const badgeW = ctx.measureText(badgeText).width + 28;
  ctx.fillStyle = rubrik.accentColor;
  drawRoundedRect(ctx, W - PAD - badgeW, 34, badgeW, 32, 6);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "right";
  ctx.fillText(badgeText, W - PAD - 14, 55);

  ctx.fillStyle = "#facc15";
  ctx.font = "700 19px Arial, Helvetica, sans-serif";
  ctx.fillText(fullFormalDate, W - PAD, 96);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "500 16px Arial, Helvetica, sans-serif";
  ctx.fillText(`Estimasi Baca ${readTime} Menit`, W - PAD, 124);

  // 2. Pita Trilogi PMII
  let y = bannerH + 7;
  ctx.fillStyle = "#f3f0e6";
  ctx.fillRect(0, y, W, 44);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, y + 44);
  ctx.lineTo(W, y + 44);
  ctx.stroke();

  ctx.font = "700 15px Arial, Helvetica, sans-serif";
  ctx.fillStyle = "#0b2559";
  ctx.textAlign = "left";
  ctx.fillText("DZIKIR, FIKIR, DAN AMAL SHALEH", PAD, y + 27);

  ctx.fillStyle = "#475569";
  ctx.textAlign = "center";
  ctx.fillText("KORAN DIGITAL & DOKUMENTASI KARYA KADER", W / 2, y + 27);

  ctx.textAlign = "right";
  ctx.fillText("PMII-UINMALANG.OR.ID", W - PAD, y + 27);

  y += 82;

  // 3. Judul Artikel Formal
  ctx.textAlign = "left";
  ctx.fillStyle = rubrik.badgeBg;
  ctx.font = "800 16px Arial, Helvetica, sans-serif";
  ctx.fillText(`RUBRIK ${kategori.toUpperCase()}`, PAD, y);
  y += 12;

  ctx.fillStyle = "#020617";
  ctx.font = "700 42px Georgia, 'Times New Roman', serif";
  titleLines.forEach((line) => {
    y += 50;
    ctx.fillText(line, PAD, y);
  });
  y += 28;

  // 4. Baris Penulis & Foto Dokumentasi (Tanpa Intisari Redaksi)
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, PAD, y, CONTENT_W, 68, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#0b2559";
  ctx.font = "800 18px Arial, Helvetica, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(
    `Penulis: ${article.penulis || "Tim Redaksi PMII"}${
      article.editorName ? `   •   Penyunting: ${article.editorName}` : ""
    }`,
    PAD + 22,
    y + 41
  );

  ctx.fillStyle = "#475569";
  ctx.font = "600 16px Arial, Helvetica, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(
    `Diterbitkan: ${datelineDate || fullFormalDate}`,
    W - PAD - 22,
    y + 41
  );
  y += 88;

  if (coverImg) {
    const boxH = 440;
    ctx.save();
    ctx.fillStyle = "#0f172a";
    drawRoundedRect(ctx, PAD, y, CONTENT_W, boxH, 12);
    ctx.fill();

    const imgRatio = coverImg.width / coverImg.height;
    const boxRatio = CONTENT_W / boxH;
    let sx = 0,
      sy = 0,
      sw = coverImg.width,
      sh = coverImg.height;
    if (imgRatio > boxRatio) {
      sw = coverImg.height * boxRatio;
      sx = (coverImg.width - sw) / 2;
    } else {
      sh = coverImg.width / boxRatio;
      sy = (coverImg.height - sh) / 2;
    }
    ctx.drawImage(coverImg, sx, sy, sw, sh, PAD, y, CONTENT_W, boxH);
    ctx.restore();

    y += boxH + 22;
    ctx.fillStyle = "#475569";
    ctx.font = "600 15px Arial, Helvetica, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(
      `Foto: ${
        article.fotografer ||
        article.sumber ||
        "Dokumentasi PK. PMII Sunan Ampel Malang"
      }`,
      W - PAD,
      y
    );
    y += 22;
  }

  // Garis pemisah sebelum 3 kolom
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(W - PAD, y);
  ctx.stroke();
  y += 28;

  // 5. Render Teks dalam 3 Kolom
  const colStartY = y;
  let currentCol = 0;
  let colY = colStartY;
  let maxRenderedY = colStartY;
  let isTruncated = false;

  const footerY = H - 145;
  const maxBodyBottomY = footerY - 36;
  const availableColH = Math.max(300, maxBodyBottomY - colStartY);
  const balancedColH = Math.min(
    availableColH,
    Math.max(360, Math.ceil(totalItemsHeight / 3) + 32)
  );

  ctx.textAlign = "left";

  for (let i = 0; i < bodyItems.length; i++) {
    const item = bodyItems[i];
    const limitY = colStartY + (currentCol < 2 ? balancedColH : availableColH);

    if (colY + item.height > limitY) {
      if (currentCol < 2) {
        currentCol++;
        colY = colStartY;
      } else {
        isTruncated = true;
        break;
      }
    }

    const activeX = PAD + currentCol * (COL_W + COL_GAP);

    if (item.type === "spacer") {
      colY += item.height;
    } else if (item.type === "headingLine") {
      ctx.font = BODY_BOLD_FONT;
      ctx.fillStyle = "#07193f";
      ctx.fillText(item.text, activeX, colY + 24);
      colY += item.height;
    } else if (item.type === "quoteBox") {
      ctx.fillStyle = rubrik.lightBg;
      ctx.fillRect(activeX, colY + 4, COL_W, item.height - 8);
      ctx.fillStyle = rubrik.badgeBg;
      ctx.fillRect(activeX, colY + 4, 5, item.height - 8);

      ctx.font = QUOTE_FONT;
      ctx.fillStyle = "#1e293b";
      item.lines.forEach((qLine, qIdx) => {
        ctx.fillText(qLine, activeX + 16, colY + 30 + qIdx * 28);
      });
      colY += item.height;
    } else if (item.type === "line") {
      ctx.font = item.isFirstParaLine
        ? "700 21px Georgia, 'Times New Roman', serif"
        : BODY_FONT;
      ctx.fillStyle = "#1e293b";
      drawJustifiedLine(ctx, item.text, activeX, colY + 24, COL_W, item.isLast);
      colY += item.height;
    }

    if (colY > maxRenderedY) maxRenderedY = colY;
  }

  const finalColBottomY = Math.min(
    maxBodyBottomY,
    Math.max(maxRenderedY + 16, colStartY + balancedColH)
  );
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PAD + COL_W + COL_GAP / 2, colStartY);
  ctx.lineTo(PAD + COL_W + COL_GAP / 2, finalColBottomY);
  ctx.moveTo(PAD + COL_W * 2 + COL_GAP * 1.5, colStartY);
  ctx.lineTo(PAD + COL_W * 2 + COL_GAP * 1.5, finalColBottomY);
  ctx.stroke();

  if (isTruncated) {
    ctx.fillStyle = "#07193f";
    drawRoundedRect(ctx, W - PAD - 640, footerY - 34, 640, 26, 13);
    ctx.fill();
    ctx.fillStyle = "#facc15";
    ctx.font = "700 13px Arial, Helvetica, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      "Naskah bersambung — Pindai Barcode (QR) di bawah untuk membaca selengkapnya ↓",
      W - PAD - 320,
      footerY - 16
    );
    ctx.textAlign = "left";
  }

  // 6. Kolofon Bawah & QR Code
  ctx.fillStyle = "#07193f";
  drawRoundedRect(ctx, PAD, footerY, CONTENT_W, 112, 14);
  ctx.fill();

  ctx.fillStyle = "#facc15";
  ctx.font = "800 15px Arial, Helvetica, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(
    isTruncated
      ? "PINDAI BARCODE / QR UNTUK BACA SELENGKAPNYA • PK. PMII SUNAN AMPEL MALANG"
      : "REDAKSI WARA PERGERAKAN • PK. PMII SUNAN AMPEL MALANG",
    PAD + 28,
    footerY + 36
  );

  ctx.fillStyle = "#ffffff";
  ctx.font = "600 17px Arial, Helvetica, sans-serif";
  ctx.fillText(
    "Sekretariat: Jl. Sunan Kalijaga Dalam III B-17, Dinoyo, Kota Malang  |  Email: pmiikomsunanampel@gmail.com",
    PAD + 28,
    footerY + 66
  );

  ctx.fillStyle = "#93c5fd";
  ctx.font = "600 16px Arial, Helvetica, sans-serif";
  ctx.fillText(
    "Instagram: @pmiisunanampelmalang   •   Portal Resmi: www.pmii-uinmalang.or.id",
    PAD + 28,
    footerY + 94
  );

  ctx.fillStyle = "#ffffff";
  drawRoundedRect(ctx, W - PAD - 106, footerY + 12, 88, 88, 8);
  ctx.fill();
  drawQrToCanvas(ctx, articleUrl, W - PAD - 102, footerY + 16, 80);

  const dataUrl = canvas.toDataURL("image/png");
  const link = document.createElement("a");
  link.download = filename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function downloadElementAsPng(
  elementOrArticle,
  filename = "E-Koran-PMII.png",
  articleFallback = null
) {
  const articleObj =
    articleFallback ||
    (elementOrArticle &&
    typeof elementOrArticle === "object" &&
    !("nodeType" in elementOrArticle)
      ? elementOrArticle
      : null);

  if (articleObj) {
    await downloadArticleAsEkoranPng(articleObj, filename);
    return;
  }

  throw new Error("Data artikel E-Koran tidak ditemukan");
}

export function printEkoranClean(
  sheetElement,
  docTitle = "E-Koran PMII Sunan Ampel Malang"
) {
  if (typeof window === "undefined") return;
  if (!sheetElement) {
    window.print();
    return;
  }

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const printDoc = iframe.contentWindow?.document;
  if (!printDoc) {
    window.print();
    return;
  }

  const headLinks = Array.from(
    document.querySelectorAll('link[rel="stylesheet"], style')
  )
    .map((el) => el.outerHTML)
    .join("\n");

  printDoc.open();
  printDoc.write(`<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${docTitle}</title>
    ${headLinks}
    <style>
      @page { size: A4 portrait; margin: 0; }
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      body { background: #ffffff !important; color: #0f172a !important; margin: 0; padding: 0; }
      .ekoran-viewer-shell {
        border: none !important;
        box-shadow: none !important;
        border-radius: 0 !important;
        background: transparent !important;
        max-width: none !important;
        margin: 0 !important;
      }
      .ekoran-toolbar { display: none !important; }
      .ekoran-viewport {
        padding: 0 !important;
        background: transparent !important;
        overflow: visible !important;
        display: block !important;
      }
      .ekoran-scaled-wrapper {
        width: auto !important;
        height: auto !important;
      }
      .ekoran-printable-sheet {
        box-shadow: none !important;
        border: none !important;
        width: ${A4_WIDTH_PX}px !important;
        height: ${A4_HEIGHT_PX}px !important;
        max-width: none !important;
        transform: none !important;
        zoom: 0.995;
        margin: 0 auto !important;
        overflow: hidden !important;
        page-break-after: always;
        break-after: page;
        page-break-inside: avoid;
        break-inside: avoid;
      }
    </style>
  </head>
  <body>
    ${sheetElement.outerHTML}
  </body>
</html>`);
  printDoc.close();

  const waitForImages = Array.from(printDoc.images || []).map((img) => {
    if (img.complete) return Promise.resolve();
    return new Promise((resolve) => {
      img.addEventListener("load", resolve, { once: true });
      img.addEventListener("error", resolve, { once: true });
    });
  });

  Promise.race([
    Promise.all(waitForImages),
    new Promise((resolve) => setTimeout(resolve, 2500)),
  ]).then(() => {
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.print();
      } finally {
        setTimeout(() => {
          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe);
          }
        }, 2000);
      }
    }, 250);
  });
}
