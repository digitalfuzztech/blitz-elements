import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { clearSession, getSession } from "@/lib/api";
export function useAccount() {
  const query = useQuery({
    queryKey: ["account"],
    queryFn: () => getSession(),
    staleTime: 30_000,
  });
  const client = useQueryClient();
  const router = useRouter();
  async function refresh() {
    clearSession();
    await client.invalidateQueries();
    await router.invalidate();
  }
  return { ...query, refresh };
}
