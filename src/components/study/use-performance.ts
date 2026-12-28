import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getDiagnosisData } from "@/lib/learning.functions";
import { answersToUnlockDiagnosis, diagnose } from "@/lib/learning";
import { useStudy } from "./study-provider";

/**
 * The one source of answer counts for the dashboard cards, the performance cards and the
 * diagnosis: every saved attempt (lessons, official practice, bank blocks and reviews), each
 * counted once.
 */
export function usePerformance() {
  const { session, loading: sessionLoading } = useStudy();
  const fn = useServerFn(getDiagnosisData);
  const query = useQuery({
    queryKey: ["diagnosis", session?.user.id],
    queryFn: () => fn(),
    enabled: !!session,
  });
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const diagnosis = diagnose(query.data ?? [], timeZone);
  return {
    loading: sessionLoading || (!!session && query.isPending),
    error: query.isError,
    signedIn: !!session,
    answered: diagnosis.total,
    correct: diagnosis.correct,
    accuracy: diagnosis.accuracy,
    toUnlock: answersToUnlockDiagnosis(diagnosis.total),
    diagnosis,
  };
}
