import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { listSeats, sitDown, standUp, type Seat } from "./seats";

/** Il secondo posto a questo dispositivo: chi c'è, chi si siede, chi si alza. */

export type { Seat };
type Ok<T> = { ok: true; data: T } | { ok: false; error: string };

export const getSeats = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Ok<Seat[]>> => {
    return { ok: true, data: await listSeats(await getSql(), context) };
  });

export const takeSeat = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { identifier: string; password: string }) => input)
  .handler(async ({ context, data }): Promise<Ok<Seat>> => {
    const { verifyPassword, requestMeta } = await import("@/lib/auth/verify.server");
    return sitDown(await getSql(), context, data ?? {}, verifyPassword, requestMeta());
  });

export const leaveSeat = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { userId: string }) => input)
  .handler(async ({ context, data }): Promise<Ok<null>> => {
    await standUp(await getSql(), context, String(data?.userId ?? ""));
    return { ok: true, data: null };
  });
