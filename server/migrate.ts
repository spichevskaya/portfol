import { isDeepStrictEqual } from "node:util";
import { initial as previous } from "./legacy";
import { initial } from "./seed";
import { visible, type Data } from "../src/model";

// Only upgrade an unchanged public catalogue. Keep private entries in the editor.
export function migrate(record?: { migrated?: boolean; data: Data }): Data {
  if (!record?.data) return initial;
  const old = record.data;
  if (record.migrated || !isDeepStrictEqual(visible(old), visible(previous)))
    return old;
  const merge = (key: "works" | "studies") => {
    const result = [...initial[key]];
    for (const hidden of old[key].filter((p) => !p.published)) {
      const copy = { ...hidden };
      while (result.some((p) => p.id === copy.id)) copy.id += "-old";
      while (result.some((p) => p.slug === copy.slug)) copy.slug += "-old";
      result.push(copy);
    }
    return result;
  };
  return { ...initial, works: merge("works"), studies: merge("studies") };
}
