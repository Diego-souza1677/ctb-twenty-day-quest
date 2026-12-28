import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getReviews } from "@/lib/learning.functions";
import { reviewBucket } from "@/lib/learning";
import { useStudy } from "./study-provider";

/** The review list shared by /revisoes, the dashboard card and the sidebar count. */
export function useReviews() {
  const { session } = useStudy();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const fn = useServerFn(getReviews);
  const query = useQuery({
    queryKey: ["reviews", session?.user.id],
    queryFn: () => fn({ data: { timeZone } }),
    enabled: !!session,
  });
  return { query, timeZone };
}

/** Overdue and due-today reviews, in the student's time zone. */
export function useReviewCounts() {
  const { query, timeZone } = useReviews();
  const now = new Date();
  let overdue = 0,
    today = 0;
  for (const r of query.data ?? []) {
    const bucket = reviewBucket(r.due_at, r.completed_at, now, timeZone);
    if (bucket === "overdue") overdue++;
    else if (bucket === "today") today++;
  }
  return { ready: query.isSuccess, overdue, today, due: overdue + today };
}
