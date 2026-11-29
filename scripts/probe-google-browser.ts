import { chromium, firefox, type Browser } from "@playwright/test";

// Operator probe: no Google account, password or valid credential is used.
// A deliberately invalid authorization code must reach Firebase and be rejected.
// Merely opening Google's form is not callback acceptance.
const origin = new URL(process.env.SITE_URL || "https://arthq-tech.web.app");
if (origin.protocol !== "https:" || origin.username || origin.password) throw new Error("SITE_URL must be an HTTPS site origin without credentials.");
const engine = process.env.GOOGLE_PROBE_BROWSER === "firefox" ? firefox : chromium;
let browser: Browser | undefined;
const outcome = { site: origin.origin, providerAcceptedCallback: false, callbackDelivered: false, sameOriginHelper: false, reference: null as string | null, realLoginVerified: false };
try {
  browser = await engine.launch({ headless: true, ...(engine === chromium && process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}) });
  const context = await browser.newContext();
  const capture: { provider?: URL } = {};
  context.on("request", request => {
    const url = new URL(request.url());
    if (url.hostname === "accounts.google.com" && url.searchParams.has("redirect_uri") && url.searchParams.has("state")) capture.provider = url;
  });
  context.on("response", response => {
    const url = new URL(response.url());
    if (url.hostname === "identitytoolkit.googleapis.com" && url.pathname.endsWith("/accounts:signInWithIdp") && response.status() === 400) outcome.callbackDelivered = true;
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(new URL("/login", origin).href, { waitUntil: "networkidle", timeout: 30000 });
  const popupPromise = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  const popup = await popupPromise;
  await popup.waitForURL(url => url.hostname === "accounts.google.com", { timeout: 25000 });
  await popup.locator('input[name="identifier"]').waitFor({ timeout: 15000 });
  outcome.providerAcceptedCallback = true;
  if (!capture.provider) throw new Error("provider_request_missing");
  const callback = new URL(capture.provider.searchParams.get("redirect_uri")!);
  outcome.sameOriginHelper = callback.origin === origin.origin;
  callback.searchParams.set("state", capture.provider.searchParams.get("state")!);
  callback.searchParams.set("code", "arthq-invalid-authorization-code-probe");
  await popup.goto(callback.href, { waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {});
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline && !outcome.callbackDelivered && !(await page.getByText(/Sign-in reference:/).count())) await page.waitForTimeout(250);
  const reference = page.getByText(/Sign-in reference:/);
  if (await reference.count()) {
    const match = (await reference.textContent())?.match(/^Sign-in reference: (auth\/[a-z-]+)$/);
    outcome.reference = match?.[1] || null;
  }
} catch {
  // Raw browser errors may contain OAuth URLs/state. Emit fixed diagnostics only.
} finally {
  await browser?.close();
}
console.log(JSON.stringify(outcome));
if (!outcome.providerAcceptedCallback || !outcome.callbackDelivered || !outcome.sameOriginHelper) process.exitCode = 1;
