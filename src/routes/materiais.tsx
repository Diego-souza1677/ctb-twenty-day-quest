import { createFileRoute, redirect } from "@tanstack/react-router";
// "Materiais de apoio" was removed; old links land on the overview.
export const Route = createFileRoute("/materiais")({
  beforeLoad: () => {
    throw redirect({ to: "/", replace: true });
  },
});
