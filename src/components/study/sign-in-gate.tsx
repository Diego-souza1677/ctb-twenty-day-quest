import { LoaderCircle, LogIn } from "lucide-react";
import type { ReactNode } from "react";
import { useStudy } from "./study-provider";
export function SignInGate({ children, text }: { children: ReactNode; text: string }) {
  const { session, ready, signIn } = useStudy();
  if (session) return <>{children}</>;
  // "Entre para continuar" only once the session was checked and does not exist.
  if (!ready)
    return (
      <div className="empty-state panel" role="status">
        <LoaderCircle className="spinner" size={26} />
        <p>Carregando sua conta…</p>
      </div>
    );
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
