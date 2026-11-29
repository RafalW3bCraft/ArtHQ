import { describe, expect, it } from "vitest";
import { googleAuthError } from "../client/src/lib/auth-errors";

describe("Google sign-in recovery", () => {
  it.each([
    ["auth/popup-blocked", "Allow pop-ups"],
    ["auth/missing-or-invalid-nonce", "Start Google sign-in again"],
    ["auth/unauthorized-domain", "website address"],
    ["auth/network-request-failed", "connection"],
    ["auth/account-exists-with-different-credential", "Connect Google"],
    ["auth/credential-already-in-use", "another ArtHQ account"],
  ])("provides a recovery path and safe reference for %s", (code, hint) => {
    expect(googleAuthError({ code })).toMatchObject({ code, failed: true, message: expect.stringContaining(hint) });
  });
  it("treats a closed Google popup as a cancelled attempt", () => {
    expect(googleAuthError({ code: "auth/popup-closed-by-user" })).toMatchObject({ failed: false, message: expect.stringContaining("closed") });
  });
  it.each(["auth/untrusted-provider-payload", "constructor", undefined])("does not echo unknown provider details (%s)", code => {
    const feedback = googleAuthError({ code, message: "secret provider token", customData: { email: "private@example.test", credential: "private credential" } });
    expect(feedback.code).toBeNull();
    expect(JSON.stringify(feedback)).not.toMatch(/secret provider|private@|private credential|untrusted-provider-payload/);
  });
});
