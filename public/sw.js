// Opens the till when the server can't be reached: keeps the page /app/kassa and its files on the device, and shows it
// in place of a page that doesn't come. That page holds no store data; it reads the till's own copy (lib/deviceCopy.ts).
// Answers of the server are never kept here. Registered by lib/offlineApp.ts, with the app's version in the address,
// so each release brings its own set of files.
const VERSION = new URL(self.location.href).searchParams.get("v") || "0";
const PREFIX = "till-";
const CACHE = PREFIX + VERSION;
const PAGE = "/app/kassa";
// The pages it can show besides the sale screen (components/pos/OfflineTill.tsx).
const SECTIONS = {
  "/admin/sotuvlar": "#sotuvlar",
  "/admin/kassa": "#kassa",
  "/admin/moliya": "#kirim-chiqim",
  "/admin/nasiya": "#nasiya",
  "/admin/mijozlar": "#mijozlar",
  "/admin/qarz-daftari": "#qarz-daftari",
  "/admin/ombor": "#mahsulotlar",
};

// A page that hasn't begun to arrive by then is taken as an outage.
const PAGE_WAIT_MS = 10_000;
const CHECK_WAIT_MS = 5_000;

self.addEventListener("install", (event) => {
  // The set being replaced serves until this one is complete; if a file is missing the browser tries again later.
  event.waitUntil(fill().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const others = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE);
      // The one before stays too: a window still open on it may yet ask for a file the server no longer has.
      await Promise.all(others.slice(0, -1).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const { pathname } = url;
  if (request.mode === "navigate") {
    if (pathname === PAGE) event.respondWith(kept(PAGE).then((page) => page || fetch(request)));
    else if (pathname === "/" || pathname === "/login" || pathname === "/admin" || pathname.startsWith("/admin/")) {
      event.respondWith(openPage(event));
    }
  } else if (/^\/(_next\/static|figma-pos|sounds)\//.test(pathname)) {
    event.respondWith(caches.match(pathname).then((file) => file || fetch(request)));
  }
});

const kept = (path) => caches.open(CACHE).then((cache) => cache.match(path));

async function openPage(event) {
  // Both asked at once, so that a normal visit isn't slowed down.
  const page = fetch(event.request, { signal: AbortSignal.timeout(PAGE_WAIT_MS) }).catch(() => null);
  const real = isOurServer();
  const res = await page;
  // A redirect (to sign in, say) can't be looked into: its status reads 0.
  if (res && res.status < 500 && (await real)) {
    // The browser may have thrown the files away since.
    event.waitUntil(kept(PAGE).then((saved) => saved || fill()).catch(() => undefined));
    return res;
  }
  if (await kept(PAGE)) return Response.redirect(PAGE + (SECTIONS[new URL(event.request.url).pathname] || ""));
  return res || Response.error();
}

/** Something else can answer under our name: a lost domain's page, or a café's sign-in page. */
async function isOurServer() {
  try {
    const res = await fetch("/api/version", { cache: "no-store", signal: AbortSignal.timeout(CHECK_WAIT_MS) });
    return res.ok && typeof (await res.json()).version === "string";
  } catch {
    return false;
  }
}

/** Saves the page with every file it names, and the files those name in turn. The page goes in last. */
async function fill() {
  const cache = await caches.open(CACHE);
  const page = await download(PAGE);
  const html = await page.clone().text();
  if (!html.includes('id="till-files"')) throw new Error("Not the till's page");
  const seen = new Set();
  let next = filesIn(html, PAGE);
  while (next.length) {
    const texts = await Promise.all(
      next.map(async (path) => {
        seen.add(path);
        const known = await caches.match(path);
        // Built files are named after their content, so one from an earlier set will do.
        const file = known && path.startsWith("/_next/") ? known : await download(path);
        await cache.put(path, file.clone());
        return /\.(js|css)$/.test(path) ? filesIn(await file.text(), path) : [];
      }),
    );
    next = [...new Set(texts.flat())].filter((path) => !seen.has(path));
  }
  await cache.put(PAGE, page);
}

async function download(path) {
  const res = await fetch(path, { cache: path.startsWith("/_next/") ? "default" : "no-store", credentials: "omit" });
  if (!res.ok || (path !== PAGE && (res.headers.get("content-type") || "").includes("text/html"))) {
    throw new Error(`${path}: ${res.status}`);
  }
  return res;
}

function filesIn(text, from) {
  const found = new Set();
  // In pages "/_next/static/chunks/a.js", in scripts also "static/chunks/a.js".
  for (const [, path] of text.matchAll(/(?:\/_next\/)?\b(static\/(?:chunks|media)\/[\w.~/-]+\.\w+)/g)) found.add("/_next/" + path);
  for (const [path] of text.matchAll(/\/(?:figma-pos|sounds)\/[\w.-]+\.\w+/g)) found.add(path);
  if (from.endsWith(".css")) {
    for (const [, path] of text.matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)) {
      found.add(new URL(path, self.location.origin + from).pathname);
    }
  }
  return [...found].filter((path) => !path.endsWith(".map"));
}
