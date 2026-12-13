import type { Json } from "@/integrations/supabase/types";

// Client-safe catalog of the "Resoluções CONTRAN" track. It is separate from the 20-day CTB
// plan (ctb_chapters/lessons); module content lives in public.track_lessons (track = 'contran').

export const CONTRAN_TRACK = "contran" as const;

export type ContranModule = {
  number: number;
  title: string;
  resolutions: string;
};

export const CONTRAN_MODULES: readonly ContranModule[] = [
  {
    number: 1,
    title: "Fiscalização de Alcoolemia e Substâncias Psicoativas",
    resolutions: "Res. 432/2013 e alterações vigentes",
  },
  {
    number: 2,
    title: "Sinalização de Trânsito — MBST",
    resolutions: "Res. 973/2022",
  },
  {
    number: 3,
    title: "Pesos, Dimensões e AET",
    resolutions: "Res. 882/2021 e normas de CVC vigentes",
  },
  {
    number: 4,
    title: "Transporte de Cargas Indivisíveis, Perigosas e Acondicionamento",
    resolutions: "Res. 945/2022, Res. 955/2022 e amarração de cargas",
  },
  {
    number: 5,
    title: "Equipamentos Obrigatórios e Sistema de Iluminação",
    resolutions: "Res. 993/2023 e Res. 970/2022",
  },
  {
    number: 6,
    title: "Películas, Vidros de Segurança e Visibilidade",
    resolutions: "Res. 960/2022 e alterações vigentes",
  },
  {
    number: 7,
    title: "Transporte de Crianças, Capacete e Ciclomotores/Autopropelidos",
    resolutions: "Res. 819/2021, Res. 940/2022 e Res. 996/2023",
  },
  {
    number: 8,
    title: "Fiscalização por Videomonitoramento, Radar e MBFT",
    resolutions: "Res. 909/2022, Res. 798/2020 e Res. 985/2022",
  },
  {
    number: 9,
    title: "Identificação Veicular, Placas Mercosul (PIV) e Chassi/Motor",
    resolutions: "Res. 969/2022 e Res. 968/2022",
  },
  {
    number: 10,
    title: "Processo Administrativo, Defesa, Recursos e Suspensão",
    resolutions: "Res. 918/2022 e Res. 723/2018 atualizada",
  },
];

export function contranModule(number: number): ContranModule | undefined {
  return CONTRAN_MODULES.find((m) => m.number === number);
}

export function moduleLabel(number: number) {
  return `MÓDULO ${String(number).padStart(2, "0")}`;
}

export const CONTRAN_PREPARING =
  "Conteúdo em preparação — este módulo estará disponível em breve no seu cronograma";

/** One published module as served to the app; absent rows mean the module is still being prepared. */
export type ContranLesson = {
  id: string;
  module_number: number;
  title: string;
  resolutions: string;
  content_markdown: string;
  diagrams: Json;
  roteiro_audio: string | null;
  audio_url: string | null;
  is_complete: boolean;
};
