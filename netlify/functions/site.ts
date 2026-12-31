import { getStore } from "@netlify/blobs";
import { handle } from "../../server/handler";
export default async (req: Request, ctx: { ip: string }) => {
  const store = getStore({ name: "portfolio", consistency: "strong" });
  return handle(
    req,
    {
      async read(k) {
        const r = await store.getWithMetadata(k, { type: "arrayBuffer" });
        return r ? { bytes: new Uint8Array(r.data), etag: r.etag! } : null;
      },
      async put(k, b, match) {
        const opt =
          match === undefined
            ? {}
            : match
              ? { onlyIfMatch: match }
              : { onlyIfNew: true };
        return (await store.set(k, new Uint8Array(b).buffer, opt)).modified;
      },
    },
    ctx.ip,
  );
};
