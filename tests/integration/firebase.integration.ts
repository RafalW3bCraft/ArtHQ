import { beforeEach, afterEach, afterAll, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import request from "supertest";
import { businessStore as store } from "../../server/business-store";
import { adminDb, adminAuth } from "../../server/firebase-admin";
import { createApplication } from "../../server/business-api";
import { defaultSettings, type Content } from "../../shared/business";
import { jobIdFor, runGeneration } from "../../server/generation";
import { recordPayment, recordRefund } from "../../server/payments";
if (
  !process.env.FIRESTORE_EMULATOR_HOST ||
  !process.env.FIREBASE_AUTH_EMULATOR_HOST ||
  !process.env.FIREBASE_PROJECT_ID?.startsWith("demo-")
)
  throw new Error(
    "Integration tests require demo Firebase emulators. Use pnpm test:emulators.",
  );
const project = process.env.FIREBASE_PROJECT_ID;
const content = (id: string): Content => ({
  id,
  title: "Concurrent article",
  slug: "concurrent-page",
  kind: "article",
  excerpt: "A test article",
  body: "Test body",
  category: "Test",
  published: false,
  featured: false,
  order: 0,
  imageUrl: "",
  liveUrl: "",
  sourceUrl: "",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});
beforeEach(async () => {
  const r = await fetch(
    `http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${project}/databases/(default)/documents`,
    { method: "DELETE" },
  );
  if (!r.ok) throw new Error("Could not clear demo emulator.");
});
afterEach(() => vi.unstubAllEnvs());
afterAll(async () => {
  await adminDb.terminate();
});
it("reserves unique slugs under real concurrent Firestore transactions and releases them on rename/delete", async () => {
  const results = await Promise.allSettled([
    store.put("content", "first", content("first")),
    store.put("content", "second", content("second")),
  ]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const winner = (await store.list<Content>("content"))[0];
  await store.put("content", winner.id, { ...winner, slug: "renamed-page" });
  await store.put("content", "third", content("third"));
  await store.remove("content", "third");
  await store.put("content", "fourth", content("fourth"));
  expect((await store.get("content", "fourth"))?.slug).toBe("concurrent-page");
});
it("creates only one provider payment order when two clients click concurrently", async () => {
  await store.put("business_settings", "public", {
    id: "public",
    ...defaultSettings,
    termsApproved: true,
    businessAddress: "Test address",
    refundPolicy: "Test terms",
  });
  await store.put("orders", "project", {
    id: "project",
    clientId: "client",
    status: "booking",
    payments: { booking: { amount: 50000, state: "ready" } },
    updatedAt: new Date().toISOString(),
  });
  const provider = vi.fn(async () => ({
    id: "order_test",
    amount: 50000,
    currency: "INR",
  }));
  const app = createApplication({
    store,
    storageReady: () => true,
    paymentReady: () => true,
    verify: async () => ({ uid: "client" }),
    provider,
  });
  const replies = await Promise.all(
    [1, 2].map(() =>
      request(app)
        .post("/api/orders/project/pay/booking")
        .set("Authorization", "Bearer test")
        .send({}),
    ),
  );
  expect(provider).toHaveBeenCalledTimes(1);
  expect(replies.every((r) => [200, 409].includes(r.status))).toBe(true);
  expect(
    (await store.get("orders", "project"))?.payments.booking.providerOrderId,
  ).toBe("order_test");
});
it("atomically assigns one provider order across competing projects without partial writes", async () => {
  for (const id of ["one", "two"]) await store.put("orders", id, {
    id, clientId: id, status: "booking",
    payments: { booking: { amount: 50000, state: "creating" } },
  });
  const results = await Promise.allSettled(["one", "two"].map(id =>
    store.attachPaymentOrder(id, "booking", { id: "order_shared", amount: 50000 }),
  ));
  expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
  const ref = (await store.get("payment_orders", "order_shared"))!;
  const loser = ref.orderId === "one" ? "two" : "one";
  expect((await store.get("orders", ref.orderId))?.payments.booking.providerOrderId).toBe("order_shared");
  expect((await store.get("orders", loser))?.payments.booking).toEqual({ amount: 50000, state: "creating" });
});
it("preserves captured and refunded payments while duplicate linking runs concurrently", async () => {
  await store.put("orders", "project", {
    id: "project", clientId: "client", status: "booking",
    payments: { booking: { amount: 50000, state: "creating" } },
  });
  const remote = { id: "order_race", amount: 50000 };
  await store.attachPaymentOrder("project", "booking", remote);
  const captured = { id: "pay_race", order_id: remote.id, amount: 50000, currency: "INR", status: "captured" };
  await Promise.all([
    store.attachPaymentOrder("project", "booking", remote),
    recordPayment(store, captured),
  ]);
  expect((await store.get("orders", "project"))?.payments.booking).toMatchObject({ state: "paid", paymentId: captured.id });
  await Promise.all([
    store.attachPaymentOrder("project", "booking", remote),
    recordRefund(store, { ...captured, amount_refunded: 50000 }),
  ]);
  expect(await store.get("orders", "project")).toMatchObject({ status: "cancelled", payments: { booking: { state: "refunded", refundedAmount: 50000 } } });
  await expect(store.attachPaymentOrder("project", "booking", { ...remote, id: "order_conflict" })).rejects.toThrow("different provider order");
  expect(await store.get("payment_orders", "order_conflict")).toBeNull();
});
it("completes all booking milestones with concurrent capture/checkout replay and a full refund", async () => {
  vi.stubEnv("RAZORPAY_KEY_SECRET", "demo-checkout-secret");
  vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "demo-webhook-secret");
  await store.put("business_settings", "public", {
    id: "public", ...defaultSettings, termsApproved: true,
    businessAddress: "Demo address", refundPolicy: "Demo refund policy",
    packages: [{ id: "demo", name: "Demo website", serviceId: "websites", description: "Demo package", includes: ["Pages"], priceINR: 10000, published: true }],
  });
  const captures = new Map<string, any>();
  const provider = vi.fn(async (path: string, body?: any) => {
    if (path === "orders") {
      const id = `order_${body.notes.stage}`;
      captures.set(`pay_${body.notes.stage}`, { id: `pay_${body.notes.stage}`, order_id: id, amount: body.amount, currency: "INR", status: "captured" });
      return { id, amount: body.amount, currency: "INR" };
    }
    return captures.get(path.split("/")[1]);
  });
  const app = createApplication({ store, provider, paymentReady: () => true,
    verify: async token => ({ uid: token, email: "demo@example.test", admin: token === "admin" }),
  });
  const customer = (url: string, body: object) => request(app).post(url).set("Authorization", "Bearer client").send(body);
  const admin = (id: string, body: object) => request(app).put(`/api/admin/orders/${id}`).set("Authorization", "Bearer admin").send(body);
  const created = await customer("/api/orders", { name: "Demo client", email: "demo@example.test", serviceId: "websites", requirements: "A demo business website", budget: "10000 INR", timeline: "Next month", packageId: "demo", consent: true });
  expect(created.status).toBe(201);
  const id = created.body.id;
  const webhook = (body: object) => {
    const raw = JSON.stringify(body);
    return request(app).post("/api/payments/webhook").set("Content-Type", "application/json")
      .set("x-razorpay-signature", createHmac("sha256", "demo-webhook-secret").update(raw).digest("hex")).send(raw);
  };
  let total = 0;
  for (const stage of ["booking", "approval", "progress", "delivery"] as const) {
    if (stage === "approval") expect((await admin(id, { action: "approve", totalINR: 10000, scope: "Five pages with a contact form." })).status).toBe(200);
    if (stage === "progress" || stage === "delivery") expect((await admin(id, { action: "release", stage })).status).toBe(200);
    const checkout = await customer(`/api/orders/${id}/pay/${stage}`, {});
    expect(checkout.status).toBe(200);
    total += checkout.body.amount;
    const payment = captures.get(`pay_${stage}`);
    const event = { event: "payment.captured", payload: { payment: { entity: payment } } };
    const results = await Promise.all([
      webhook(event), webhook(event),
      customer(`/api/orders/${id}/verify-payment`, {
        razorpay_order_id: payment.order_id, razorpay_payment_id: payment.id,
        razorpay_signature: createHmac("sha256", "demo-checkout-secret").update(`${payment.order_id}|${payment.id}`).digest("hex"),
      }),
    ]);
    expect(results.map(result => result.status)).toEqual([200, 200, 200]);
    expect((await store.get("orders", id))?.payments[stage].state).toBe("paid");
  }
  expect(total).toBe(1000000);
  expect((await store.get("orders", id))?.status).toBe("delivered");
  const refund = captures.get("pay_booking");
  refund.amount_refunded = 50000;
  expect((await webhook({ event: "refund.processed", payload: { refund: { entity: { payment_id: refund.id } } } })).status).toBe(200);
  expect((await webhook({ event: "payment.captured", payload: { payment: { entity: captures.get("pay_delivery") } } })).status).toBe(200);
  expect((await store.get("orders", id))?.status).toBe("cancelled");
  expect((await customer(`/api/orders/${id}/pay/booking`, {})).status).toBe(409);
});
it("fences concurrent generation and never overwrites the saved draft on redelivery", async () => {
  const sourceId = "topic";
  const jobId = jobIdFor("topic", sourceId);
  const now = new Date().toISOString();
  await store.put("generation_topics", sourceId, {
    id: sourceId,
    title: "Planning",
    brief: "Business advice",
    reference: "",
    sourceUrl: "",
    createdAt: now,
  });
  await store.put("generation_jobs", jobId, {
    id: jobId,
    sourceKind: "topic",
    sourceId,
    state: "queued",
    attempts: 0,
    error: "",
    createdAt: now,
    updatedAt: now,
  });
  const generate = vi.fn(async () => ({
    model: "MiniMaxAI/MiniMax-M3",
    content: JSON.stringify({
      title: "Planning a website",
      excerpt: "A useful guide",
      body: "Choose a business goal first.",
      category: "Websites",
    }),
  }));
  await Promise.allSettled([
    runGeneration(store, jobId, generate),
    runGeneration(store, jobId, generate),
  ]);
  expect(generate).toHaveBeenCalledTimes(1);
  expect(await store.list("content")).toHaveLength(1);
  const job = (await store.get("generation_jobs", jobId))!;
  expect(job.state).toBe("complete");
  await store.change<Content>("content", job.contentId, (current) => ({
    ...current!,
    body: "Human reviewed body",
    published: true,
  }));
  await runGeneration(store, jobId, generate);
  expect((await store.get("content", job.contentId))?.body).toBe(
    "Human reviewed body",
  );
});
it("verifies real emulator identity, denies cross-user orders and blocks direct database access", async () => {
  async function signup(email: string) {
    const r = await fetch(
      `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=test`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password: "test-only-password",
          returnSecureToken: true,
        }),
      },
    );
    if (!r.ok) throw new Error("Auth emulator signup failed");
    return r.json();
  }
  const user = await signup(`client-${Date.now()}@example.test`);
  const other = await signup(`other-${Date.now()}@example.test`);
  expect((await adminAuth.verifyIdToken(user.idToken, true)).uid).toBe(
    user.localId,
  );
  await store.put("orders", "private-project", {
    id: "private-project",
    clientId: user.localId,
  });
  const app = createApplication({ store });
  expect(
    (
      await request(app)
        .get("/api/orders")
        .set("Authorization", `Bearer ${user.idToken}`)
    ).body,
  ).toHaveLength(1);
  expect(
    (
      await request(app)
        .get("/api/orders")
        .set("Authorization", `Bearer ${other.idToken}`)
    ).body,
  ).toHaveLength(0);
  expect(
    (
      await request(app)
        .get("/api/admin/overview")
        .set("Authorization", `Bearer ${user.idToken}`)
    ).status,
  ).toBe(403);
  const direct = await fetch(
    `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${project}/databases/(default)/documents/orders/private-project`,
    { headers: { Authorization: `Bearer ${user.idToken}` } },
  );
  expect([401, 403]).toContain(direct.status);
});
it("links Google to an authenticated password account while preserving its UID and administrator claims", async () => {
  const email = `link-${Date.now()}@example.test`;
  async function authRequest(action: string, body: object) {
    const response = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:${action}?key=test`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    expect(response.status).toBe(200);
    return response.json();
  }
  const account = await authRequest("signUp", { email, password: "link-test-password", returnSecureToken: true });
  await adminAuth.setCustomUserClaims(account.localId, { admin: true, role: "admin", existingClaim: "preserved" });
  // Only the demo emulator accepts this synthetic provider assertion. No real
  // Google token or production identity is used by this integration suite.
  const assertion = JSON.stringify({ sub: `google-${account.localId}`, email, email_verified: true });
  const linked = await authRequest("signInWithIdp", {
    idToken: account.idToken, requestUri: "http://localhost",
    postBody: new URLSearchParams({ providerId: "google.com", id_token: assertion }).toString(),
    returnSecureToken: true,
  });
  expect(linked.localId).toBe(account.localId);
  const record = await adminAuth.getUser(account.localId);
  expect(record.providerData.map(provider => provider.providerId)).toEqual(expect.arrayContaining(["google.com", "password"]));
  expect(await adminAuth.verifyIdToken(linked.idToken, true)).toMatchObject({ uid: account.localId, admin: true, role: "admin", existingClaim: "preserved" });
});
it("completes account verification/reset, refreshes admin claims and rejects revoked sessions", async () => {
  async function authRequest(action: string, body: object) {
    const response = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:${action}?key=test`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  }
  const email = `recovery-${Date.now()}@example.test`;
  const account = await authRequest("signUp", { email, password: "original-test-password", returnSecureToken: true });
  expect(account.status).toBe(200);
  const app = createApplication({ store });
  const postMessage = (token: string) => request(app).post("/api/messages")
    .set("Authorization", `Bearer ${token}`).send({ content: "A demo account question", context: "community", askGeraki: false });
  expect((await postMessage(account.data.idToken)).status).toBe(403);
  async function codeFor(requestType: string) {
    const sent = await authRequest("sendOobCode", { requestType, ...(requestType === "VERIFY_EMAIL" ? { idToken: account.data.idToken } : { email }) });
    expect(sent.status).toBe(200);
    const response = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${project}/oobCodes`);
    const codes = await response.json();
    return codes.oobCodes.find((entry: any) => entry.email === email && entry.requestType === requestType).oobCode;
  }
  expect((await authRequest("update", { oobCode: await codeFor("VERIFY_EMAIL") })).status).toBe(200);
  expect((await authRequest("resetPassword", { oobCode: await codeFor("PASSWORD_RESET"), newPassword: "replacement-test-password" })).status).toBe(200);
  expect((await authRequest("signInWithPassword", { email, password: "original-test-password", returnSecureToken: true })).status).toBe(400);
  const signedIn = await authRequest("signInWithPassword", { email, password: "replacement-test-password", returnSecureToken: true });
  expect(signedIn.status).toBe(200);
  expect((await postMessage(signedIn.data.idToken)).status).toBe(201);
  await adminAuth.setCustomUserClaims(account.data.localId, { admin: true, role: "admin" });
  const refreshed = await authRequest("signInWithPassword", { email, password: "replacement-test-password", returnSecureToken: true });
  expect((await request(app).get("/api/admin/overview").set("Authorization", `Bearer ${refreshed.data.idToken}`)).status).toBe(200);
  // Auth timestamps have second precision, so revoke after the sign-in second.
  await new Promise(resolve => setTimeout(resolve, 1100));
  await adminAuth.revokeRefreshTokens(account.data.localId);
  expect((await request(app).get("/api/admin/overview").set("Authorization", `Bearer ${refreshed.data.idToken}`)).status).toBe(401);
});
