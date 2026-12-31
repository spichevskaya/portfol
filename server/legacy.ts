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
const fd = work(
  "fotodepartament",
  "Fotodepartament",
  ["photo", "fd", "type"],
  "a cultural institution identity built around\nthe idea of photography as a way of framing reality",
);
fd.category = "cultural institution";
fd.info = ["Question", "Insight", "Viewfinder", "System"]
  .map(
    (k) =>
      k +
      "\nA new visual identity built around the idea of photography as a way of framing reality.",
  )
  .join("\n\n");
const trumpet = work(
  "trumpet",
  "Trumpet",
  ["horn", "0", "1", "2", "3", "4", "5", "6", "7"],
  "audio device inspired by magnificent Takuya nakamura",
);
trumpet.category = "cgi practice";
export const initial: Data = {
  site: {
    title: "Yo, this is Sofi",
    intro:
      "I make visual identities, among other things that require an eye and a bit of nerve",
    hero: "art/hero.png",
    logo: "art/logo.svg",
    icon: "art/icon.svg",
    bio: "I'm interested in the point where a strong idea becomes a distinct visual language. I care equally about what a piece of design communicates, how it behaves and how it makes people feel.\n\nMy practice moves between typography, CGI, editorial design and generative graphics. I prefer choosing the medium according to the idea rather than building an idea around a familiar medium.",
    email: "sofiapichevskaya@mail.ru",
    instagram: "https://www.instagram.com/s.pichevskaya/",
    telegram: "https://t.me/s_pichevskaya",
    rd: "untitled, unpublished but needed",
    seo: "Sofia Pichevskaya — Communication Designer",
    summary:
      "Visual identities, typography, CGI, editorial design and generative graphics by Sofia Pichevskaya.",
    og: "art/photo.webp",
    links: [],
  },
  works: [fd, trumpet],
  studies: ["horn", "cube", "mess"].map((k, i) => ({
    ...work(k, ["Nakamura trumpet", "Cubric", "01 1"][i], [k], ""),
    blocks: [
      {
        kind: "image",
        text: "",
        media: [
          {
            src: "art/" + k + ".webp",
            alt: ["Green trumpet", "Geometric study", "01 1"][i],
          },
        ],
      },
    ],
  })),
};
