import { describe, expect, it } from "vitest";
import { resolveAuthDomain } from "../client/src/lib/auth-domain";

describe("Google callback origin isolation", () => {
  const fallback = "arthq-tech.firebaseapp.com";
  const approved = "arthq-tech.web.app, arthq.tech";
  it.each(["arthq-tech.web.app", "arthq.tech"])("keeps helper storage first-party on approved HTTPS host %s", host => {
    expect(resolveAuthDomain(fallback, approved, { host, protocol: "https:" })).toBe(host);
  });
  it.each(["arthq.tech.attacker.test", "attacker-arthq.tech", "arthq-tech--unregistered.web.app", "localhost:5000"])("rejects an unregistered callback host %s", host => {
    expect(resolveAuthDomain(fallback, approved, { host, protocol: "https:" })).toBe(fallback);
  });
  it("does not enable callbacks before explicit registration or over HTTP", () => {
    expect(resolveAuthDomain(fallback, undefined, { host: "arthq.tech", protocol: "https:" })).toBe(fallback);
    expect(resolveAuthDomain(fallback, approved, { host: "arthq.tech", protocol: "http:" })).toBe(fallback);
  });
});
