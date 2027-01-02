import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// One rule for every crawler, Meta's included (facebookexternalhit, meta-externalagent, facebookcatalog): they check the
// pages our ads open. A separate group for a crawler would replace this one for it, so don't add one without the same rules.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/platform"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
