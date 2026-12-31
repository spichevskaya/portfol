import {
  verify,
  randomBytes,
  randomUUID,
  createHash,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { html, sitemap } from "./render";
import { visible, findPage, type Data } from "../src/model";
import { schema } from "./schema";
import { setupPublicKey } from "./setup";
import { initial as previous } from "./legacy";
import { initial } from "./seed";

export type Storage = {
  read: (k: string) => Promise<{ bytes: Uint8Array; etag: string } | null>;
  put: (k: string, b: Uint8Array, match?: string) => Promise<boolean>;
};
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const secret = () => randomBytes(32).toString("hex");
const safe = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));
const json = (
  data: unknown,
  status = 200,
  headers: Record<string, string> = {},
) =>
  Response.json(data, {
    status,
    headers: { "cache-control": "private,no-store", ...headers },
  });
const fail = (error: string, status = 400) => json({ error }, status);
const chunk = 3 * 1024 * 1024;
const types: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  webm: "video/webm",
  pdf: "application/pdf",
  woff2: "font/woff2",
};
function valid(ext: string, b: Buffer) {
  const h = b.subarray(0, 32).toString("latin1");
  return (
    {
      jpg: h.startsWith("ÿØ"),
      jpeg: h.startsWith("ÿØ"),
      png: h.startsWith("\x89PNG"),
      webp: h.slice(8, 12) === "WEBP",
      gif: h.startsWith("GIF8"),
      avif: h.includes("ftypavi"),
      pdf: h.startsWith("%PDF"),
      woff2: h.startsWith("wOF2"),
      mp4: h.slice(4, 8) === "ftyp",
      webm: h.startsWith("\x1aEß£"),
      svg:
        /<svg[\s>]/i.test(b.toString()) &&
        !/<script|<foreignObject|\son\w+\s*=|<!doctype|javascript:|https?:\/\/(?!www.w3.org)/i.test(
          b.toString(),
        ),
    } as Record<string, boolean>
  )[ext];
}
export async function handle(req: Request, db: Storage, ip = "local") {
  const u = new URL(req.url),
    path = u.pathname.replace(/\/$/, "") || "/",
    post = req.method === "POST";
  const read = async (k: string) => {
    const r = await db.read(k);
    return {
      v: r ? JSON.parse(Buffer.from(r.bytes).toString()) : null,
      tag: r?.etag || "",
    };
  };
  const put = (k: string, v: unknown, tag?: string) =>
    db.put(k, Buffer.from(JSON.stringify(v)), tag);
  if (
    post &&
    (req.headers.get("origin") !== u.origin || req.headers.get("x-cms") !== "1")
  )
    return fail("Запрос отклонён", 403);
  if (!["GET", "HEAD", "POST"].includes(req.method))
    return fail("Метод недоступен", 405);
  const token = req.headers
    .get("cookie")
    ?.match(/(?:^|; )sofi=([a-f0-9]{64})/)?.[1];
  const cookie = (v: string) => ({
    "set-cookie":
      "sofi=" +
      v +
      "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
      (v ? 43200 : 0) +
      (u.protocol === "https:" ? "; Secure" : ""),
  });
  const owner = async () => {
    if (!token) return false;
    const session = (await read("session/" + hash(token))).v;
    return (
      session?.until > Date.now() &&
      session.salt === (await read("owner")).v?.salt
    );
  };
  const body = async () => {
    if (!req.headers.get("content-type")?.includes("application/json"))
      return {};
    return req.json().catch(() => ({}));
  };
  if (path === "/api/login" && post) {
    const key = "attempt/" + hash(ip),
      { v: count } = await read(key);
    if (count?.until > Date.now() && count.n >= 8)
      return fail("Повторите через 10 минут", 429);
    const { password, setup, email, recovery } = await body();
    let { v: account, tag: accountTag } = await read("owner");
    const invalid = async () => {
      await put(key, {
        n: count?.until > Date.now() ? count.n + 1 : 1,
        until: Date.now() + 600000,
      });
      return fail("Проверьте пароль или код первого входа", 401);
    };
    if (
      typeof password !== "string" ||
      password.length < 12 ||
      password.length > 200
    )
      return invalid();
    if (
      typeof email !== "string" ||
      email.length > 254 ||
      !/^\S+@\S+\.\S+$/.test(email)
    )
      return invalid();
    const address = email.toLowerCase();
    let backup;
    if (!account || recovery) {
      if (!account) {
        if (
          typeof setup !== "string" ||
          (!(
            process.env.SETUP_HASH && safe(hash(setup), process.env.SETUP_HASH)
          ) &&
            !(
              u.hostname === "sofia-pichevskaya.netlify.app" &&
              verify(
                null,
                Buffer.from("sofia-pichevskaya:first-owner:v1"),
                setupPublicKey,
                Buffer.from(setup, "base64url"),
              )
            ))
        )
          return invalid();
      } else if (
        account.email !== address ||
        typeof recovery !== "string" ||
        !account.backup ||
        !safe(hash(recovery), account.backup)
      )
        return invalid();
      const salt = secret();
      backup = secret();
      account = {
        email: address,
        backup: hash(backup),
        salt,
        pass: scryptSync(password, salt, 64).toString("hex"),
      };
      if (!(await put("owner", account, accountTag))) return invalid();
    } else if (
      address !== account.email ||
      !safe(
        scryptSync(password, account.salt, 64).toString("hex"),
        account.pass,
      )
    )
      return invalid();
    await put(key, { n: 0, until: 0 });
    const sid = secret();
    await put("session/" + hash(sid), {
      salt: account.salt,
      until: Date.now() + 43200000,
    });
    return json({ ok: true, backup }, 200, cookie(sid));
  }
  if (path === "/api/initialize" && post) {
    const { setup, data } = await body();
    if (
      !process.env.SETUP_HASH ||
      typeof setup !== "string" ||
      !safe(hash(setup), process.env.SETUP_HASH) ||
      (await read("owner")).v
    )
      return fail("Доступ закрыт", 403);
    const parsed = schema.safeParse(data);
    if (!parsed.success) return fail("Некорректный архив");
    if (!(await put("content", { data: parsed.data, history: [] }, "")))
      return fail("Архив уже загружен", 409);
    return json({ ok: true });
  }
  if (path === "/api/status")
    return json({ setup: !(await read("owner")).v, auth: !!(await owner()) });
  if (path.startsWith("/api/") && !(await owner()))
    return fail("Сначала войдите в панель", 401);
  if (path === "/api/logout" && post && token) {
    await put("session/" + hash(token), { until: 0 });
    return json({}, 200, cookie(""));
  }
  if (path === "/api/upload" && post) {
    const ext = u.searchParams.get("ext") || "",
      i = Number(u.searchParams.get("i")),
      size = Number(u.searchParams.get("size")),
      id = i === 0 ? randomUUID() : u.searchParams.get("id") || "";
    if (
      !Object.hasOwn(types, ext) ||
      !Number.isInteger(size) ||
      size <= 0 ||
      size > 100 * 1024 * 1024 ||
      !Number.isInteger(i) ||
      i < 0 ||
      i * chunk >= size ||
      !/^[-a-f0-9]{36}$/.test(id)
    )
      return fail("Проверьте формат и размер файла");
    const file = "media/" + id + "." + ext;
    if (i) {
      const { v } = await read(file);
      if (v?.size !== size || v.next !== i)
        return fail("Загрузите файл заново");
    }
    const b = Buffer.from(await req.arrayBuffer());
    if (
      b.length !== Math.min(chunk, size - i * chunk) ||
      (!i && !valid(ext, b)) ||
      (ext === "svg" && size > chunk)
    )
      return fail("Содержимое файла не соответствует формату");
    if (!(await db.put(file + "/" + i, b, "")))
      return fail("Часть файла уже существует");
    const complete = (i + 1) * chunk >= size;
    await put(file, { size, next: i + 1, complete });
    return json({ id, src: complete ? file : undefined });
  }
  const { v, tag } = await read("content"),
    data: Data =
      !v?.data ||
      (!v.migrated &&
        JSON.stringify(v.data) === JSON.stringify(schema.parse(previous)))
        ? initial
        : v.data,
    live = visible(data, path);
  const published = path.startsWith("/media/")
    ? JSON.stringify({
        ...live,
        works: data.works
          .filter((p) => p.published && p.state === "link")
          .map((p) => ({ ...p, blocks: p.blocks.filter((b) => !b.hidden) }))
          .concat(live.works),
      })
    : "";
  if (path.startsWith("/media/")) {
    const file = path.slice(1);
    if (
      !/^media\/[a-f0-9-]{36}\.\w+$/.test(file) ||
      (!published.includes('"' + file + '"') && !(await owner()))
    )
      return fail("Файл не найден", 404);
    const { v: meta } = await read(file);
    if (!meta?.complete) return fail("Загрузка не завершена", 404);
    const size = meta.size,
      range = req.headers.get("range")?.match(/^bytes=(\d+)-(\d*)$/),
      start = Number(range?.[1] || 0),
      end = Math.min(size - 1, Number(range?.[2] || size - 1));
    if (start > end)
      return new Response(null, {
        status: 416,
        headers: { "content-range": "bytes */" + size },
      });
    let i = Math.floor(start / chunk);
    const stream = new ReadableStream({
      async pull(controller) {
        if (i * chunk > end) {
          controller.close();
          return;
        }
        const part = await db.read(file + "/" + i);
        if (!part) throw Error("Missing media");
        controller.enqueue(
          part.bytes.slice(Math.max(start - i * chunk, 0), end - i * chunk + 1),
        );
        i++;
      },
    });
    const headers = new Headers({
      "content-type": types[file.split(".").pop()!],
      "accept-ranges": "bytes",
      "content-length": String(end - start + 1),
      "cache-control": "private, no-store",
      "content-security-policy":
        "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "x-content-type-options": "nosniff",
    });
    if (range)
      headers.set("content-range", "bytes " + start + "-" + end + "/" + size);
    return new Response(req.method === "HEAD" ? null : stream, {
      status: range ? 206 : 200,
      headers,
    });
  }
  if (path === "/api/preview" && post) {
    const { data: raw, route } = await body();
    const parsed = schema.safeParse(raw);
    if (!parsed.success || typeof route !== "string")
      return fail("Проверьте поля и заполните блоки");
    return json({ html: html(visible(parsed.data, route), route, u.origin) });
  }
  if (path === "/api/draft" && post) {
    const input = await body();
    if (input.tag !== tag)
      return fail("Черновик изменён в другой вкладке", 409);
    if (!input.data || JSON.stringify(input.data).length > 750000)
      return fail("Проверьте объём черновика");
    if (
      !(await put(
        "content",
        {
          ...v,
          migrated: true,
          history: v?.history || [],
          data,
          draft: input.data,
        },
        tag,
      ))
    )
      return fail("Конфликт версий", 409);
    return json({ tag: (await read("content")).tag });
  }
  if (path === "/api/content") {
    if (!post)
      return json({
        data: v?.draft || data,
        draft: !!v?.draft,
        tag,
        history: v?.history || [],
      });
    const input = await body();
    if (input.tag !== tag)
      return fail(
        "Сайт уже изменился. Обновите страницу перед сохранением.",
        409,
      );
    const parsed = schema.safeParse(input.data);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return fail(
        issue.code === "custom"
          ? issue.message
          : "Проверьте поле " +
              issue.path.join(" → ") +
              ". Адреса ссылок должны начинаться с https://",
      );
    }
    if (JSON.stringify(parsed.data).length > 750000)
      return fail("Слишком много текста");
    const history = [new Date().toISOString(), ...(v?.history || [])].slice(
      0,
      25,
    );
    const redirects: Record<string, string> = { ...v?.redirects };
    for (const entry of data.works) {
      const next = parsed.data.works.find((n) => n.id === entry.id);
      if (entry.published && next && entry.slug !== next.slug)
        redirects[entry.slug] = entry.id;
    }
    const version = "versions/" + history[0];
    if (
      !(await put(version, data, "")) ||
      !(await put(
        "content",
        { migrated: true, redirects, history, data: parsed.data },
        tag,
      ))
    )
      return fail("Конфликт версий. Обновите страницу.", 409);
    return json({ tag: (await read("content")).tag, history });
  }
  if (path === "/api/version") {
    const date = u.searchParams.get("date");
    if (v?.history.includes(date))
      return json((await read("versions/" + date)).v);
    return fail("Нет версии", 404);
  }
  if (path.startsWith("/api/")) return fail("Нет метода", 404);
  if (post) return fail("Нет метода", 405);
  const origin = process.env.SITE_URL || u.origin;
  if (path === "/sitemap.xml")
    return new Response(sitemap(live, origin), {
      headers: { "content-type": "application/xml" },
    });
  if (
    path.startsWith("/work/") &&
    !data.works.some((p) => path === "/work/" + p.slug)
  ) {
    const dest = live.works.find((p) => p.id === v?.redirects?.[path.slice(6)]);
    if (dest)
      return new Response(null, {
        status: 302,
        headers: {
          location: "/work/" + dest.slug,
          "cache-control": "no-store",
        },
      });
  }
  if (path === "/work/trumpet" && !data.works.some((p) => p.slug === "trumpet"))
    return new Response(null, { status: 302, headers: { location: "/rd" } });
  const admin = path === "/admin";
  return new Response(html(live, path, origin, "/", admin), {
    status: admin || findPage(live, path).ok ? 200 : 404,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      "content-security-policy":
        "default-src 'self'; script-src 'self' 'sha256-BkKP2XO6WOEc3kXOiLr2ZoY83hamalKjPY9xBcbXVuw='; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
    },
  });
}
