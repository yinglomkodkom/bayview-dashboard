import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Markdown, { defaultUrlTransform, type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";

// Opens a manual file from the LINE "ไฟล์คู่มือ" card as a readable page
// instead of raw Markdown. There is no login here: the link the bot sends
// carries a Supabase signed URL (valid for 1 hour, made only after n8n checked
// the asker may read that manual), and this page only ever fetches such a URL
// from our own sop-documents bucket, so it cannot be used to read anything else.

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "คู่มือ | The Bayview" },
  robots: { index: false, follow: false },
};

const SUPABASE = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, "");
const SIGNED_PREFIX = "/storage/v1/object/sign/sop-documents/";
const IMAGE_BASE = `${SUPABASE}/storage/v1/object/public/sop-images/`;

/** The signed URL, if it really is one for a file in sop-documents. */
function signedFileUrl(raw: string | undefined): URL | null {
  if (!raw || !SUPABASE) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.origin !== new URL(SUPABASE).origin) return null;
  if (!url.pathname.startsWith(SIGNED_PREFIX) || url.pathname.includes("..")) return null;
  if (!url.searchParams.get("token")) return null;
  url.searchParams.delete("download");
  return url;
}

function fileNameOf(url: URL): string {
  return decodeURIComponent(url.pathname.split("/").pop() || "");
}

const isMarkdown = (name: string) => /\.(md|markdown)$/i.test(name);
const isDocx = (name: string) => /\.docx$/i.test(name);

const DOCX_STYLES = [
  "[&_h1]:mt-8 [&_h1]:mb-3 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:text-[#0C645B]",
  "[&_h2]:mt-7 [&_h2]:mb-2 [&_h2]:border-b [&_h2]:border-zinc-200 [&_h2]:pb-1 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-[#0C645B]",
  "[&_h3]:mt-5 [&_h3]:mb-2 [&_h3]:font-semibold [&_p]:my-2.5",
  "[&_ul]:my-2.5 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-2.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:mb-1",
  "[&_a]:text-[#0C645B] [&_a]:underline [&_strong]:font-semibold",
  "[&_table]:my-3 [&_table]:block [&_table]:overflow-x-auto [&_table]:border-collapse [&_table]:text-sm",
  "[&_td]:border [&_td]:border-zinc-200 [&_td]:px-3 [&_td]:py-2 [&_td]:align-top",
  "[&_th]:border [&_th]:border-zinc-200 [&_th]:bg-[#F2F4F3] [&_th]:px-3 [&_th]:py-2",
  "[&_img]:mx-auto [&_img]:my-4 [&_img]:max-w-full [&_img]:rounded-md",
].join(" ");

// Lines are kept as written (the manuals put one field per line), and
// figures are written as ![caption](IMG:<file>) and live in sop-images.
function urlTransform(url: string): string {
  const img = /^IMG:([A-Za-z0-9._-]+\.(?:png|jpe?g))$/i.exec(url.trim());
  if (img) return IMAGE_BASE + img[1];
  return defaultUrlTransform(url);
}

// react-markdown passes its syntax-tree node along; it must not reach the DOM.
function strip<T extends { node?: unknown }>(props: T): Omit<T, "node"> {
  const { node, ...rest } = props;
  void node;
  return rest;
}

const components: Components = {
  h1: (p) => <h1 className="mt-8 mb-3 text-xl font-bold text-[#0C645B] first:mt-0" {...strip(p)} />,
  h2: (p) => <h2 className="mt-7 mb-2 border-b border-zinc-200 pb-1 text-lg font-semibold text-[#0C645B]" {...strip(p)} />,
  h3: (p) => <h3 className="mt-5 mb-2 text-base font-semibold" {...strip(p)} />,
  h4: (p) => <h4 className="mt-4 mb-1 font-semibold" {...strip(p)} />,
  p: (p) => <p className="my-2.5" {...strip(p)} />,
  ul: (p) => <ul className="my-2.5 list-disc space-y-1 pl-6" {...strip(p)} />,
  ol: (p) => <ol className="my-2.5 list-decimal space-y-1 pl-6" {...strip(p)} />,
  blockquote: (p) => (
    <blockquote className="my-3 rounded-r-md border-l-4 border-[#0C645B] bg-[#F2F4F3] px-4 py-2 text-zinc-700" {...strip(p)} />
  ),
  hr: () => <hr className="my-6 border-zinc-200" />,
  a: (p) => <a className="text-[#0C645B] underline break-words" target="_blank" rel="noopener noreferrer" {...strip(p)} />,
  table: (p) => (
    <div className="my-3 overflow-x-auto rounded-md border border-zinc-200">
      <table className="w-full border-collapse text-sm" {...strip(p)} />
    </div>
  ),
  th: (p) => <th className="border-b border-zinc-200 bg-[#F2F4F3] px-3 py-2 text-left font-semibold align-top" {...strip(p)} />,
  td: (p) => <td className="border-t border-zinc-100 px-3 py-2 align-top" {...strip(p)} />,
  pre: (p) => <pre className="my-3 overflow-x-auto rounded-md bg-zinc-900 p-3 text-[13px] leading-relaxed text-zinc-100" {...strip(p)} />,
  code: ({ className, ...p }) =>
    className ? (
      <code className={`${className} font-mono`} {...strip(p)} />
    ) : (
      <code className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-[0.9em]" {...strip(p)} />
    ),
  img: ({ src, alt }) => (
    <span className="my-4 block">
      {/* eslint-disable-next-line @next/next/no-img-element -- figures come from Supabase Storage */}
      <img src={typeof src === "string" ? src : undefined} alt={alt || ""} loading="lazy" className="mx-auto max-w-full rounded-md border border-zinc-200" />
      {alt ? <span className="mt-1.5 block text-center text-xs text-zinc-500">{alt}</span> : null}
    </span>
  ),
};

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-6 text-center text-zinc-900">
      <div className="max-w-sm">
        <p className="text-lg font-semibold text-[#0C645B]">{title}</p>
        <p className="mt-2 text-sm text-zinc-600">{body}</p>
      </div>
    </main>
  );
}

export default async function SopViewPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const raw = (await searchParams).u;
  const url = signedFileUrl(typeof raw === "string" ? raw : undefined);
  if (!url) {
    return <Notice title="ลิงก์ไม่ถูกต้อง" body="ขอไฟล์คู่มือใหม่ใน LINE ได้เลยครับ" />;
  }

  const name = fileNameOf(url);
  const docx = isDocx(name);
  // PDFs (browsers show them well on phones too) and other files open as they are.
  if (!isMarkdown(name) && !docx) redirect(url.toString());

  let text: string | null = null;
  let html: string | null = null;
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
    if (res.ok) {
      const bytes = Buffer.from(await res.arrayBuffer());
      if (docx) {
        const mammoth = await import("mammoth");
        html = (await mammoth.convertToHtml({ buffer: bytes })).value;
      } else {
        text = new TextDecoder("utf-8").decode(bytes);
      }
    }
  } catch {
    text = null;
    html = null;
  }
  if (text === null && html === null) {
    return <Notice title="ลิงก์หมดอายุแล้ว" body="ลิงก์เปิดไฟล์ใช้ได้ 1 ชั่วโมง ขอไฟล์คู่มือใหม่ใน LINE ได้เลยครับ" />;
  }

  const download = new URL(url);
  download.searchParams.set("download", name);

  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-zinc-900" style={{ colorScheme: "light" }}>
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-zinc-200 bg-white/95 px-4 py-2.5 backdrop-blur">
        <span className="truncate text-sm font-medium text-zinc-600">
          {name.replace(/\.[a-z0-9]+$/i, "").replace(/_/g, " ")}
        </span>
        <a
          href={download.toString()}
          className="shrink-0 rounded-md border border-zinc-300 px-2.5 py-1 text-xs text-zinc-700"
        >
          ดาวน์โหลด
        </a>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-5 text-[15px] leading-relaxed break-words">
        {html !== null ? (
          // Word manuals, converted by mammoth (the same converter the
          // dashboard preview uses), styled like the Markdown ones.
          <div className={DOCX_STYLES} dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <Markdown remarkPlugins={[remarkGfm, remarkBreaks]} urlTransform={urlTransform} components={components}>
            {text ?? ""}
          </Markdown>
        )}
      </main>
    </div>
  );
}
