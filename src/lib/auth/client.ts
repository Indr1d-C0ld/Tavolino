import { adminClient, anonymousClient, usernameClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** Prefisso del sito (es. "/tavolino/"), deciso da `base` in vite.config.ts. */
export const BASE = import.meta.env.BASE_URL;

export const authClient = createAuthClient({
  basePath: `${BASE}api/auth`,
  plugins: [usernameClient(), adminClient(), anonymousClient()],
});

/** Crea un profilo ospite per questo browser. */
export async function signInAsGuest(): Promise<void> {
  const { error } = await authClient.signIn.anonymous();
  if (error) throw new Error(error.message ?? "Non riesco a creare il profilo ospite.");
}

export async function signOut(redirectTo = `${BASE}login`): Promise<void> {
  const { error } = await authClient.signOut();
  if (error) throw new Error(error.message ?? "Uscita non riuscita.");
  window.location.href = redirectTo;
}
