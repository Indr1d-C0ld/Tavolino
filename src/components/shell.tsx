import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { RedirectToSignIn, UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getMe } from "@/lib/server/chess";
import { getPublicSettings } from "@/lib/server/public";

const LINKS = [
  { to: "/", label: "Tavolo" },
  { to: "/archivio", label: "Archivio" },
  { to: "/crescita", label: "Crescita" },
  { to: "/classifica", label: "Classifica" },
] as const;

const ADMIN_LINK = { to: "/admin", label: "Pannello" } as const;

export function usePublicSettings() {
  return useQuery({
    queryKey: ["public-settings"],
    queryFn: () => getPublicSettings(),
    staleTime: 30_000,
  });
}

export function Shell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const { user, isPending } = useCurrentUserState();
  const settings = usePublicSettings();
  const me = useQuery({
    queryKey: ["me"],
    enabled: Boolean(user) && !(settings.data?.maintenance && !user?.isAdmin),
    queryFn: async () => {
      const res = await getMe();
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
  if (isPending) return <Splash />;
  if (!user) return <RedirectToSignIn />;
  if (settings.data?.maintenance && !user.isAdmin) return <Maintenance />;
  const links = user.isAdmin ? [...LINKS, ADMIN_LINK] : LINKS;
  const banner = settings.data?.banner?.trim();
  return (
    <div className="min-h-dvh bg-bg text-fg">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
        <div
          className={`mx-auto flex h-14 items-center gap-4 px-4 ${wide ? "max-w-7xl" : "max-w-6xl"}`}
        >
          <Link to="/" className="font-display text-xl font-medium tracking-tight">
            Tavolino
          </Link>
          <nav className="hidden items-center gap-4 md:flex">
            {links.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                activeOptions={{ exact: item.to === "/" }}
                className="text-sm text-muted"
                activeProps={{ className: "text-sm text-primary" }}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="rounded-full border border-line bg-surface px-3 py-1 text-sm tabular-nums text-primary">
              {me.data ? me.data.rating : "—"}
            </span>
            <div className="account-slot max-w-[60vw]">
              <UserButton
                name={me.data?.displayName}
                canRegister={settings.data?.registrations !== false}
              />
            </div>
          </div>
        </div>
        {banner ? (
          <div className="border-t border-line bg-primary/10 px-4 py-2 text-center text-sm text-primary">
            {banner}
          </div>
        ) : null}
      </header>
      <main
        className={`mx-auto w-full px-4 pt-4 pb-24 md:pb-10 ${wide ? "max-w-7xl" : "max-w-6xl"}`}
      >
        {children}
      </main>
      <nav
        className={`fixed inset-x-0 bottom-0 z-30 grid h-16 border-t border-line bg-bg/95 md:hidden ${
          links.length === 5 ? "grid-cols-5" : "grid-cols-4"
        }`}
      >
        {links.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            activeOptions={{ exact: item.to === "/" }}
            className="grid place-items-center text-xs text-muted"
            activeProps={{ className: "grid place-items-center text-xs text-primary" }}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function Maintenance() {
  return (
    <div className="grid min-h-dvh place-items-center bg-bg px-4 text-center text-fg">
      <div className="space-y-3">
        <p className="font-display text-3xl">Tavolino</p>
        <p className="text-muted">Il tavolo è in manutenzione. Riprova più tardi.</p>
        <div className="flex justify-center">
          <UserButton />
        </div>
      </div>
    </div>
  );
}

export function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center bg-bg text-fg">
      <p className="font-display text-3xl">Tavolino</p>
    </div>
  );
}
