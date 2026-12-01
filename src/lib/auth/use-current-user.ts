import { useMemo } from "react";
import { authClient } from "./client";

export type AppUser = {
  id: string;
  displayName: string | null;
  primaryEmail: string | null;
  profileImageUrl: string | null;
  /** True per un profilo ospite (nessuna email né password). */
  isAnonymous: boolean;
  /** Ruolo admin (il controllo vero lo fanno le funzioni server). */
  isAdmin: boolean;
};

export type CurrentUserState = {
  /** `null` sia durante il caricamento sia senza sessione: guarda `isPending`. */
  user: AppUser | null;
  isPending: boolean;
};

export function useCurrentUserState(): CurrentUserState {
  const { data, isPending } = authClient.useSession();
  const u = data?.user as
    | {
        id: string;
        name?: string | null;
        email?: string | null;
        image?: string | null;
        isAnonymous?: boolean | null;
        role?: string | null;
      }
    | undefined;
  const id = u?.id;
  const displayName = u?.name ?? null;
  const isAnonymous = Boolean(u?.isAnonymous);
  const primaryEmail = isAnonymous ? null : (u?.email ?? null);
  const profileImageUrl = u?.image ?? null;
  const isAdmin = (u?.role ?? "").split(",").includes("admin");
  const user = useMemo<AppUser | null>(
    () => (id ? { id, displayName, primaryEmail, profileImageUrl, isAnonymous, isAdmin } : null),
    [id, displayName, primaryEmail, profileImageUrl, isAnonymous, isAdmin],
  );
  return useMemo(() => ({ user, isPending }), [user, isPending]);
}

export function useCurrentUser(): AppUser | null {
  return useCurrentUserState().user;
}
