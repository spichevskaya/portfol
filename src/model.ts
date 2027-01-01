export type Media = {
  src: string;
  alt: string;
  small?: string;
  caption?: string;
  poster?: string;
  focus?: number;
};
export type Block = {
  frame?: "wide" | "pair" | "tall" | "auto";
  hidden?: boolean;
  space?: number;
  dark?: boolean;
  kind: "image" | "video" | "group" | "slider" | "text";
  text: string;
  media: Media[];
};
export type Entry = {
  id: string;
  title: string;
  slug: string;
  heading?: string;
  state?: "link" | "hidden" | "trash" | "draft" | "public";
  format?: "wide" | "portrait" | "archive";
  page?: boolean;
  nav?: boolean;
  published: boolean;
  year?: string;
  category?: string;
  client?: string;
  role?: string;
  credits?: string;
  description?: string;
  info?: string;
  cover?: string;
  blocks: Block[];
  seo?: string;
  summary?: string;
  og?: string;
};
export type Site = {
  title: string;
  intro: string;
  banners?: string[];
  hero: string;
  logo: string;
  icon: string;
  bio: string;
  email: string;
  cv?: string;
  instagram?: string;
  telegram?: string;
  behance?: string;
  linkedin?: string;
  rd: string;
  seo: string;
  summary: string;
  og: string;
  regular?: string;
  medium?: string;
  bold?: string;
  links: { name: string; url: string }[];
  aboutTitle?: string;
  aboutSummary?: string;
  rdTitle?: string;
  rdSummary?: string;
};
export type Data = {
  library?: { src: string; name: string; small?: string }[];
  site: Site;
  works: Entry[];
  studies: Entry[];
};
export const isVideo = (u: string) => /\.(mp4|webm|mov)$/i.test(u);
export function visible(d: Data, path = ""): Data {
  const filter = (p: Entry) =>
    p.published &&
    (!p.state ||
      p.state === "public" ||
      (p.state === "link" && path === "/work/" + p.slug));
  const clean = (p: Entry) => ({
    ...p,
    blocks: p.blocks
      .filter((b) => !b.hidden)
      .map((b) => ({
        ...b,
        media: b.media.map((m) => ({
          ...m,
          small: d.library?.find((x) => x.src === m.src)?.small,
        })),
      })),
  });
  return {
    site: d.site,
    works: d.works.filter(filter).map(clean),
    studies: d.studies.filter(filter).map(clean),
  };
}
export function findPage(d: Data, path: string) {
  const project = d.works.find((p) => path === "/work/" + p.slug);
  const ok = ["/", "/about", "/rd"].includes(path) || !!project;
  return { project, ok };
}
export const fonts = (s: Site, base: string) =>
  (["regular", "medium", "bold"] as const)
    .map((k, i) =>
      s[k]
        ? '@font-face{font-family:Portfolio;src:url("' +
          base +
          s[k] +
          '");font-weight:' +
          [400, 500, 700][i] +
          ";font-display:swap}"
        : "",
    )
    .join("");
