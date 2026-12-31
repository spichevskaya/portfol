import { createServer } from "node:http";
import {
  existsSync,
  readFileSync,
  mkdirSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import { randomUUID, createHash } from "node:crypto";
import { Readable } from "node:stream";
import { dirname } from "node:path";
import { handle, type Storage } from "./handler";
const root = process.env.DATA_DIR || ".data";
function read(k: string) {
  const f = root + "/" + k + ".blob";
  if (!existsSync(f)) return null;
  const bytes = readFileSync(f);
  return { bytes, etag: createHash("sha256").update(bytes).digest("hex") };
}
const store: Storage = {
  async read(k) {
    return read(k);
  },
  async put(k, b, match) {
    if (match !== undefined && match !== (read(k)?.etag || "")) return false;
    const f = root + "/" + k + ".blob",
      tmp = f + randomUUID();
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(tmp, b);
    renameSync(tmp, f);
    return true;
  },
};
const types: Record<string, string> = {
  css: "text/css",
  js: "text/javascript",
  woff2: "font/woff2",
  webp: "image/webp",
  svg: "image/svg+xml",
  png: "image/png",
  txt: "text/plain",
};
createServer(async (req, res) => {
  try {
    const url = new URL(req.url!, "http://" + req.headers.host),
      file = "dist" + url.pathname;
    if (
      /^dist\/(assets\/|art\/|robots)[\w.-]+$/.test(file) &&
      existsSync(file)
    ) {
      res.setHeader(
        "content-type",
        types[file.split(".").pop()!] || "application/octet-stream",
      );
      res.end(readFileSync(file));
      return;
    }
    const bufs = [];
    for await (const buf of req) bufs.push(buf);
    const r = await handle(
      new Request(url, {
        method: req.method,
        headers: req.headers as Record<string, string>,
        body: bufs.length ? Buffer.concat(bufs) : undefined,
      }),
      store,
    );
    res.writeHead(r.status, Object.fromEntries(r.headers));
    if (r.body) Readable.fromWeb(r.body as any).pipe(res);
    else res.end();
  } catch (e) {
    console.error(e);
    res.writeHead(500).end();
  }
}).listen(Number(process.env.PORT || 3000), "127.0.0.1");
