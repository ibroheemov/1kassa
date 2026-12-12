// Takes the phone screenshots shown on the landing page from the real app, signed in to the made-up demo store
// (run scripts/demo-store.ts first, with the dev server up).
//   node scripts/shoot-landing-screens.mjs [only-these-names]
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT = "public/landing";
// An iPhone screen of 393×852, less the 54pt status bar and the 20pt home indicator that the landing page draws itself.
const WIDTH = 393;
const HEIGHT = 778;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Clicks the first visible button or link whose text or label matches.
const click = (pattern) => `(() => {
  const el = [...document.querySelectorAll("button, a, [role=button]")].find(
    (e) => e.getClientRects().length > 0 && ${pattern}.test((e.getAttribute("aria-label") || "") + " " + e.textContent));
  if (!el) return "missing button";
  el.click();
  return "ok";
})()`;

// Types into the till's search box and picks the first product found.
const add = (name) => [
  `(() => {
    const input = document.querySelector('[aria-label="Mahsulot qidirish"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "${name}");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    return "typed ${name}";
  })()`,
  click(`/${name}/i`),
];
// The first step only waits: the product list is still loading just after the page opens.
const CART = ["true", "true", "true", ...add("Dazmol"), ...add("Fen Sonifer"), ...add("Choy termos")];

const SHOTS = [
  { name: "cart", path: "/admin", steps: CART },
  { name: "pay", path: "/admin", steps: [...CART, click("/To.lovga/"), click("/^\\s*Naqd\\s*$/")] },
  { name: "drafts", path: "/admin", steps: [click("/Qoralamalar va/"), click("/^\\s*Kechiktirilganlar/")] },
  { name: "cash", path: "/admin/kassa" },
  { name: "sales", path: "/admin/sotuvlar" },
  { name: "report", path: "/admin/moliya" },
  { name: "branches", path: "/admin/filiallar" },
  // The storefront header draws one fixed logo for every store; show the demo shop's own name without it.
  { name: "shop", path: "/baraka-savdo-demo", steps: [`(document.querySelector("header img")?.remove(), "logo hidden")`] },
];

const profile = mkdtempSync(join(tmpdir(), "shoot-"));
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });

try {
  let port;
  for (let i = 0; !port && i < 100; i++) {
    await sleep(100);
    try { port = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch {}
  }
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));

  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    pending.get(msg.id)?.(msg);
    pending.delete(msg.id);
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      pending.set(++id, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
      ws.send(JSON.stringify({ id, method, params }));
    });
  const run = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result.value;
  const open = async (path) => {
    await send("Page.navigate", { url: BASE + path });
    await sleep(4500);
  };

  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: WIDTH, height: HEIGHT, deviceScaleFactor: 3, mobile: true });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await send("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });

  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
  await open("/login");
  // The app's own switch for the light theme, so the screens sit well on the light page.
  await run(`localStorage.setItem("savdo_theme", "light")`);
  const status = await run(`fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ phone: "+998900000001", password: "demo1234" }) }).then((r) => r.status)`);
  if (status !== 200) throw new Error(`Could not sign in to the demo store (${status})`);

  mkdirSync(OUT, { recursive: true });
  const only = process.argv.slice(2);
  for (const shot of SHOTS.filter((s) => !only.length || only.includes(s.name))) {
    await open(shot.path);
    // The dev server's own badge is not part of the app.
    await run(`document.head.insertAdjacentHTML("beforeend", "<style>nextjs-portal{display:none!important}</style>")`);
    for (const step of shot.steps ?? []) {
      console.log(shot.name, await run(step));
      await sleep(900);
    }
    const { data } = await send("Page.captureScreenshot", { format: "webp", quality: 88 });
    writeFileSync(join(OUT, `${shot.name}.webp`), Buffer.from(data, "base64"));
    console.log("saved", shot.name, await run("location.pathname"));
  }
  ws.close();
} finally {
  chrome.kill();
  await sleep(500);
  rmSync(profile, { recursive: true, force: true });
}
