import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import {
  Archive,
  BookOpen,
  Crown,
  Ellipsis,
  Puzzle,
  Settings2,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import { RedirectToSignIn, UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getMe } from "@/lib/server/chess";
import { getPublicSettings } from "@/lib/server/public";

type NavItem = {
  to: "/" | "/aperture" | "/enigmi" | "/archivio" | "/crescita" | "/classifica" | "/admin";
  label: string;
  icon: ComponentType<{ className?: string }>;
};

const LINKS: NavItem[] = [
  { to: "/", label: "Tavolo", icon: Crown },
  { to: "/aperture", label: "Aperture", icon: BookOpen },
  { to: "/enigmi", label: "Enigmi", icon: Puzzle },
  { to: "/archivio", label: "Archivio", icon: Archive },
  { to: "/crescita", label: "Crescita", icon: TrendingUp },
  { to: "/classifica", label: "Classifica", icon: Trophy },
];

const ADMIN_LINK: NavItem = { to: "/admin", label: "Pannello", icon: Settings2 };

/** Sul telefono: quattro voci in basso, il resto sotto «Altro». */
const PRIMARY = 4;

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
    <div className="min-h-dvh text-fg">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
        <div
          className={`mx-auto flex h-14 items-center gap-4 px-4 ${wide ? "max-w-7xl" : "max-w-6xl"}`}
        >
          <Link to="/" className="font-display text-xl font-medium tracking-tight">
            Tavolino
          </Link>
          <nav className="hidden items-center gap-1 lg:flex">
            {links.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                activeOptions={{ exact: item.to === "/" }}
                className="rounded-lg px-2.5 py-1.5 text-sm transition hover:text-fg"
                activeProps={{ className: "bg-primary/10 text-primary" }}
                inactiveProps={{ className: "text-muted" }}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span
              title="Il tuo punteggio in partita"
              className="rounded-full border border-line bg-surface px-3 py-1 text-sm text-primary tabular-nums"
            >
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
        className={`mx-auto w-full px-4 pt-4 pb-24 lg:pb-10 ${wide ? "max-w-7xl" : "max-w-6xl"}`}
      >
        {children}
      </main>
      <BottomNav links={links} />
    </div>
  );
}

function BottomNav({ links }: { links: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const path = useRouterState({ select: (r) => r.location.pathname });
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  const rest = links.slice(PRIMARY);
  const inRest = rest.some((l) => path.startsWith(l.to));
  const cell = "grid place-content-center justify-items-center gap-1 text-[11px]";
  return (
    <>
      {open ? (
        <button
          type="button"
          aria-label="Chiudi il menu"
          className="fixed inset-0 z-30 bg-bg/60 lg:hidden"
          onClick={() => setOpen(false)}
        />
      ) : null}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {open ? (
          <ul id="menu-altro" className="grid gap-1 border-b border-line p-2">
            {rest.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className="flex h-12 items-center gap-3 rounded-xl px-3 text-sm"
                  activeProps={{ className: "bg-primary/10 text-primary" }}
                >
                  <item.icon className="size-5" />
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="grid h-16 grid-cols-5">
          {links.slice(0, PRIMARY).map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/" }}
              className={cell}
              activeProps={{ className: "text-primary" }}
              inactiveProps={{ className: "text-muted" }}
            >
              <item.icon className="size-5" />
              {item.label}
            </Link>
          ))}
          <button
            type="button"
            aria-expanded={open}
            aria-controls="menu-altro"
            onClick={() => setOpen((o) => !o)}
            className={`${cell} ${open || inRest ? "text-primary" : "text-muted"}`}
          >
            <Ellipsis className="size-5" />
            Altro
          </button>
        </div>
      </nav>
    </>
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
