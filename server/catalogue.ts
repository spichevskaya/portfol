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
// Apply once, on read. A saved empty sequence is an explicit choice.
export function catalogue(data: Data): Data {
  if (data.site.banners !== undefined) return data;
  const banners = data.site.hero
    ? [data.site.hero]
    : ["art/pipe.webp", "art/f296.webp", "art/f298.webp"];
  const result = { ...data, site: { ...data.site, banners } };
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
  const library = [...(data.library ?? [])];
  for (const item of [
    { src: banners[0], name: "Труба" },
    ...works.map((w) => ({ src: w.cover!, name: w.title })),
  ]) {
    if (!library.some((m) => m.src === item.src) && !item.src.includes("gray"))
      library.push(item);
  }
  return { ...result, works: [...works, ...extras], library };
}
