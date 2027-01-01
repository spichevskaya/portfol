import { initial } from "./seed";
import type { Data, Entry } from "../src/model";

const grid = [
  ["fotodepartament", "Fotodepartament", "Identity", "f116"],
  ["incident-in-action", "Incident in action", "Layout", "c74"],
  ["vsosh", "VSOSH", "Identity", "c71"],
  ["wip", "WIP", "Packaging", "gray1"],
  ["dymshits-co", "Dymshits", "Identity", "c18"],
  ["daoshi", "Daoshi", "Packaging", "c25"],
  ["okno", "Okno", "Identity", "c20"],
  ["constructor", "Constructor", "3D", "c50"],
  ["aa-calendar", "AA calendar", "Print design", "c44"],
  ["japanese-remeniscences", "Japanese Remeniscences of AT", "Layout", "c38"],
];
const objects = ["brass", "tea", "surface", "basket", "clogs", "pencil"].map(
  (id, i) => ({
    src: "art/" + id + ".webp",
    name: ["Труба", "Daoshi", "Surface", "Корзина OKNO", "Сабо", "Пенал"][i],
  }),
);
const previous = ["art/pipe.webp", "art/f296.webp", "art/f298.webp"];
// Apply once, on read. A saved empty sequence is an explicit choice.
export function catalogue(data: Data): Data {
  const saved = data.site.banners;
  if (
    saved &&
    (saved.length !== previous.length ||
      saved.some((src, i) => src !== previous[i]))
  )
    return data;
  const library = [...(data.library ?? [])];
  for (const item of objects) {
    if (!library.some((m) => m.src === item.src)) library.push(item);
  }
  const banners =
    !saved && data.site.hero
      ? [data.site.hero]
      : objects.map((item) => item.src);
  const result = { ...data, library, site: { ...data.site, banners } };
  if (saved) return result;
  const known = initial.works;
  if (
    !known.every(
      (old, i) =>
        data.works[i]?.id === old.id &&
        data.works[i].slug === old.slug &&
        data.works[i].cover === old.cover &&
        data.works[i].title === old.title,
    )
  )
    return result;
  const extras = data.works.slice(known.length);
  const works: Entry[] = [];
  for (const [i, [id, title, category, key]] of grid.entries()) {
    const existing = data.works.find((w) => w.id === id);
    if (
      !known.some((w) => w.id === id) &&
      data.works.some((w) => w.id === id || w.slug === id)
    )
      continue;
    const entry = existing ?? {
      ...structuredClone(known[1]),
      id,
      slug: id,
      year: "",
    };
    const same =
      entry.blocks.length === 10 &&
      entry.blocks.every((b, j) => b.kind === known[0].blocks[j].kind);
    works.push({
      ...entry,
      title,
      heading: entry.heading ?? title.toLowerCase(),
      category:
        existing &&
        existing.category !== known.find((w) => w.id === id)?.category
          ? existing.category
          : category,
      cover: "art/" + key + (key === "gray1" ? ".svg" : ".webp"),
      format: i >= 4 ? "archive" : i === 1 ? "portrait" : "wide",
      blocks: same
        ? entry.blocks.map((b, j) => ({
            ...b,
            frame: b.kind === "group" ? "pair" : j === 8 ? "tall" : "wide",
          }))
        : entry.blocks,
    });
  }

  for (const item of [
    ...works.map((w) => ({ src: w.cover!, name: w.title })),
  ]) {
    if (!library.some((m) => m.src === item.src) && !item.src.includes("gray"))
      library.push(item);
  }
  return { ...result, works: [...works, ...extras], library };
}
