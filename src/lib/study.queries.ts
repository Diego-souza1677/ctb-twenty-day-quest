import { queryOptions } from "@tanstack/react-query";
import { getCatalog } from "./study.functions";
export const catalogOptions = queryOptions({
  queryKey: ["catalog"],
  queryFn: () => getCatalog(),
  staleTime: 300000,
});
