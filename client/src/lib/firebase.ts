import { initializeApp } from "firebase/app";
import { resolveAuthDomain } from "./auth-domain";
import {
  getAuth,
  connectAuthEmulator,
  GoogleAuthProvider,
} from "firebase/auth";
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: resolveAuthDomain(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN, import.meta.env.VITE_FIREBASE_AUTH_SAME_ORIGIN_HOSTS, window.location),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
export const auth =
  config.apiKey && config.projectId && config.appId
    ? getAuth(initializeApp(config))
    : null;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
// Enable only after the Google provider and OAuth web client are configured in
// this Firebase project. Email/password works independently.
export const googleSignInEnabled = import.meta.env.VITE_FIREBASE_GOOGLE_ENABLED === "true";
// Redirect recovery requires first-party helper storage and a registered callback.
export const googleRedirectAvailable = config.authDomain === window.location.host;
if (auth && import.meta.env.VITE_USE_FIREBASE_EMULATOR === "true")
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
