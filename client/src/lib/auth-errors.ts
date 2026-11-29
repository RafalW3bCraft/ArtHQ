const googleErrors: Record<string, string> = {
  "auth/unauthorized-domain": "This website address is not authorized for Google sign-in. Open the published ArtHQ website or contact the team.",
  "auth/popup-blocked": "Your browser blocked the Google sign-in window. Allow pop-ups for this site, then try again.",
  "auth/popup-closed-by-user": "Google’s sign-in window closed before ArtHQ received the result. If it closed by itself, try full-page Google sign-in when available.",
  "auth/cancelled-popup-request": "Another Google sign-in attempt is already open. Finish that window before trying again.",
  "auth/network-request-failed": "Google sign-in could not connect. Check your connection and try again.",
  "auth/account-exists-with-different-credential": "This email already has an ArtHQ account. Sign in using your existing method, then select Connect Google on this page.",
  "auth/credential-already-in-use": "That Google account is connected to another ArtHQ account. Use a different account or sign out and continue with Google.",
  "auth/provider-already-linked": "Google is already connected to this ArtHQ account. You can continue.",
  "auth/operation-not-allowed": "Google sign-in is temporarily unavailable. Use email sign-in or contact the team.",
  "auth/invalid-api-key": "Account setup is unavailable for this website. Contact the team.",
  "auth/app-not-authorized": "Account setup is unavailable for this website. Contact the team.",
  "auth/auth-domain-config-required": "Account setup is unavailable for this website. Contact the team.",
  "auth/invalid-oauth-client-id": "Google account setup is unavailable for this website. Contact the team.",
  "auth/invalid-credential": "Google could not confirm this sign-in. Close the sign-in window and try again.",
  "auth/internal-error": "Google sign-in encountered a service error. Try again, or share the sign-in reference with the team.",
  "auth/missing-or-invalid-nonce": "Google could not validate this sign-in session. Start Google sign-in again from ArtHQ.",
  "auth/invalid-auth-event": "Google could not return to this page. Allow cookies and site storage for ArtHQ, then try again.",
  "auth/web-storage-unsupported": "Allow cookies and site storage for ArtHQ, then try signing in again.",
  "auth/too-many-requests": "There have been too many sign-in attempts. Wait a few minutes before trying again.",
  "auth/user-disabled": "This ArtHQ account is disabled. Contact the team for help.",
  "auth/requires-recent-login": "Sign out and sign in again before connecting Google.",
};

export function googleAuthError(error: unknown) {
  const code = error && typeof error === "object" && "code" in error &&
    typeof error.code === "string" && Object.hasOwn(googleErrors, error.code)
    ? error.code : null;
  return {
    code,
    message: code ? googleErrors[code] : "Google sign-in could not finish. Try again or use email sign-in.",
    failed: !["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/provider-already-linked"].includes(code || ""),
  };
}
