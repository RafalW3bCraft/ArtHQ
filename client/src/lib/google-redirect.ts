import { getRedirectResult, type Auth, type UserCredential } from "firebase/auth";

// React StrictMode can mount the return page twice. Both consumers must await
// the same pending result, rather than consuming the SDK result independently.
const pending = new WeakMap<Auth, Promise<UserCredential | null>>();
export function finishGoogleRedirect(auth: Auth) {
  let result = pending.get(auth);
  if (!result) {
    result = getRedirectResult(auth).finally(() => pending.delete(auth));
    pending.set(auth, result);
  }
  return result;
}
