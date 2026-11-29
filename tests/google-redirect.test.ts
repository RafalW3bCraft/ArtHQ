import { describe, expect, it, vi } from "vitest";
import { getRedirectResult, type Auth } from "firebase/auth";
import { finishGoogleRedirect } from "../client/src/lib/google-redirect";
vi.mock("firebase/auth", () => ({ getRedirectResult: vi.fn() }));

describe("Google redirect return", () => {
  it("shares one pending result across concurrent StrictMode consumers", async () => {
    const auth = {} as Auth;
    let complete!: (value: null) => void;
    vi.mocked(getRedirectResult).mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
    const first = finishGoogleRedirect(auth), second = finishGoogleRedirect(auth);
    expect(first).toBe(second);
    complete(null);
    expect(await first).toBeNull();
    vi.mocked(getRedirectResult).mockResolvedValueOnce(null);
    expect(finishGoogleRedirect(auth)).not.toBe(first);
  });
  it("allows recovery after a rejected return instead of caching the error", async () => {
    const auth = {} as Auth;
    vi.mocked(getRedirectResult).mockRejectedValueOnce({ code: "auth/network-request-failed" }).mockResolvedValueOnce(null);
    await expect(finishGoogleRedirect(auth)).rejects.toMatchObject({ code: "auth/network-request-failed" });
    await expect(finishGoogleRedirect(auth)).resolves.toBeNull();
  });
});
