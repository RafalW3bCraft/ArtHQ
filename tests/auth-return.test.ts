import { describe, expect, it } from "vitest";
import { authDestination } from "../client/src/lib/auth-return";

describe("authentication return destinations", () => {
  it("retains internal destinations and normalized service/offer choices", () => {
    for (const path of ["/start", "/orders", "/admin", "/community"]) expect(authDestination(path)).toBe(path);
    expect(authDestination("/start?package=web-app-starter&service=apps")).toBe("/start?service=apps&package=web-app-starter");
    expect(authDestination("/start?service=websites")).toBe("/start?service=websites");
  });
  it("rejects external, ambiguous or malformed return targets", () => {
    for (const path of [null, "https://example.test/start", "//example.test/start", "/start/../admin", "javascript:alert(1)", "/start?service=apps&next=https://example.test", "/start?service=apps&service=websites", "/start?service=unknown", "/start?service=apps#external", "/start?service=apps&package=a&package=b"]) {
      expect(authDestination(path)).toBe("/orders");
    }
  });
  it("permits only bounded package identifiers", () => {
    for (const id of ["../private", "evil:offer", "a".repeat(81), "<script>"]) expect(authDestination(`/start?service=apps&package=${encodeURIComponent(id)}`)).toBe("/orders");
    expect(authDestination("/start?service=apps&package=web-app-starter")).toBe("/start?service=apps&package=web-app-starter");
  });
});
