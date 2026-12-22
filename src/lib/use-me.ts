import { useQuery } from "@tanstack/react-query";
import { DEFAULT_PREFS } from "@/lib/chess/domain";
import { getMe } from "@/lib/server/chess";

/** Profilo e preferenze di chi gioca, condivisi da tutte le pagine. */
export function useMe() {
  const query = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await getMe();
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
  return { me: query.data, prefs: query.data?.prefs ?? DEFAULT_PREFS };
}
