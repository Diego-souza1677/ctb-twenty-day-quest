import { LogIn } from "lucide-react";
import type { ReactNode } from "react";
import { useStudy } from "./study-provider";
export function SignInGate({ children, text }: { children: ReactNode; text: string }) {
  const { session, signIn } = useStudy();
  if (session) return <>{children}</>;
  return (
    <div className="empty-state panel">
      <LogIn size={32} />
      <h2>Entre para continuar</h2>
      <p>{text}</p>
      <button className="button primary" onClick={signIn}>
        Entrar na conta
      </button>
    </div>
  );
}
