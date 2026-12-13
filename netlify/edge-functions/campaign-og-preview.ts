import type { Context } from "@netlify/edge-functions";
import { handleCampaignRequest } from "./lib/campaign-og-core.ts";

/**
 * campaign-og-preview
 * Edge Function dedicada exclusivamente a /campana/* y /campana.
 * Mantiene total aislamiento respecto a og-preview.ts (negocios y sorteos).
 */
export default async (req: Request, context: Context) => {
  const response = await handleCampaignRequest(req);
  if (response) {
    return response;
  }
  return context.next();
};
