import { createServerFn } from "@tanstack/react-start";
import { readSettings } from "./settings";

/** Le regolazioni che servono anche prima dell'accesso (pagina di login, avvisi). */
export type PublicSettings = {
  registrations: boolean;
  guests: boolean;
  maintenance: boolean;
  banner: string;
  welcome: string;
};

export const getPublicSettings = createServerFn({ method: "GET" }).handler(
  async (): Promise<PublicSettings> => {
    const s = await readSettings();
    return {
      registrations: s.registrations,
      guests: s.guests,
      maintenance: s.maintenance,
      banner: s.banner,
      welcome: s.welcome,
    };
  },
);
