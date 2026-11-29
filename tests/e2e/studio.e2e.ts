import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { defaultSettings } from "../../shared/business";
import { showcase } from "../../shared/showcase";
test.beforeEach(async ({ page }) => {
  await page.route("**/api/site", (route) =>
    route.fulfill({
      json: {
        ...defaultSettings,
        socials: defaultSettings.socials.filter((s) => s.enabled),
        checkoutAvailable: false,
        assistantAvailable: true,
      },
    }),
  );
  await page.route("**/api/content", (route) =>
    route.fulfill({ json: showcase }),
  );
  await page.route("**/api/content/*", (route) => {
    const slug = route.request().url().split("/").pop();
    const project = showcase.find((p) => p.slug === slug);
    return route.fulfill({
      status: project ? 200 : 404,
      json: project || { error: "Not found" },
    });
  });
  await page.route("**/api/messages?*", (route) => route.fulfill({ json: [] }));
});
test("home communicates services and has no horizontal overflow", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Your next idea/ }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "ArtHQ home" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "rafalwebcraft.online" }),
  ).toHaveAttribute("href", "https://rafalwebcraft.online");
  await expect(
    page.getByRole("button", { name: "Learn about Websites", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
test("service details open accessibly, close with Escape, and link to Geraki", async ({
  page,
}) => {
  await page.goto("/services");
  const button = page.getByRole("button", {
    name: "Learn about Bots & automation",
  });
  await button.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("heading", { name: "Bots & automation" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(button).toBeFocused();
  await button.click();
  await page.getByRole("link", { name: "Discuss your idea" }).click();
  await expect(page).toHaveURL(/\/start\?service=bots/);
});
test("Geraki responds, preserves conversation on navigation, and can be cleared", async ({
  page,
}) => {
  await page.route("**/api/geraki/chat", (route) =>
    route.fulfill({
      json: {
        content: "What should your website help customers do?",
        model: "MiniMaxAI/MiniMax-M3",
      },
    }),
  );
  await page.goto("/start");
  await page
    .getByLabel("Your message to Geraki")
    .fill("I need a business website.");
  await page.getByRole("button", { name: "Send message", exact: true }).click();
  await expect(page.getByRole("log")).toContainText(
    "What should your website help customers do?",
  );
  await page.reload();
  await expect(page.getByRole("log")).toContainText(
    "I need a business website.",
  );
  await page.getByRole("button", { name: "Clear conversation" }).click();
  await expect(page.getByRole("log")).not.toContainText(
    "I need a business website.",
  );
});
test("Geraki provider failure offers contact without claiming success", async ({
  page,
}) => {
  await page.route("**/api/geraki/chat", (route) =>
    route.fulfill({
      status: 503,
      json: { error: "Geraki is temporarily unavailable." },
    }),
  );
  await page.goto("/start");
  await page.getByLabel("Your message to Geraki").fill("Hello");
  await page.getByRole("button", { name: "Send message", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "temporarily unavailable",
  );
  await expect(
    page.getByRole("alert").getByRole("link", { name: "Contact the team" }),
  ).toBeVisible();
});
test("contact submits business requirements and shows confirmation", async ({
  page,
}) => {
  let submitted: any;
  await page.route("**/api/contact", (route) => {
    submitted = route.request().postDataJSON();
    return route.fulfill({
      status: 201,
      json: { id: "test", message: "Received" },
    });
  });
  await page.goto("/contact");
  await page.getByLabel("Your name", { exact: true }).fill("Test customer");
  await page.getByLabel("Email address").fill("client@example.test");
  await page.getByLabel("What can we help with?").selectOption("apps");
  await page.getByLabel("Your idea").fill("A booking app for my business");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Send your message" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Your message is with the team",
  );
  expect(submitted.serviceId).toBe("apps");
  expect(submitted.consent).toBe(true);
});
test("portfolio uses verified sources without inventing live demo links", async ({
  page,
}) => {
  await page.goto("/projects/sofer");
  await expect(
    page.getByRole("heading", { name: "A little help. A new language." }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "View project source" }),
  ).toHaveAttribute("href", "https://github.com/RafalW3bCraft/sofer");
  await expect(page.getByRole("link", { name: "Visit live site" })).toHaveCount(
    0,
  );
});
test("all retained public pages render, private areas require sign-in", async ({
  page,
}) => {
  for (const url of [
    "/services",
    "/projects",
    "/process",
    "/blog",
    "/contact",
    "/community",
    "/privacy",
    "/terms",
    "/refunds",
    "/orders",
    "/login",
    "/admin",
    "/not-a-page",
  ]) {
    await page.goto(url);
    await expect(page.locator("main h1").first()).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "This space is for the team." }),
  ).toBeVisible();
});
test("blog filters explain empty results and distinguish failures from missing pages", async ({
  page,
}) => {
  const article = {
    ...showcase[0],
    id: "article",
    slug: "test-article",
    kind: "article",
    title: "A useful article",
    body: "Article body",
    published: true,
  };
  await page.route("**/api/content", (route) =>
    route.fulfill({ json: [article] }),
  );
  await page.goto("/blog");
  await expect(
    page.getByRole("heading", { name: "A useful article" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Reports", exact: true }).click();
  await expect(page.getByText("No reports published yet.")).toBeVisible();
  await page.route("**/api/content/test-article", (route) =>
    route.fulfill({
      status: 503,
      json: { error: "Articles are temporarily unavailable." },
    }),
  );
  await page.goto("/blog/test-article");
  await expect(page.getByRole("alert")).toContainText(
    "temporarily unavailable",
  );
  await page.route("**/api/content/test-article", (route) =>
    route.fulfill({ json: article }),
  );
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByRole("heading", { name: "A useful article" }),
  ).toBeVisible();
  await expect(page.getByText("Article body", { exact: true })).toBeVisible();
});
test("homepage, service dialogs, and contact meet automated accessibility checks", async ({
  page,
}) => {
  for (const url of ["/", "/services", "/contact", "/start"]) {
    await page.goto(url);
    await page.locator("main h1").waitFor();
    if (url === "/services")
      await page
        .getByRole("button", { name: "Learn about Websites", exact: true })
        .click();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      results.violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => n.target),
      })),
    ).toEqual([]);
  }
});

// These browser tests simulate identity and API responses. Server authorization and
// payment verification are separately covered by business.test.ts.
async function signIn(page: import("@playwright/test").Page, admin = false, returnTo?: string) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    sub: "browser-user",
    user_id: "browser-user",
    email: "client@example.test",
    email_verified: true,
    admin,
    iat: now,
    exp: now + 3600,
    auth_time: now,
    aud: "demo-rafal",
    iss: "https://securetoken.google.com/demo-rafal",
    firebase: { sign_in_provider: "password", identities: {} },
  };
  const token = `${Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url")}.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.test`;
  await page.route("https://identitytoolkit.googleapis.com/**", (route) =>
    route.fulfill({
      json: route.request().url().includes("accounts:lookup")
        ? {
            users: [
              {
                localId: "browser-user",
                email: payload.email,
                emailVerified: true,
                displayName: "Test client",
                providerUserInfo: [
                  {
                    providerId: "password",
                    email: payload.email,
                    federatedId: payload.email,
                  },
                ],
              },
            ],
          }
        : {
            idToken: token,
            refreshToken: "test-refresh",
            expiresIn: "3600",
            localId: "browser-user",
            email: payload.email,
            registered: true,
          },
    }),
  );
  await page.goto(`/login?next=${encodeURIComponent(returnTo ?? (admin ? "/admin" : "/orders"))}`);
  await page.getByLabel("Email", { exact: true }).fill(payload.email);
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function mockGooglePopup(page: import("@playwright/test").Page, code: string | null) {
  await page.addInitScript(value => { (window as any).qaGoogleErrorCode = value; }, code);
  await page.route("**/src/lib/firebase.ts*", async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/export const googleRedirectAvailable = [^;]+;/, "export const googleRedirectAvailable = true;");
    await route.fulfill({ response, body });
  });
  await page.route("**/node_modules/.vite/deps/firebase_auth.js*", async route => {
    const url = new URL(route.request().url());
    if (url.searchParams.has("qa_original")) return route.continue();
    url.searchParams.set("qa_original", "1");
    await route.fulfill({ contentType: "application/javascript", body: `
      export * from ${JSON.stringify(url.pathname + url.search)};
      export async function signInWithPopup() {
        throw Object.assign(new Error("private provider detail"), { code: window.qaGoogleErrorCode, customData: { email: "private@example.test" } });
      }
      export async function linkWithPopup(user) {
        if (window.qaGoogleErrorCode) throw { code: window.qaGoogleErrorCode };
        window.qaGoogleLinkedUid = user.uid;
        user.providerData.push({ providerId: "google.com", uid: "qa-google", email: user.email });
        const originalToken = user.getIdToken.bind(user);
        user.getIdToken = async force => { window.qaGoogleForcedRefresh = force; return originalToken(false); };
        return { user };
      }
      export async function reload() {}
      export async function signInWithRedirect() { window.qaGoogleRedirectStarted = true; }
      export async function linkWithRedirect(user) { window.qaGoogleRedirectLinkedUid = user.uid; }
      export async function getRedirectResult() {
        const scenario = new URL(location.href).searchParams.get("qaRedirect");
        if (scenario === "error") throw { code: "auth/network-request-failed", message: "private provider detail" };
        if (scenario === "success") return { operationType: "signIn", user: { uid: "browser-user" } };
        return null;
      }
    ` });
  });
}

for (const [code, hint] of [
  ["auth/popup-blocked", "Allow pop-ups"],
  ["auth/unauthorized-domain", "website address"],
  ["auth/network-request-failed", "connection"],
  ["auth/account-exists-with-different-credential", "Connect Google"],
]) test(`Google sign-in explains ${code} and preserves email input`, async ({ page }) => {
  await mockGooglePopup(page, code);
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("entered@example.test");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByText(hint, { exact: false })).toBeVisible();
  await expect(page.getByText(`Sign-in reference: ${code}`)).toBeVisible();
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("entered@example.test");
  await expect(page.getByText(/private provider detail|private@example.test/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
});

test("a cancelled Google popup can be retried without stale errors", async ({ page }) => {
  await mockGooglePopup(page, "auth/popup-closed-by-user");
  await page.goto("/login");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByText(/window closed/)).toBeVisible();
  await page.evaluate(() => { (window as any).qaGoogleErrorCode = "auth/popup-blocked"; });
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByText(/Allow pop-ups/)).toBeVisible();
  await expect(page.getByText(/window closed/)).toHaveCount(0);
});

test("a closed popup offers explicit full-page recovery without automatically redirecting", async ({ page }, testInfo) => {
  await mockGooglePopup(page, "auth/popup-closed-by-user");
  await page.goto("/login");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  const recovery = page.getByRole("button", { name: "Use full-page Google sign-in" });
  await expect(recovery).toBeVisible();
  await expect(page.getByRole("button", { name: "Discuss your project with Geraki" })).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).qaGoogleRedirectStarted)).toBeUndefined();
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 950 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.screenshot({ path: `/tmp/arthq-google-recovery-${testInfo.project.name}-${width}.png` });
  }
  await page.getByRole("button", { name: "Continue with Google" }).focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
  await expect(recovery).toBeFocused();
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => (window as any).qaGoogleRedirectStarted)).toBe(true);
});

test("full-page account linking retains the signed-in identity", async ({ page }) => {
  await mockGooglePopup(page, "auth/popup-blocked");
  await page.route("**/api/orders", route => route.fulfill({ json: [] }));
  await signIn(page);
  await expect(page).toHaveURL(url => url.pathname === "/orders");
  await page.goto("/login?next=/admin");
  await page.getByRole("button", { name: "Connect Google", exact: true }).click();
  await page.getByRole("button", { name: "Connect Google without a popup" }).click();
  expect(await page.evaluate(() => (window as any).qaGoogleRedirectLinkedUid)).toBe("browser-user");
});

test("a Google redirect return completes navigation and reports safe return failures", async ({ page }) => {
  await mockGooglePopup(page, null);
  await page.route("**/api/orders", route => route.fulfill({ json: [] }));
  await signIn(page);
  await expect(page).toHaveURL(url => url.pathname === "/orders");
  await page.goto("/login?next=/orders&qaRedirect=success");
  await expect(page).toHaveURL(url => url.pathname === "/orders");
  await page.goto("/login?next=/orders&qaRedirect=error");
  await expect(page.getByText("Sign-in reference: auth/network-request-failed")).toBeVisible();
  await expect(page.getByText("private provider detail")).toHaveCount(0);
});

test("a password account explicitly connects Google without changing identity", async ({ page }) => {
  await mockGooglePopup(page, null);
  await page.route("**/api/orders", route => route.fulfill({ json: [] }));
  await signIn(page);
  await expect(page).toHaveURL(url => url.pathname === "/orders");
  await page.goto("/login?next=/admin");
  await page.getByRole("button", { name: "Connect Google", exact: true }).click();
  await expect(page.getByText(/Google is connected to your existing ArtHQ account/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Connect Google", exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).qaGoogleLinkedUid)).toBe("browser-user");
  expect(await page.evaluate(() => (window as any).qaGoogleForcedRefresh)).toBe(true);
  await expect(page.getByRole("link", { name: "Continue", exact: true })).toHaveAttribute("href", "/admin");
});

test("admin can edit packages without changing their identity and save a report draft", async ({
  page,
}) => {
  const packageItem = {
    id: "business-site",
    name: "Business website",
    serviceId: "websites",
    description: "A simple business website.",
    includes: ["Five pages"],
    priceINR: 10000,
    published: true,
  };
  const overview = {
    settings: { ...defaultSettings, packages: [packageItem] },
    content: [] as any[],
    orders: [],
    inquiries: [],
    messages: [],
    reports: [],
    readiness: {},
  };
  await page.route("**/api/admin/overview", (route) =>
    route.fulfill({ json: overview }),
  );
  await page.route("**/api/admin/settings", (route) => {
    overview.settings = route.request().postDataJSON();
    return route.fulfill({ json: overview.settings });
  });
  await page.route("**/api/admin/content", (route) => {
    const item = { ...route.request().postDataJSON(), id: "report-test" };
    overview.content.push(item);
    return route.fulfill({ status: 201, json: item });
  });
  await signIn(page, true);
  await expect(
    page.getByRole("heading", { name: "Your studio, at a glance." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Packages", exact: true }).click();
  await page
    .getByRole("button", { name: "Edit Business website", exact: true })
    .click();
  await page
    .getByLabel("Name", { exact: true })
    .fill("Updated website package");
  await expect(page.getByLabel("Package ID", { exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Save package", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: /Updated website package/ }),
  ).toBeVisible();
  expect(overview.settings.packages).toHaveLength(1);
  expect(overview.settings.packages[0].id).toBe("business-site");
  await page.getByRole("button", { name: "Content", exact: true }).click();
  await page.getByRole("button", { name: "New content", exact: true }).click();
  await page.getByLabel("Content type").selectOption("report");
  await page.getByLabel("Title", { exact: true }).fill("A useful report");
  await page.getByLabel("Page address").fill("useful-report");
  await page.getByLabel("Short description").fill("Useful business insights.");
  await page
    .getByLabel("Article / report / project story")
    .fill("A plain-language report for business owners.");
  await page.getByRole("button", { name: "Save content", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "A useful report", exact: true }),
  ).toBeVisible();
  expect(overview.content[0].published).toBe(false);
  expect(overview.content[0].kind).toBe("report");
});

test("signed-in client reviews a package, saves a brief, and sees the booking amount", async ({
  page,
}) => {
  const orders: any[] = [];
  const packageItem = {
    id: "website",
    name: "Business website",
    serviceId: "websites",
    description: "A website for your business.",
    includes: ["Five pages"],
    priceINR: 10000,
    published: true,
  };
  await page.route("**/api/site", (route) =>
    route.fulfill({
      json: {
        ...defaultSettings,
        packages: [packageItem],
        checkoutAvailable: true,
        paymentMode: "test",
        assistantAvailable: true,
        refundPolicy: "Test refund terms.",
      },
    }),
  );
  await page.route("**/api/orders", (route) => {
    if (route.request().method() === "POST")
      orders.push({
        id: "browser-order",
        clientId: "browser-user",
        brief: route.request().postDataJSON(),
        packageName: packageItem.name,
        status: "booking",
        bookingCredited: true,
        refundPolicy: "Test refund terms.",
        payments: { booking: { amount: 50000, state: "ready" } },
      });
    return route.fulfill({
      status: route.request().method() === "POST" ? 201 : 200,
      json: route.request().method() === "POST" ? orders[0] : orders,
    });
  });
  await signIn(page);
  await expect(
    page.getByRole("heading", { name: "Good things in progress." }),
  ).toBeVisible();
  await page.goto("/start");
  await page
    .getByRole("button", { name: "Prepare my brief", exact: true })
    .click();
  await page.getByLabel("Your name", { exact: true }).fill("Test client");
  await page
    .getByLabel("Package discussed with Geraki")
    .selectOption("website");
  await page
    .getByLabel("Your requirements")
    .fill("A five-page website for a local shop.");
  await page.getByLabel("Budget", { exact: true }).fill("₹10,000");
  await page.getByLabel("Preferred timeline").fill("Four weeks");
  await page.getByRole("checkbox").check();
  await expect(page.getByText("Test checkout: payments are simulated. No real money is charged.")).toBeVisible();
  await page
    .getByRole("button", { name: "Save brief & continue to booking" })
    .click();
  await expect(page).toHaveURL(/\/orders$/);
  await expect(
    page.getByRole("heading", { name: "₹500.00", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Review & pay" }),
  ).toBeVisible();
  expect(orders[0].brief.packageId).toBe("website");
  expect(orders[0].brief.consent).toBe(true);
  await expect(page.getByText("Test checkout: payments are simulated. No real money is charged.")).toBeVisible();
});

test("existing projects disable payment when site checkout is unavailable", async ({ page }) => {
  await page.route("**/api/orders", route => route.fulfill({ json: [{
    id: "unavailable-order", clientId: "browser-user", packageName: "Existing website",
    brief: { requirements: "A saved business website brief." }, status: "booking",
    payments: { booking: { amount: 50000, state: "ready" } },
  }] }));
  await signIn(page);
  await expect(page.getByRole("heading", { name: "Existing website" })).toBeVisible();
  await expect(page.getByText(/Online payments are currently unavailable/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Review & pay" })).toBeDisabled();
});

test("compact chat opens in place, traps focus, retries once, and continues on the full page", async ({ page }, testInfo) => {
  const requests: any[] = [];
  await page.route("**/api/geraki/chat", (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill(requests.length === 1
      ? { status: 503, json: { error: "Geraki is temporarily unavailable." } }
      : { json: { content: "Let’s plan your shop website.", model: "MiniMaxAI/MiniMax-M3" } });
  });
  await page.goto("/");
  const launcher = page.getByRole("button", { name: "Discuss your project with Geraki" });
  await launcher.click();
  const dialog = page.getByRole("dialog", { name: "Chat with Geraki" });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await expect(dialog.getByLabel("Your message to Geraki")).toBeFocused();
  await dialog.getByLabel("Your message to Geraki").fill("A shop website, please.");
  await dialog.getByRole("button", { name: "Send message", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("temporarily unavailable");
  await dialog.getByRole("button", { name: "Try again" }).click();
  await expect(dialog.getByRole("log")).toContainText("Let’s plan your shop website.");
  expect(requests[1]).toEqual(requests[0]);
  await expect(dialog.getByText("A shop website, please.", { exact: true })).toHaveCount(1);
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("chat-popup.png") });
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press("Tab");
    const activeElement = await page.evaluate(() => ({
      tag: document.activeElement?.tagName,
      label: document.activeElement?.getAttribute("aria-label"),
      dialogOpen: document.querySelector("dialog")?.open,
    }));
    expect(
      await dialog.evaluate((element) => element.contains(document.activeElement)),
      `Focus escaped the chat dialog: ${JSON.stringify(activeElement)}`,
    ).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(launcher).toBeFocused();
  await launcher.click();
  await dialog.getByRole("link", { name: "Open full conversation" }).click();
  await expect(page).toHaveURL(/\/start$/);
  await expect(page.getByRole("log")).toContainText("Let’s plan your shop website.");
  await page.getByRole("button", { name: "Clear conversation" }).click();
  await expect(page.getByRole("log")).not.toContainText("shop website");
});

test("chat repairs corrupt saved history and stays within the API context limit", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("geraki-chat", "[null]"));
  await page.goto("/start");
  await expect(page.getByRole("log")).toContainText("Hi, I’m Geraki");
  let payload: any;
  await page.route("**/api/geraki/chat", (route) => {
    payload = route.request().postDataJSON();
    return route.fulfill({ json: { content: "A short reply.", model: "MiniMaxAI/MiniMax-M3" } });
  });
  for (let i = 0; i < 5; i++) {
    await page.getByLabel("Your message to Geraki").fill("a".repeat(4000));
    await page.getByRole("button", { name: "Send message", exact: true }).click();
    await expect(page.getByRole("log").getByText("A short reply.", { exact: true })).toHaveCount(i + 1);
  }
  expect(payload.messages.reduce((sum: number, m: any) => sum + m.content.length, 0)).toBeLessThanOrEqual(18000);
  expect(payload.messages.at(-1).role).toBe("user");
});

test("each blog entry opens, search and kind filters combine, and wrong-section links redirect", async ({ page }) => {
  const articles = ["article", "report"].map((kind, i) => ({
    ...showcase[0], id: `post-${i}`, slug: `insight-${i}`, kind,
    title: i ? "Automation report" : "Planning a website",
    excerpt: i ? "Automation observations" : "A project checklist",
    body: `## Useful insight ${i}\n\nA readable article with [contact](/contact).`,
    sourceUrl: "https://example.com/source",
  }));
  await page.route("**/api/content", (route) => route.fulfill({ json: articles }));
  await page.route("**/api/content/insight-*", (route) => route.fulfill({ json: articles.find((a) => route.request().url().endsWith(a.slug)) }));
  await page.goto("/blog");
  await page.getByLabel("Search articles and reports").fill("website");
  await expect(page.getByRole("heading", { name: "Planning a website" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Automation report" })).toHaveCount(0);
  await page.getByRole("button", { name: "Reports", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("No insights match");
  await page.getByLabel("Search articles and reports").fill("");
  await expect(page.getByRole("button", { name: "Reports", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Automation report" })).toBeVisible();
  for (const article of articles) {
    await page.goto("/blog");
    await page.getByRole("link", { name: article.title, exact: true }).click();
    await expect(page.getByRole("heading", { name: article.title, exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "View source", exact: true })).toHaveAttribute("href", article.sourceUrl);
    await expect(page.getByRole("link", { name: /Back to insights/ })).toBeVisible();
  }
  await page.goto("/projects/insight-0");
  await expect(page).toHaveURL(/\/blog\/insight-0$/);
  await page.goto("/blog/sofer");
  await expect(page).toHaveURL(/\/projects\/sofer$/);
});

test("all service dialogs and portfolio entries work and remain usable at three widths", async ({ page }, testInfo) => {
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/services");
    for (const button of await page.getByRole("button", { name: /^Learn about/ }).all()) {
      await button.click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expect(page.getByRole("dialog").getByRole("link", { name: "Discuss your idea" })).toHaveAttribute("href", /\/start\?service=/);
      await page.keyboard.press("Escape");
    }
    for (const item of showcase) {
      await page.goto(`/projects/${item.slug}`);
      await expect(page.getByRole("heading", { name: item.title, exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "View project source" })).toHaveAttribute("href", item.sourceUrl);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.goto("/");
    await page.screenshot({ path: testInfo.outputPath(`home-${width}.png`), fullPage: true });
  }
});

test("navigation works by click and mobile menu closes with Escape", async ({ page, isMobile }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  for (const [label, url] of [["Services", "/services"], ["Work", "/projects"], ["How it works", "/process"], ["Insights", "/blog"]]) {
    if (isMobile) await page.getByRole("button", { name: "Open navigation" }).click();
    await nav.getByRole("link", { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${url}$`));
    await expect(page.locator(`#main-navigation a[href="${url}"]`)).toHaveAttribute("aria-current", "page");
  }
  if (isMobile) {
    const menu = page.getByRole("button", { name: "Open navigation" });
    await menu.click();
    await nav.getByRole("link", { name: "Services", exact: true }).focus();
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
    await expect(menu).toHaveAttribute("aria-expanded", "false");
  }
});

test("admin publishes an article, reads it from Insights, then removes it from publication", async ({ page }) => {
  const overview = {
    settings: defaultSettings, content: [] as any[], orders: [], inquiries: [], messages: [], reports: [], readiness: {},
  };
  await page.route("**/api/admin/overview", (route) => route.fulfill({ json: overview }));
  await page.route("**/api/admin/content", (route) => {
    const article = { ...route.request().postDataJSON(), id: "browser-article", createdAt: "2026-11-19T00:00:00Z", updatedAt: "2026-11-19T00:00:00Z" };
    overview.content.push(article);
    return route.fulfill({ status: 201, json: article });
  });
  await page.route("**/api/admin/content/browser-article", (route) => {
    overview.content[0] = { ...overview.content[0], ...route.request().postDataJSON() };
    return route.fulfill({ json: overview.content[0] });
  });
  await page.route("**/api/content", (route) => route.fulfill({ json: overview.content.filter((c) => c.published) }));
  await page.route("**/api/content/browser-article", (route) => route.fulfill({ status: overview.content[0]?.published ? 200 : 404, json: overview.content[0]?.published ? overview.content[0] : { error: "Not found" } }));
  await signIn(page, true);
  await page.getByRole("button", { name: "Content", exact: true }).click();
  await page.getByRole("button", { name: "New content", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("A published studio article");
  await page.getByLabel("Page address").fill("browser-article");
  await page.getByLabel("Short description").fill("A useful introduction.");
  await page.getByLabel("Article / report / project story").fill("## Getting started\n\nDefine your project goal.");
  await page.getByLabel("Publish on website").check();
  await page.getByRole("button", { name: "Save content", exact: true }).click();
  await expect(page.getByRole("heading", { name: "A published studio article", exact: true })).toBeVisible();
  await page.goto("/blog");
  await page.getByRole("link", { name: "A published studio article", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Getting started", exact: true })).toBeVisible();
  await page.goto("/admin");
  await page.getByRole("button", { name: "Content", exact: true }).click();
  await page.getByRole("button", { name: "Edit A published studio article", exact: true }).click();
  await page.getByLabel("Publish on website").uncheck();
  await page.getByRole("button", { name: "Save content", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/blog/browser-article");
  await expect(page.locator("main")).not.toContainText("Define your project goal");
  await expect(page.getByRole("heading", { name: /page/i }).first()).toBeVisible();
});

test("contact failure keeps the draft and can be retried", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/contact", (route) => route.fulfill(++attempts === 1
    ? { status: 503, json: { error: "Please try again shortly." } }
    : { status: 201, json: { id: "test" } }));
  await page.goto("/contact");
  await page.getByRole("button", { name: "Send your message" }).click();
  expect(attempts).toBe(0);
  await page.getByLabel("Your name", { exact: true }).fill("Test customer");
  await page.getByLabel("Email address").fill("client@example.test");
  await page.getByLabel("Your idea").fill("A simple website for my business.");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Send your message" }).click();
  await expect(page.getByRole("alert")).toContainText("try again");
  await expect(page.getByLabel("Your idea")).toHaveValue("A simple website for my business.");
  await page.getByRole("button", { name: "Send your message" }).click();
  await expect(page.getByRole("status")).toContainText("Your message is with the team");
});

test("admin generates a topic draft, previews it, and keeps it unpublished", async ({ page }) => {
  const topic = { id: "topic-test", title: "Planning a business website", brief: "A practical guide", reference: "", sourceUrl: "", createdAt: "2026-11-27T00:00:00Z" };
  const draft = { id: "generated-test", title: topic.title, slug: "planning-a-website", kind: "article", category: "Websites", excerpt: "Plan around your business goals.", body: "## Start with a goal\n\nChoose one useful outcome.", published: false, featured: false, order: 0, imageUrl: "", liveUrl: "", sourceUrl: "", createdAt: topic.createdAt, updatedAt: topic.createdAt };
  const topics: any[] = []; const jobs: any[] = [];
  await page.route("**/api/admin/overview", route => route.fulfill({ json: { settings: defaultSettings, content: [], orders: [], inquiries: [], messages: [], reports: [], readiness: {} } }));
  await page.route("**/api/admin/generation/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/topics")) {
      if (route.request().method() === "POST") { topics.push(topic); return route.fulfill({ status: 201, json: topic }); }
      return route.fulfill({ json: { items: topics, nextCursor: null } });
    }
    if (path.endsWith("/jobs")) {
      if (route.request().method() === "POST") { jobs.push({ id: "job-test", sourceKind: "topic", sourceId: topic.id, state: "complete", attempts: 1, error: "", contentId: draft.id, createdAt: topic.createdAt, updatedAt: topic.createdAt }); return route.fulfill({ status: 202, json: { jobs } }); }
      return route.fulfill({ json: { items: jobs, nextCursor: null } });
    }
    return route.fulfill({ json: { items: [], nextCursor: null } });
  });
  await page.route(`**/api/admin/content/${draft.id}`, route => route.fulfill({ json: draft }));
  await signIn(page, true);
  await page.getByRole("button", { name: "Generation", exact: true }).click();
  await page.getByLabel("Topic title", { exact: true }).fill(topic.title);
  await page.getByLabel("Editorial brief", { exact: true }).fill(topic.brief);
  await page.getByRole("button", { name: "Save topic", exact: true }).click();
  await page.getByRole("button", { name: "Generate draft", exact: true }).click();
  await page.getByRole("button", { name: "Review draft", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByLabel("Publish on website")).not.toBeChecked();
  await page.getByRole("button", { name: "Preview content", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Start with a goal", exact: true })).toBeVisible();
  expect(draft.published).toBe(false);
});


test("admin settings survive package saves and a failed save without publishing unapproved edits", async ({ page }) => {
  const overview = {
    settings: { ...defaultSettings, packages: [{ id: "business-site", name: "Business website", serviceId: "websites", description: "A simple business website.", includes: ["Five pages"], priceINR: 10000, published: true }] },
    content: [], orders: [], inquiries: [], messages: [], reports: [], readiness: { storage: true, razorpay: true },
  };
  let failSave = false;
  await page.route("**/api/admin/overview", route => route.fulfill({ json: overview }));
  await page.route("**/api/admin/settings", route => {
    if (failSave) return route.fulfill({ status: 503, json: { error: "Settings service temporarily unavailable." } });
    overview.settings = route.request().postDataJSON();
    return route.fulfill({ json: overview.settings });
  });
  await signIn(page, true);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("textbox", { name: "Business address", exact: true }).fill("Approved test correspondence address");
  await page.getByLabel("Refund & cancellation policy", { exact: true }).fill("Approved test cancellation terms");
  await page.getByLabel(/I confirm the business details/).check();
  await page.getByRole("button", { name: "Packages", exact: true }).click();
  await page.getByRole("button", { name: "Edit Business website", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Updated website package");
  await page.getByRole("button", { name: "Save package", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Updated website package/ })).toBeVisible();
  expect(overview.settings.termsApproved).toBe(false);
  expect(overview.settings.businessAddress).toBe("");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Business address", exact: true })).toHaveValue("Approved test correspondence address");
  await expect(page.getByText(/Saved checkout requirements missing:/)).toContainText("business address");
  failSave = true;
  await page.getByRole("button", { name: "Save settings", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Settings service temporarily unavailable");
  await expect(page.getByRole("textbox", { name: "Business address", exact: true })).toHaveValue("Approved test correspondence address");
  failSave = false;
  await page.getByRole("button", { name: "Save settings", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Saved.");
  await expect(page.getByText(/Saved checkout requirements missing:/)).toHaveCount(0);
  expect(overview.settings.termsApproved).toBe(true);
  expect(overview.settings.packages[0].name).toBe("Updated website package");
});

test("published offers show scoped prices and lead to the correct booking service", async ({ page }, testInfo) => {
  const offers = JSON.parse(await readFile(new URL("../../docs/offers/launch-packages.json", import.meta.url), "utf8"));
  await page.route("**/api/site", route => route.fulfill({ json: { ...defaultSettings, packages: [...offers, { ...offers[0], id: "private-offer", name: "Unapproved offer", published: false }], checkoutAvailable: true, paymentMode: "test", assistantAvailable: true } }));
  await page.route("**/api/orders", route => route.fulfill({ json: [] }));
  await signIn(page);
  await expect(page).toHaveURL(url => url.pathname === "/orders");
  await page.goto("/services");
  const catalogue = page.getByRole("region", { name: "A clear place to start." });
  await expect(catalogue.getByRole("article")).toHaveCount(3);
  await expect(catalogue.getByText("Unapproved offer")).toHaveCount(0);
  for (const price of ["₹9,999", "₹29,999", "₹74,999"]) await expect(catalogue.getByText(price, { exact: false })).toBeVisible();
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.screenshot({ path: `/tmp/arthq-offers-${testInfo.project.name}-${width}.png`, fullPage: true });
  }
  const discuss = catalogue.getByRole("link", { name: "Discuss Web App Starter", exact: true });
  await discuss.focus();
  await expect(discuss).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/start\?service=apps&package=web-app-starter$/);
  await page.getByRole("button", { name: "Prepare my brief", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Service", exact: true })).toHaveValue("apps");
  await page.getByLabel("Package discussed with Geraki").selectOption("web-app-starter");
  await expect(page.getByLabel("Package discussed with Geraki")).toHaveValue("web-app-starter");
});

test("offers service failures retain the service catalogue and give a recovery path", async ({ page }) => {
  await page.route("**/api/site", route => route.fulfill({ status: 503, json: { error: "Temporarily unavailable" } }));
  await page.goto("/services");
  await expect(page.getByRole("button", { name: "Learn about Websites", exact: true })).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("Project offers could not load");
  await expect(page.getByRole("alert").getByRole("link", { name: "contact the team" })).toHaveAttribute("href", "/contact");
});


test("an anonymous offer choice survives email sign-in and selects the intended package", async ({ page }) => {
  const offers = JSON.parse(await readFile(new URL("../../docs/offers/launch-packages.json", import.meta.url), "utf8"));
  await page.route("**/api/site", route => route.fulfill({ json: { ...defaultSettings, packages: offers, checkoutAvailable: true, paymentMode: "test", assistantAvailable: true } }));
  await page.route("**/api/orders", route => route.fulfill({ json: [] }));
  await page.goto("/services");
  await page.getByRole("link", { name: "Discuss Web App Starter", exact: true }).click();
  await page.getByRole("button", { name: "Prepare my brief", exact: true }).click();
  await page.getByRole("link", { name: "Sign in or create an account" }).click();
  const destination = new URL(page.url()).searchParams.get("next");
  expect(destination).toBe("/start?service=apps&package=web-app-starter");
  await signIn(page, false, destination!);
  await expect(page).toHaveURL(url => url.pathname === "/start" && url.searchParams.get("service") === "apps");
  await page.getByRole("button", { name: "Prepare my brief", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Service", exact: true })).toHaveValue("apps");
  await expect(page.getByRole("combobox", { name: "Package discussed with Geraki" })).toHaveValue("web-app-starter");
});
