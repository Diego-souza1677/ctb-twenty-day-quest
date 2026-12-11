import { createFileRoute } from "@tanstack/react-router";
import { useState, type ChangeEvent } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Upload,
  Plus,
  FileText,
  BookOpen,
  Check,
  RefreshCw,
  X,
  Trash2,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeading, pageMeta } from "@/components/study/shared";
import { useStudy } from "@/components/study/study-provider";
import { saveMaterial, deleteMaterial, syncCTB } from "@/lib/study.functions";
export const Route = createFileRoute("/materiais")({
  head: () =>
    pageMeta(
      "Materiais de apoio",
      "Enriqueça suas aulas com provas anteriores, textos e materiais de referência.",
    ),
  component: Materials,
});
function Materials() {
  const { session, signIn, study, refresh } = useStudy();
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Prova anterior");
  const [text, setText] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState("");
  const save = useServerFn(saveMaterial),
    remove = useServerFn(deleteMaterial),
    sync = useServerFn(syncCTB);
  const saving = useMutation({
    mutationFn: save,
    onSuccess: (r) => {
      if (r.error) setError(r.error);
      else {
        toast.success("Material adicionado à sua preparação.");
        setOpen(false);
        setText("");
        setTitle("");
        setError("");
        refresh();
      }
    },
    onError: () => setError("Não foi possível salvar. Tente novamente."),
  });
  const deleting = useMutation({
    mutationFn: remove,
    onSuccess: (r) => {
      if (r.error) toast.error(r.error);
      else {
        toast.success("Material excluído.");
        refresh();
      }
    },
    onError: () => toast.error("Não foi possível excluir o material."),
  });
  const syncing = useMutation({
    mutationFn: sync,
    onSuccess: (r) => {
      if (r.error) {
        setError(r.error);
        toast.error(r.error);
      } else {
        toast.success("CTB preparado: seus 20 capítulos estão prontos para gerar aulas.");
        setManual(false);
        setMarkdown("");
        setError("");
        refresh();
      }
    },
    onError: () => toast.error("Não foi possível atualizar o CTB. Tente a importação manual."),
  });
  const prepared = study?.chapters.filter((c) => c.raw_markdown_text).length === 20;
  function requireSession(action: () => void) {
    if (!session) {
      signIn();
      return;
    }
    setError("");
    action();
  }
  async function extract(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      setError("Escolha um arquivo de até 20 MB.");
      return;
    }
    setExtracting(true);
    setError("");
    setTitle(file.name.replace(/\.[^.]+$/, ""));
    try {
      let result = "";
      if (file.name.toLowerCase().endsWith(".pdf")) {
        const pdfjs = await import("pdfjs-dist");
        const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        const loadingTask = pdfjs.getDocument({ data: await file.arrayBuffer() });
        const pdf = await loadingTask.promise;
        try {
          if (pdf.numPages > 350)
            throw new Error("Este material é muito longo. Envie até 350 páginas por arquivo.");
          for (let p = 1; p <= pdf.numPages; p++) {
            const page = await pdf.getPage(p);
            const content = await page.getTextContent();
            result += content.items.map((i) => ("str" in i ? i.str : "")).join(" ") + "\n\n";
            if (result.length > 500000)
              throw new Error("Divida este material em arquivos menores.");
          }
        } finally {
          await loadingTask.destroy();
        }
      } else {
        result = await file.text();
      }
      if (result.trim().length < 50)
        throw new Error(
          "Não encontramos texto legível. PDFs digitalizados precisam de reconhecimento de texto antes do envio.",
        );
      if (result.length > 500000) throw new Error("Divida este material em arquivos menores.");
      setText(result);
      toast.success("Texto extraído. Revise e salve seu material.");
    } catch (err) {
      setText("");
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível ler o arquivo. Cole o texto manualmente.",
      );
    } finally {
      setExtracting(false);
      e.target.value = "";
    }
  }
  return (
    <>
      <PageHeading
        eyebrow="SEU REPERTÓRIO, MAIS FORTE"
        title="Materiais de apoio"
        description="Suas referências tornam a preparação mais completa e as aulas mais estratégicas."
        action={
          <button className="button primary" onClick={() => requireSession(() => setOpen(true))}>
            <Plus size={16} /> Adicionar material
          </button>
        }
      />
      <div className="material-intro">
        <div className="upload-zone">
          <Upload size={29} />
          <h2>Traga suas referências para cá.</h2>
          <p>
            Adicione provas, apostilas ou textos para enriquecer suas aulas.
            <br />
            PDF, TXT ou Markdown · Até 20 MB por arquivo
          </p>
          <button className="button secondary" onClick={() => requireSession(() => setOpen(true))}>
            <Plus size={14} /> Escolher material
          </button>
        </div>
        <div className="panel material-help">
          <h3>O que vale a pena adicionar?</h3>
          <ul>
            <li>
              <Check size={14} /> Prova PRF 2021 · Cebraspe
            </li>
            <li>
              <Check size={14} /> Raio-X estratégico do CTB
            </li>
            <li>
              <Check size={14} /> Dicas e análises da Cebraspe
            </li>
            <li>
              <Check size={14} /> Seus resumos e anotações
            </li>
          </ul>
          <p>
            O conteúdo extraído será usado como referência nas próximas aulas que você preparar.
          </p>
        </div>
      </div>
      <div className="panel material-list">
        <div className="section-heading">
          <h2>Sua biblioteca</h2>
          <span className="week-tag">{study?.materials.length ?? 0} MATERIAIS</span>
        </div>
        {!study?.materials.length ? (
          <div className="empty-state">
            <FileText size={29} />
            <h2>Sua biblioteca começa com uma referência.</h2>
            <p>Adicione o primeiro material para deixar suas aulas ainda mais completas.</p>
          </div>
        ) : (
          study.materials.map((m) => (
            <div className="material-row" key={m.id}>
              <FileText size={23} />
              <div>
                <h3>{m.title}</h3>
                <p>
                  {m.category} · Adicionado em {new Date(m.created_at).toLocaleDateString("pt-BR")}
                </p>
              </div>
              <span className="status done">
                <Check size={11} /> Disponível
              </span>
              <button
                className="icon-button"
                aria-label={`Excluir ${m.title}`}
                disabled={deleting.isPending}
                onClick={() => {
                  if (window.confirm(`Excluir o material “${m.title}”?`))
                    deleting.mutate({ data: { id: m.id } });
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))
        )}
      </div>
      <div className="panel ctb-import-card">
        <BookOpen size={24} />
        <div>
          <h3>Código de Trânsito Brasileiro</h3>
          <p>
            {prepared
              ? "Seus 20 capítulos estão preparados para estudar."
              : "Prepare o texto da Lei nº 9.503/1997 para gerar suas aulas completas."}
            <br />
            Os capítulos complementares III-A, XI-A e XIII-A são incluídos no plano.
          </p>
        </div>
        <div className="ctb-actions">
          <button
            className="button secondary"
            disabled={syncing.isPending}
            onClick={() => requireSession(() => syncing.mutate({ data: {} }))}
          >
            {syncing.isPending ? (
              <LoaderCircle className="spinner" size={14} />
            ) : (
              <RefreshCw size={14} />
            )}{" "}
            {syncing.isPending ? "Preparando CTB..." : prepared ? "Conferir CTB" : "Atualizar CTB"}
          </button>
          <button
            className="button secondary"
            onClick={() => requireSession(() => setManual(true))}
          >
            Importar texto
          </button>
        </div>
      </div>
      <p className="legal-note">
        <ShieldCheck size={14} /> O texto de referência deve ser conferido com a legislação vigente.
        Seus materiais são privados.
      </p>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="modal-overlay" />
          <Dialog.Content className="modal-content">
            <Dialog.Close className="modal-close" aria-label="Fechar">
              <X size={18} />
            </Dialog.Close>
            <Dialog.Title>Adicionar material</Dialog.Title>
            <Dialog.Description>
              Envie um arquivo ou cole o texto. Revise o conteúdo antes de salvar.
            </Dialog.Description>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saving.mutate({ data: { title, category, text } });
              }}
            >
              <label className="form-field">
                Arquivo PDF ou texto
                <input
                  aria-label="Arquivo de referência"
                  type="file"
                  accept=".pdf,.txt,.md"
                  onChange={extract}
                />
              </label>
              {extracting && (
                <p>
                  <LoaderCircle className="spinner" size={15} /> Extraindo o texto do material...
                </p>
              )}
              <label className="form-field">
                Título do material
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  maxLength={200}
                  placeholder="Ex.: Prova PRF 2021 — Cebraspe"
                />
              </label>
              <label className="form-field">
                Categoria
                <select value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option>Prova anterior</option>
                  <option>Análise estratégica</option>
                  <option>Dicas Cebraspe</option>
                  <option>Resumo e anotações</option>
                </select>
              </label>
              <label className="form-field">
                Texto de referência
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  required
                  minLength={50}
                  maxLength={500000}
                  placeholder="Cole o conteúdo ou envie um arquivo acima..."
                />
              </label>
              {error && (
                <div role="alert" className="error-message">
                  {error}
                </div>
              )}
              <div className="form-actions">
                <Dialog.Close className="button secondary" type="button">
                  Cancelar
                </Dialog.Close>
                <button className="button primary" disabled={saving.isPending || extracting}>
                  {saving.isPending ? "Salvando..." : "Salvar material"}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <Dialog.Root open={manual} onOpenChange={setManual}>
        <Dialog.Portal>
          <Dialog.Overlay className="modal-overlay" />
          <Dialog.Content className="modal-content">
            <Dialog.Close className="modal-close" aria-label="Fechar">
              <X size={18} />
            </Dialog.Close>
            <Dialog.Title>Importar texto do CTB</Dialog.Title>
            <Dialog.Description>
              Cole o texto completo com os títulos dos capítulos I a XX, ou escolha um arquivo de
              texto.
            </Dialog.Description>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                syncing.mutate({ data: { markdown } });
              }}
            >
              <label className="form-field">
                Arquivo do CTB
                <input
                  type="file"
                  accept=".md,.txt"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      if (file.size > 2000000) {
                        setError("Escolha um texto de até 2 MB.");
                        return;
                      }
                      setMarkdown(await file.text());
                    }
                  }}
                />
              </label>
              <label className="form-field">
                Texto completo da lei
                <textarea
                  value={markdown}
                  onChange={(e) => setMarkdown(e.target.value)}
                  required
                  maxLength={2000000}
                  placeholder="CAPÍTULO I — DISPOSIÇÕES PRELIMINARES..."
                />
              </label>
              {error && (
                <div role="alert" className="error-message">
                  {error}
                </div>
              )}
              <div className="form-actions">
                <Dialog.Close className="button secondary" type="button">
                  Cancelar
                </Dialog.Close>
                <button className="button primary" disabled={syncing.isPending}>
                  {syncing.isPending ? "Importando..." : "Preparar 20 capítulos"}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
