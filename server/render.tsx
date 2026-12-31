import { renderToString } from "react-dom/server";
import { App, titleFor } from "../src/App";
import { findPage, fonts, type Data } from "../src/model";
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function html(
  data: Data,
  path: string,
  origin: string,
  base = "/",
  admin = false,
) {
  const { site } = data,
    { project } = findPage(data, path);
  const title = admin ? "Управление сайтом" : titleFor(data, path),
    desc =
      project?.summary ||
      project?.description ||
      (path === "/rd"
        ? site.rdSummary
        : path === "/about"
          ? site.aboutSummary
          : "") ||
      site.summary;
  const og =
    project?.og ||
    project?.cover ||
    project?.blocks[0]?.media[0]?.src ||
    site.og;
  const props = { data, path, base };
  const body = admin ? "" : renderToString(<App {...props} />);
  return `<!DOCTYPE html><html lang="${admin ? "ru" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
 <title>${escape(title)}</title><meta name="description" content="${escape(desc)}"><meta property="og:title" content="${escape(title)}"><meta property="og:type" content="website"><meta property="og:description" content="${escape(desc)}"><meta property="og:image" content="${escape(origin + base + og)}">
 <link rel="canonical" href="${escape(origin + base + path.slice(1))}"><link rel="icon" href="${base + site.icon}">
 <link rel="preload" href="${base}assets/inter.woff2" as="font" type="font/woff2" crossorigin><link href="${base}assets/app.css" rel="stylesheet"><style>${fonts(site, base)}</style>
 ${admin || project?.state === "link" || !findPage(data, path).ok ? '<meta name="robots" content="noindex,nofollow">' : ""}</head><body><div id="root">${body}</div><script id="state" type="application/json">${JSON.stringify(admin ? { admin: true } : props).replaceAll("<", "\\u003c")}</script><script type="module" src="${base}assets/app.js"></script></body></html>`;
}
export const sitemap = (d: Data, origin: string) =>
  '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
  [
    "/",
    "/rd",
    "/about",
    ...d.works
      .filter((p) => p.state !== "link" && (p.blocks.length || p.page))
      .map((p) => "/work/" + p.slug),
  ]
    .map((p) => "<url><loc>" + escape(origin + p) + "</loc></url>")
    .join("") +
  "</urlset>";
