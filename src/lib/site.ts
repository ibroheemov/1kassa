/** The public address of the site: link previews, robots.txt and the sitemap all build their URLs from it. */
export const SITE_URL = "https://1kassa.uz";

/**
 * The link preview of the public pages. Named in each page and not placed as app/opengraph-image, which every store's
 * own page (/[slug]) would inherit.
 */
export const OG_IMAGE = { url: "/landing/og.png", width: 1200, height: 630, type: "image/png", alt: "1kassa — do‘kon boshqaruv tizimi" };
