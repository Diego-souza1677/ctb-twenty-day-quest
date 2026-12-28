import {
  createContext,
  useContext,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import type { Session } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import * as Dialog from "@radix-ui/react-dialog";
import { X, BookOpen, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getStudy } from "@/lib/study.functions";
import { toast } from "sonner";
const Context = createContext<{
  session: Session | null;
  ready: boolean;
  /** True until the session is checked and, when signed in, the student's progress is loaded. */
  loading: boolean;
  signIn: () => void;
  study: Awaited<ReturnType<typeof getStudy>> | undefined;
  refresh: () => void;
}>({
  session: null,
  ready: false,
  loading: true,
  signIn: () => {},
  study: undefined,
  refresh: () => {},
});
export const useStudy = () => useContext(Context);
export function StudyProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const client = useQueryClient();
  const get = useServerFn(getStudy);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        setSession(next);
        setReady(true);
        if (event === "SIGNED_OUT") {
          client.removeQueries({ queryKey: ["study"] });
          client.removeQueries({ queryKey: ["diagnosis"] });
        } else {
          setOpen(false);
          void client.invalidateQueries({ queryKey: ["study"] });
          void client.invalidateQueries({ queryKey: ["diagnosis"] });
        }
      }
    });
    return () => subscription.unsubscribe();
  }, [client]);
  const query = useQuery({
    queryKey: ["study", session?.user.id],
    queryFn: () => get(),
    enabled: ready && !!session,
    retry: false,
  });
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  async function google() {
    setBusy(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (error) toast.error("O acesso com Google ainda não está disponível. Use seu e-mail.");
    setBusy(false);
  }
  async function submitEmail(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error)
          toast.error(
            "Não foi possível criar a conta. Confira o e-mail e use uma senha de 6+ caracteres.",
          );
        else if (!data.session)
          toast.success("Conta criada! Confirme pelo link enviado ao seu e-mail.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) toast.error("E-mail ou senha incorretos.");
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <Context.Provider
      value={{
        session,
        ready,
        loading: !ready || (!!session && query.isPending),
        signIn: () => setOpen(true),
        study: query.data,
        refresh: () => {
          void client.invalidateQueries({ queryKey: ["study"] });
          void client.invalidateQueries({ queryKey: ["lesson"] });
          // Lesson quiz and official practice answers feed the shared performance numbers.
          void client.invalidateQueries({ queryKey: ["diagnosis"] });
        },
      }}
    >
      {children}
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="modal-overlay" />
          <Dialog.Content className="modal-content auth-content">
            <Dialog.Close className="modal-close" aria-label="Fechar">
              <X size={19} />
            </Dialog.Close>
            <div className="auth-symbol">
              <BookOpen size={26} />
            </div>
            <Dialog.Title>Seu próximo destino: a aprovação.</Dialog.Title>
            <Dialog.Description>
              Entre para salvar seu progresso, acessar suas aulas e estudar de onde parou.
            </Dialog.Description>
            <button className="google-button" disabled={busy} onClick={() => void google()}>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              Continuar com Google
            </button>
            <form className="auth-form" onSubmit={(e) => void submitEmail(e)}>
              <label>
                E-mail
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label>
                Senha
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <button className="button primary auth-button" disabled={busy}>
                {mode === "signup" ? "Criar conta" : "Entrar"}
              </button>
              <button
                type="button"
                className="auth-switch"
                onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
              >
                {mode === "signup" ? "Já tenho conta — entrar" : "Não tem conta? Criar conta"}
              </button>
            </form>
            <div className="auth-note">
              <ShieldCheck size={14} /> Suas aulas e seu progresso são privados.
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </Context.Provider>
  );
}
