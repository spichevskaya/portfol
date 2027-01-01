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
const r = await call("/api/login", {
  setup,
  password,
  email: "owner@example.org",
});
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
const email = "owner@example.org";
const backup = (await r.json()).backup;
const login = await call("/api/login", { email, password, recovery: backup });
assert.equal(login.status, 200);
cookie = login.headers.get("set-cookie")!.split(";")[0];
assert.equal(
  (await call("/api/login", { email, password, recovery: backup })).status,
  401,
);
let rev = (await (await call("/api/content")).json()).tag;
async function commit(method = "content") {
  const result = await call("/api/" + method, { tag: rev, data });
  assert.equal(result.status, 200);
  rev = (await result.json()).tag;
}
const entry = data.works.at(-1);
entry.title = "UNPUBLISHED";
await commit("draft");
assert(!(await (await call("/")).text()).includes(entry.title));
assert(
  (
    await (
      await call("/api/preview", { data, route: "/work/test-entry" })
    ).json()
  ).html.includes(entry.title),
);
entry.state = "link";
await commit();
assert(!(await (await call("/")).text()).includes(entry.title));
assert(!(await (await call("/sitemap.xml")).text()).includes("test-entry"));
assert((await (await call("/work/test-entry")).text()).includes("noindex"));
for (const state of ["hidden", "public", "trash", "draft", "public"]) {
  entry.state = state;
  entry.published = state === "public";
  await commit();
  assert.equal(
    (await call("/work/test-entry")).status,
    entry.published ? 200 : 404,
  );
}
entry.slug = "renamed";
await commit();
assert.equal(
  (await call("/work/test-entry")).headers.get("location"),
  "/work/renamed",
);
assert.equal((await call("/api/draft", { data }, false)).status, 401);
console.log(
  "Password recovery, previews, unpublished changes, link-only, trash, restore and redirects OK",
);
import { migrate } from "../server/migrate";
import { initial as previous } from "../server/legacy";
import { schema } from "../server/schema";
const old = schema.parse(previous);
old.works.push({
  ...old.works[0],
  published: false,
  id: "private",
  slug: "private",
});
const migrated = migrate({ data: old });
assert.equal(migrated.works.length, 7);
assert.equal(migrated.works.at(-1)?.id, "private");
old.site.title = "Custom";
assert.equal(migrate({ data: old }).works.length, 3);

import { catalogue } from "../server/catalogue";
import { initial } from "../server/seed";
const fresh = catalogue(initial);
assert.equal(fresh.works.length, 10);
assert.equal(fresh.works.filter((w) => w.format === "archive").length, 6);
for (const project of fresh.works.slice(1)) {
  assert.deepEqual(
    project.blocks.map((b) => b.frame),
    fresh.works[0].blocks.map((b) => b.frame),
  );
  assert(
    project.blocks.every((b) =>
      b.media.every((m) => m.src.startsWith("art/gray")),
    ),
  );
}
assert.equal(fresh.site.banners?.length, 6);
assert.deepEqual(
  catalogue({
    ...fresh,
    site: {
      ...fresh.site,
      banners: ["art/pipe.webp", "art/f296.webp", "art/f298.webp"],
    },
  }).site.banners,
  fresh.site.banners,
);
fresh.site.banners = [];
fresh.works.splice(1, 1);
assert.deepEqual(catalogue(fresh).site.banners, []);
assert.equal(catalogue(fresh).works.length, 9);
console.log("Gallery, archive, empty templates and saved edits OK");
