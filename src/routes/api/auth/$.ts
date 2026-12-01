import { createFileRoute } from "@tanstack/react-router";
import { auth, seeded } from "@/lib/auth/server";

// Al primo avvio gli account pre-impostati devono esistere prima di qualsiasi accesso.
async function handle(request: Request) {
  await seeded;
  return auth.handler(request);
}

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request),
      POST: ({ request }) => handle(request),
    },
  },
});
