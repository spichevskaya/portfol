import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { handle, hash, type Storage } from "../server/handler";
const m = new Map<string, { bytes: Uint8Array; etag: string }>();
const store: Storage = {
  async read(k) {
    return m.get(k) || null;
  },
  async put(k, bytes, match) {
    if (match !== undefined && match !== (m.get(k)?.etag || "")) return false;
    m.set(k, { bytes, etag: crypto.randomUUID() });
    return true;
  },
};
const origin = "https://portfolio.test";
let cookie = "";
const call = (path: string, data?: unknown, auth = true) =>
  handle(
    new Request(origin + path, {
      method: data ? "POST" : "GET",
      headers: {
        origin,
        "x-cms": "1",
        "content-type": "application/json",
        cookie: auth ? cookie : "",
      },
      body: data ? JSON.stringify(data) : undefined,
    }),
    store,
  );
const setup = randomBytes(32).toString("hex"),
  password = randomBytes(24).toString("hex");
process.env.SETUP_HASH = hash(setup);
assert.equal((await call("/api/content")).status, 401);
assert.equal((await call("/api/login", { password })).status, 401);
const r = await call("/api/login", { setup, password });
assert.equal(r.status, 200);
cookie = r.headers.get("set-cookie")!.split(";")[0];
const { data, tag } = await (await call("/api/content")).json();
data.works.push({
  ...data.works[0],
  id: "check",
  slug: "test-entry",
  published: false,
});
const save = async (tag: string) => call("/api/content", { data, tag });
const s = await save(tag);
assert.equal(s.status, 200);
assert.equal((await save(tag)).status, 409);
assert.equal((await call("/work/test-entry")).status, 404);
assert(!(await (await call("/")).text()).includes("test-entry"));
assert.equal((await call("/api/content", {}, false)).status, 401);
data.works.at(-1).published = true;
const response = await save((await s.json()).tag);
assert.equal(response.status, 200);
assert.equal((await call("/work/test-entry")).status, 200);
assert((await (await call("/sitemap.xml")).text()).includes("test-entry"));
assert.equal((await call("/api/logout", {})).status, 200);
assert.equal((await call("/api/content")).status, 401);
console.log(
  "Authentication, drafts, conflicts, publish, sitemap and logout OK",
);
