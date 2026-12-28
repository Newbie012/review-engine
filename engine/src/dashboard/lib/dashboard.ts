import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { readApp, readCandidates, readDashboard, readPreparation, SignedOutError } from "@/lib/api";
import { shortenName } from "@/lib/format";

const WHILE_REVIEWING = 10_000;
const OTHERWISE = 60_000;

async function readNamedDashboard() {
  const data = await readDashboard();
  const { repositories, runs, activeRuns } = data;
  const inRuns = [...runs, ...activeRuns].map(({ repository }) => repository);
  return { ...data, sharedNames: findSharedNames([...repositories, ...inRuns]) };
}

function findSharedNames(repositories: string[]): string[] {
  const names = [...new Set(repositories)].map(shortenName);
  return names.filter((name, index) => names.indexOf(name) !== index);
}

export function useDashboardQuery() {
  return useQuery({
    queryKey: ["dashboard"],
    queryFn: readNamedDashboard,
    retry: (count, error) => !(error instanceof SignedOutError) && count < 2,
    refetchInterval: ({ state }) => (state.data?.activeRuns.length ? WHILE_REVIEWING : OTHERWISE),
  });
}

export function useAppQuery() {
  return useQuery({ queryKey: ["app"], queryFn: readApp, retry: 2, staleTime: Infinity });
}

export function usePreparationQuery(repository: string) {
  return useQuery({
    queryKey: ["preparation", repository],
    queryFn: () => readPreparation(repository),
  });
}

export function useCandidatesQuery() {
  return useQuery({ queryKey: ["candidates"], queryFn: readCandidates, staleTime: OTHERWISE });
}

export function useApp() {
  const { data } = useAppQuery();

  if (data === undefined) {
    throw new Error("The dashboard doesn't know the app yet.");
  }

  return data;
}

export function useDashboard() {
  const { data } = useDashboardQuery();

  if (data === undefined) {
    throw new Error("The dashboard has no data yet.");
  }

  return data;
}

export function useShortName() {
  const { sharedNames } = useDashboard();

  return (name: string): string => {
    const short = shortenName(name);
    const [repository = short] = short.split("#");
    return sharedNames.includes(repository) ? name : short;
  };
}

export function useSave<T>(save: (value: T) => Promise<unknown>) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: save,
    onSuccess: () => client.invalidateQueries({ queryKey: ["dashboard"] }),
  });
}
