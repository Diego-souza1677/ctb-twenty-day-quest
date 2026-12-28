import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle } from "lucide-react";
import { catalogOptions } from "@/lib/study.queries";
import { getCtbAudios } from "@/lib/study.functions";
import { useStudy } from "@/components/study/study-provider";
import { SignInGate } from "@/components/study/sign-in-gate";
import { AudioPlaylist, type AudioTrack } from "@/components/study/audio-playlist";
import { PageHeading, pageMeta, RouteError, useChapters } from "@/components/study/shared";

export const Route = createFileRoute("/audios/ctb")({
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogOptions),
  head: () =>
    pageMeta(
      "CTB em Áudio",
      "Os podcasts das 20 aulas do CTB em sequência, para ouvir capítulo por capítulo.",
    ),
  component: CtbAudios,
  errorComponent: RouteError,
});

function CtbAudios() {
  return (
    <>
      <PageHeading
        eyebrow="PODCAST PRF · 20 AULAS"
        title="CTB em Áudio"
        description="Os resumos em áudio das 20 aulas, na ordem do cronograma. Ao terminar uma faixa, a próxima começa sozinha."
      />
      <SignInGate text="Entre na sua conta para ouvir os áudios das suas aulas do CTB.">
        <CtbPlaylist />
      </SignInGate>
    </>
  );
}

function CtbPlaylist() {
  const { session } = useStudy();
  const userId = session?.user.id;
  const chapters = useChapters();
  const get = useServerFn(getCtbAudios);
  const audios = useQuery({
    queryKey: ["ctb-audios", userId],
    queryFn: () => get(),
    enabled: Boolean(userId),
    staleTime: 300000,
  });

  if (audios.isPending)
    return (
      <div className="empty-state panel" role="status">
        <LoaderCircle className="spinner" size={26} />
        <p>Carregando os áudios…</p>
      </div>
    );
  if (audios.isError)
    return (
      <div className="empty-state panel">
        <p>Não foi possível carregar os áudios.</p>
        <button className="button secondary" onClick={() => void audios.refetch()}>
          Tentar novamente
        </button>
      </div>
    );

  const tracks: AudioTrack[] = [...chapters]
    .sort((a, b) => a.day_number - b.day_number)
    .map((c) => ({
      number: c.day_number,
      label: `Dia ${String(c.day_number).padStart(2, "0")} · Capítulo ${c.roman_numeral} — ${c.title} (${c.article_range})`,
      title: c.title,
      audioUrl: audios.data.find((a) => a.day === c.day_number)?.audioUrl ?? null,
    }));

  return (
    <AudioPlaylist
      tracks={tracks}
      storageKey={`serei-prf:audios-ouvidos:ctb:${userId}`}
      fileLabel="dia"
      listLabel="Áudios das aulas do CTB"
    />
  );
}
