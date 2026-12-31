import type { Data, Entry } from "../src/model";
const work = (
  id: string,
  title: string,
  media: string[],
  description: string,
): Entry => ({
  id,
  slug: id,
  title,
  published: true,
  description,
  year: id === "trumpet" ? "2026" : "2025",
  blocks: [
    {
      kind: "slider",
      text: "",
      media: media.map((src, i) => ({
        src: "art/" + src + ".webp",
        alt: title + " — " + (i + 1),
      })),
    },
  ],
});

const projects = [
  [
    "fotodepartament",
    "Fotodepartament",
    "2026",
    "identity, cultural institution",
    "21",
  ],
  [
    "incident-in-action",
    "Incident in action",
    "2026",
    "layout, visual research",
    "33",
  ],
  ["dymshits-co", "Dymshits & co.", "2025", "consulting, identity", "45"],
  ["daoshi", "Daoshi", "2024", "packaging, chinese tea", "57"],
  ["okno", "Okno", "2024", "identity, fashion", "70"],
  ["aa-calendar", "AA calendar", "2024", "print design, pro bono", "96"],
].map(
  ([id, title, year, category, key]) =>
    ({
      ...work(id, title, [], ""),
      year,
      category,
      cover: "art/f" + key + ".webp",
      blocks: [],
    }) as Entry,
);
const fd = projects[0];
const labels = [
  "Viewfinder",
  "Monogram",
  "Wordmark",
  "Art Weekend",
  "Artistic method",
  "Attention Hub",
  "The Routes",
  "Letterhead",
  "Posters",
  "Tote bag",
  "Socks",
  "Camera strap",
  "Outdoor campaign",
];
fd.blocks = [
  [116],
  [136, 169],
  [191],
  [193],
  [197],
  [202, 204],
  [207],
  [212, 221],
  [227],
  [247],
].map((row) => ({
  kind: row.length > 1 ? "group" : "image",
  text: "",
  media: row.map((i) => ({ src: "art/f" + i + ".webp", alt: labels.shift()! })),
}));
fd.heading = "fotodapertament";
fd.info = ["Question", "Insight", "Viewfinder", "System", "Viewfinder"]
  .map(
    (k) =>
      k +
      "\nA new visual identity built around the idea of photography as a way of framing reality.",
  )
  .join("\n\n");
for (const project of projects.slice(1)) {
  project.blocks = fd.blocks.map((block, index) => ({
    ...block,
    media: block.media.map((_, j) => ({
      alt: "",
      src:
        "art/gray" +
        (block.kind === "group" ? 2 + j : index === 8 ? 4 : 1) +
        ".svg",
    })),
  }));
  project.info = "Question\n\nInsight\n\nViewfinder\n\nSystem\n\nViewfinder";
}
export const initial: Data = {
  site: {
    title: "Yo, this is Sofi",
    intro:
      "I make visual identities, among other things that require an eye and a bit of nerve",
    hero: "art/f4.webp",
    logo: "art/union.svg",
    icon: "art/union.svg",
    bio: "I'm interested in the point where a strong idea becomes a distinct visual language. I care equally about what a piece of design communicates, how it behaves and how it makes people feel.\n\nMy practice moves between typography, CGI, editorial design and generative graphics. I prefer choosing the medium according to the idea rather than building an idea around a familiar medium.",
    email: "sofiapichevskaya@mail.ru",
    rd: "untitled, unpublished but needed",
    seo: "Sofia Pichevskaya — Communication Designer",
    summary:
      "Visual identities, typography, CGI, editorial design and generative graphics by Sofia Pichevskaya.",
    og: "art/f21.webp",
    links: [],
  },
  works: projects,
  studies: ["f294", "f296", "f298"].map((k, i) => ({
    ...work(k, ["Nakamura trumpet", "Cubric", "Sculpture"][i], [k], ""),
    blocks: [
      {
        kind: "image",
        text: "",
        media: [
          {
            src: "art/" + k + ".webp",
            alt: ["Green trumpet", "Geometric study", "Gold sculpture on red"][
              i
            ],
          },
        ],
      },
    ],
  })),
};
initial.library = [...initial.works, ...initial.studies].flatMap((p) =>
  [p.cover, ...p.blocks.flatMap((b) => b.media.map((m) => m.src))]
    .filter((src): src is string => !!src && !src.includes("gray"))
    .map((src, i) => ({ src, name: p.title + " · " + (i + 1) })),
);
