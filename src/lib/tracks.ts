import type { Json } from "@/integrations/supabase/types";

// Client-safe catalog of the Direito tracks (Bloco III). Like the CONTRAN track, each one keeps
// its modules in public.track_lessons and its review blocks in public.review_cycle_questions,
// with day_number holding the module number. Law text comes only from referencia-ctresb/;
// a module whose source is not there yet stays "pendente" and the app shows it in preparation.

export const LAW_TRACKS = [
  "igualdade_racial",
  "adm",
  "const",
  "leg_esp",
  "penal",
  "proc_penal",
  "dh",
] as const;
export type LawTrack = (typeof LAW_TRACKS)[number];

export function isLawTrack(value: unknown): value is LawTrack {
  return typeof value === "string" && (LAW_TRACKS as readonly string[]).includes(value);
}

export type LawModule = {
  number: number;
  title: string;
  /** Laws the module covers, as shown to the student. */
  laws: string;
  /** referencia-ctresb/ paths the module is built from; empty while the source is missing. */
  sources: readonly string[];
  status: "planejado" | "pendente";
};

export type LawTrackInfo = {
  /** URL segment of /trilhas/$trilha. */
  slug: string;
  title: string;
  /** Short name for diagnosis subjects and tags. */
  short: string;
  modules: readonly LawModule[];
};

export const LAW_TRACK_INFO: Record<LawTrack, LawTrackInfo> = {
  igualdade_racial: {
    slug: "igualdade-racial",
    title: "Igualdade Racial, Racismo Estrutural e Institucional",
    short: "Igualdade Racial",
    modules: [
      {
        number: 1,
        title: "Crimes de Preconceito de Raça ou de Cor e Injúria Racial",
        laws: "Lei nº 7.716/1989, com as alterações da Lei nº 14.532/2023",
        sources: [
          "referencia-ctresb/federal/leis-ordinarias/1989/lei-7716-1989-01-05.md",
          "referencia-ctresb/federal/leis-ordinarias/2023/lei-14532-2023-01-11.md",
        ],
        status: "planejado",
      },
      {
        number: 2,
        title: "Estatuto da Igualdade Racial",
        laws: "Lei nº 12.288/2010",
        sources: [
          "referencia-ctresb/federal/leis-ordinarias/2010/lei-12288-2010-07-20.md",
          // Arts. 54, 60 and 64 of the Statute point to Lei nº 7.716/1989.
          "referencia-ctresb/federal/leis-ordinarias/1989/lei-7716-1989-01-05.md",
        ],
        status: "planejado",
      },
      {
        number: 3,
        title: "Racismo Estrutural e Institucional e Abordagem Policial Não Discriminatória",
        laws: "Fonte a definir",
        sources: [],
        status: "pendente",
      },
    ],
  },
  adm: {
    slug: "administrativo",
    title: "Direito Administrativo",
    short: "Administrativo",
    modules: [],
  },
  const: {
    slug: "constitucional",
    title: "Direito Constitucional",
    short: "Constitucional",
    modules: [],
  },
  leg_esp: {
    slug: "legislacao-especial",
    title: "Legislação Especial",
    short: "Leg. Especial",
    modules: [],
  },
  penal: { slug: "penal", title: "Direito Penal", short: "Penal", modules: [] },
  proc_penal: {
    slug: "processo-penal",
    title: "Processo Penal",
    short: "Proc. Penal",
    modules: [],
  },
  dh: {
    slug: "direitos-humanos",
    title: "Direitos Humanos",
    short: "Direitos Humanos",
    modules: [],
  },
};

export function lawTrackBySlug(slug: string): LawTrack | undefined {
  return LAW_TRACKS.find((t) => LAW_TRACK_INFO[t].slug === slug);
}

export function lawModule(track: LawTrack, number: number): LawModule | undefined {
  return LAW_TRACK_INFO[track].modules.find((m) => m.number === number);
}

export const LAW_PREPARING =
  "Conteúdo em preparação — este módulo estará disponível em breve no seu cronograma";

/** One published law module as served to the app; absent rows mean it is still being prepared. */
export type LawLesson = {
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
