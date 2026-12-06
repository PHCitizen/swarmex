import * as t from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { Elysia } from "elysia";
import { failure, securityHeaders } from "../http-response";
import { isNewsSourceUrl } from "./config";
import type { ManualNewsDraft, NewsItem } from "./index";

const draftSchema = t.Object(
  {
    sourceDisplayName: t.String({ pattern: "\\S" }),
    sourceUrl: t.String(),
    title: t.String({ pattern: "\\S" }),
  },
  { additionalProperties: false },
);

export function createManualNewsRoute(
  submit: (draft: ManualNewsDraft) => NewsItem,
) {
  return new Elysia().post(
    "/api/news/manual",
    async ({ request }) => {
      const fetchSite = request.headers.get("sec-fetch-site");
      if (
        request.headers.get("x-swarmex-manual-news") !== "1" ||
        (fetchSite && fetchSite !== "same-origin")
      ) {
        return failure(403, "Use the same-origin manual news page.");
      }
      const contentType = request.headers
        .get("content-type")
        ?.split(";")[0]
        .trim()
        .toLowerCase();
      if (contentType !== "application/json")
        return failure(415, "Expected JSON.");

      const draft: unknown = await request.json().catch(() => null);
      if (
        !Value.Check(draftSchema, draft) ||
        !isNewsSourceUrl(draft.sourceUrl.trim())
      ) {
        return failure(
          400,
          "Enter a source name, an absolute HTTP(S) source URL without credentials or a fragment, and a headline.",
        );
      }

      const item = submit({
        sourceDisplayName: draft.sourceDisplayName.trim(),
        sourceUrl: draft.sourceUrl.trim(),
        title: draft.title.trim(),
      });
      return Response.json(item, { status: 201, headers: securityHeaders });
    },
    { parse: "none" },
  );
}
