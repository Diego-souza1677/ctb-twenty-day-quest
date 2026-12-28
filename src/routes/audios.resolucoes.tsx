import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { CONTRAN_MODULES, moduleLabel } from "@/lib/contran";
import { getContranAudios } from "@/lib/contran.functions";
import { useStudy } from "@/components/study/study-provider";
import { AudioPlaylist, type AudioTrack } from "@/components/study/audio-playlist";
import { PageHeading, pageMeta, RouteError, QueryError } from "@/components/study/shared";

export const Route = createFileRoute("/audios/resolucoes")({
  head: () =>
    pageMeta(
      "Resoluções em Áudio",
      "Os podcasts dos 10 módulos de Resoluções do CONTRAN em sequência.",
    ),
  component: ContranAudios,
  errorComponent: RouteError,
});

function ContranAudios() {
  // Same rule as /resolucoes: the CONTRAN catalog is public.
  const { session } = useStudy();
  const audios = useQuery({
    queryKey: ["contran-audios"],
    queryFn: () => getContranAudios(),
    staleTime: 300000,
  });

  const tracks: AudioTrack[] = CONTRAN_MODULES.map((m) => ({
    number: m.number,
    label: `${moduleLabel(m.number).replace("MÓDULO", "Módulo")} · ${m.title}`,
    title: m.title,
    detail: m.resolutions,
    audioUrl: audios.data?.find((a) => a.module === m.number)?.audioUrl ?? null,
  }));

  return (
    <>
      <PageHeading
        eyebrow="PODCAST PRF · 10 MÓDULOS"
        title="Resoluções em Áudio"
        description="Os resumos em áudio dos módulos de Resoluções do CONTRAN, em ordem. Ao terminar uma faixa, a próxima começa sozinha."
      />
      {audios.isPending ? (
        <div className="empty-state panel" role="status">
          <LoaderCircle className="spinner" size={26} />
          <p>Carregando os áudios…</p>
        </div>
      ) : audios.isError ? (
        <QueryError
          text="Não foi possível carregar os áudios."
          onRetry={() => void audios.refetch()}
        />
      ) : (
        <AudioPlaylist
          tracks={tracks}
          storageKey={`serei-prf:audios-ouvidos:contran:${session?.user.id ?? "visitante"}`}
          fileLabel="modulo"
          listLabel="Áudios das Resoluções CONTRAN"
        />
      )}
    </>
  );
}
