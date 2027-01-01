import { z } from "zod";
const text = z.string().max(8000),
  title = z.string().trim().min(1).max(170);
const path =
  /^(art\/[a-z\d-]+|media\/[a-f0-9-]{36})\.(svg|png|jpg|jpeg|webp|gif|avif|mp4|webm|pdf|woff2)$/;
const src = z.string().regex(path),
  optional = src.or(z.literal("")).optional();
const url = z.url({ protocol: /^https$/ }),
  social = url.or(z.literal("")).optional();
const img = src.regex(/\.(png|jpe?g|webp|gif|avif|svg)$/);
const font = src
  .regex(/\.woff2$/)
  .or(z.literal(""))
  .optional();
const item = z.object({
  src: src.regex(/\.(png|jpe?g|webp|gif|avif|svg|mp4|webm)$/),
  alt: text,
  poster: optional,
  focus: z.number().min(0).max(100).optional(),
  caption: text.optional(),
});
const block = z.object({
  frame: z.enum(["wide", "pair", "tall", "auto"]).optional(),
  hidden: z.boolean().optional(),
  space: z.number().min(0).max(240).optional(),
  dark: z.boolean().optional(),
  kind: z.enum(["image", "video", "group", "slider", "text"]),
  text,
  media: z.array(item).max(100),
});
const entry = z.object({
  id: title,
  title,
  slug: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .max(120),
  heading: text.optional(),
  state: z.enum(["link", "hidden", "trash", "draft", "public"]).optional(),
  format: z.enum(["wide", "portrait", "archive"]).optional(),
  page: z.boolean().optional(),
  nav: z.boolean().optional(),
  published: z.boolean(),
  year: text.optional(),
  category: text.optional(),
  client: text.optional(),
  role: text.optional(),
  credits: text.optional(),
  description: text.optional(),
  info: text.optional(),
  cover: optional,
  blocks: z.array(block).max(100),
  seo: text.optional(),
  summary: text.optional(),
  og: optional,
});
const collection = z
  .array(entry)
  .max(400)
  .refine(
    (a) =>
      new Set(a.map((e) => e.slug)).size === a.length &&
      new Set(a.map((e) => e.id)).size === a.length,
    "Повторяется адрес или идентификатор",
  );
export const schema = z
  .object({
    library: z.array(z.object({ src, name: text, small: optional })).optional(),
    works: collection,
    studies: collection,
    site: z.object({
      title,
      intro: text,
      banners: z.array(img).max(50).optional(),
      hero: img.or(z.literal("")),
      logo: img,
      icon: img,
      bio: text,
      email: z.email(),
      cv: src
        .regex(/\.pdf$/)
        .or(z.literal(""))
        .optional(),
      instagram: social,
      telegram: social,
      behance: social,
      linkedin: social,
      rd: title,
      seo: title,
      summary: text,
      og: img,
      regular: font,
      medium: font,
      bold: font,
      links: z.array(z.object({ name: title, url })),
      aboutTitle: text.optional(),
      aboutSummary: text.optional(),
      rdTitle: text.optional(),
      rdSummary: text.optional(),
    }),
  })
  .superRefine((d, ctx) => {
    for (const p of [...d.works, ...d.studies])
      if (p.published) {
        if (
          (!p.blocks.some((b) => !b.hidden) && !p.cover) ||
          p.blocks
            .filter((b) => !b.hidden)
            .some((b) => (b.kind === "text" ? !b.text.trim() : !b.media.length))
        )
          ctx.addIssue({
            code: "custom",
            message: "Заполните блоки перед публикацией — " + p.title,
          });
      }
  });
