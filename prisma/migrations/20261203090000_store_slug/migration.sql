-- Every store gets a public slug: the storefront moves from /do-kon to /<slug>.
ALTER TABLE "Store" ADD COLUMN "slug" TEXT;

-- Backfill from the store name ("Texno Chegirma" -> "texno-chegirma"). A name that gives an unusable slug
-- (too short, not starting with a letter, or reserved) falls back to "store-<last 6 of id>"; duplicates get "-2", "-3"...
WITH base AS (
  SELECT id,
         left(trim(BOTH '-' FROM regexp_replace(lower(name), '[^a-z0-9]+', '-', 'g')), 32) AS s
  FROM "Store"
),
checked AS (
  SELECT id,
         CASE
           WHEN s ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' AND length(s) >= 3
                AND s NOT IN ('admin', 'api', 'login', 'do-kon', 'figma-pos', 'models', 'sounds', 'platform', 'app',
                              'www', 's', 'store', 'stores', 'new', 'signup', 'register', 'logout', 'auth', 'account',
                              'settings', 'dashboard', 'billing', 'pricing', 'tariflar', 'about', 'contact', 'help',
                              'support', 'docs', 'blog', 'status', 'terms', 'privacy', 'offer', 'oferta', 'legal',
                              'static', 'assets', 'public', 'favicon', 'robots', 'sitemap', 'manifest', 'well-known',
                              'savdo')
           THEN s
           ELSE 'store-' || lower(right(id, 6))
         END AS s
  FROM base
),
numbered AS (
  SELECT id, s, row_number() OVER (PARTITION BY s ORDER BY id) AS n FROM checked
)
UPDATE "Store" st
SET slug = CASE WHEN numbered.n = 1 THEN numbered.s ELSE left(numbered.s, 29) || '-' || numbered.n END
FROM numbered
WHERE numbered.id = st.id;

ALTER TABLE "Store" ALTER COLUMN "slug" SET NOT NULL;

CREATE UNIQUE INDEX "Store_slug_key" ON "Store"("slug");
