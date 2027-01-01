import { catalogue } from "./catalogue";
import { writeFileSync } from "node:fs";
import { initial } from "./seed";
import { schema } from "./schema";
import { visible } from "../src/model";
import { html } from "./render";
const d = visible(schema.parse(catalogue(initial)));
for (const path of [
  "/",
  "/about",
  "/rd",
  ...d.works.map((p) => "/work/" + p.slug),
])
  if (!html(d, path, "https://localhost").includes("<main")) throw Error(path);
writeFileSync(
  "dist/robots.txt",
  "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: " +
    (process.env.URL || "https://sofia-pichevskaya.netlify.app") +
    "/sitemap.xml\n",
);
