---
description: Gerar aulas offline do SEREI-PRF (CTB + Resoluções CONTRAN vigentes) em scripts/lessons-batch.json e importar para public.lessons no Supabase sem gastar cota da API web.
---

# Workflow: Gerar Aulas Offline — SEREI-PRF (CTB + CONTRAN + Direito)

Este workflow orienta a geração offline das aulas do **SEREI-PRF**, com foco exclusivo em **Legislação de Trânsito**: Código de Trânsito Brasileiro (Lei nº 9.503/1997) e **Resoluções do CONTRAN vigentes**, no estilo da banca **Cebraspe/CESPE**, salvando diretamente no Supabase via `scripts/import-lessons.mjs`.

## 1. Escopo e Regras Normativas

- **Matéria exclusiva:** Código de Trânsito Brasileiro (CTB) e Resoluções do CONTRAN vigentes correlatas ao capítulo do dia.
- **Vigilância legislativa:** Nunca trate dispositivos vetados ou revogados como regra vigente. Sempre destaque alterações legislativas recentes (ex.: Lei nº 14.071/2020, Lei nº 14.229/2021, Lei nº 14.440/2022, Lei nº 14.599/2023) e atualizações de Resoluções CONTRAN (ex.: consolidações recentes como Resoluções 789/2020, 798/2020, 811/2020, 918/2022, 955/2022, 996/2023, etc., conforme o tema).
- **Restrições de formatação do app:**
  - Nunca use LaTeX ou cifrões (`$`).
  - Nunca use HTML ou blocos Mermaid.
  - Use Markdown GFM limpo, com tabelas comparativas bem formadas (uma linha por linha da tabela).
  - Não invente estatísticas de incidência nem atribua questões inéditas a provas oficiais.

## 2. Estrutura Pedagógica Obrigatória de Cada Aula

Cada objeto de aula em `scripts/lessons-batch.json` deve conter os metadados do capítulo (`day_number`, `roman_numeral`, `title`, `article_range`), os 7 blocos pedagógicos abaixo **e obrigatoriamente pelo menos 1 ou 2 fluxogramas em `diagrams` + pelo menos 1 ou 2 mapas mentais visuais em `mindmaps`**:

1. **`alerta_banca`**:
   - Foco de cobrança do Cebraspe/CESPE no capítulo.
   - Aviso objetivo de alterações normativas recentes do CTB e das Resoluções do CONTRAN aplicáveis ao tema.

2. **`base_legal_destacada`**:
   - Artigos literais essenciais do CTB e das Resoluções CONTRAN relacionadas ao tema.
   - Use **negrito** nos termos críticos: **prazos**, **exceções**, **"salvo"**, **"vedado"**, **"exceto"**, **"facultativo/obrigatório"**, e **competências** (CONTRAN, SENATRAN, CETRAN/CONTRANDIFE, PRF, DETRAN, órgãos executivos rodoviários e municipais).

3. **`explicacao_esquematizada`**:
   - Explicação aprofundada, clara e objetiva dos institutos do capítulo e de sua integração com as Resoluções do CONTRAN.
   - Deve incluir **tabelas comparativas** em Markdown (prazos, categorias, competências, penalidades, medidas administrativas ou classificações).

4. **`cena_operacional`**:
   - Situação hipotética realista de abordagem/fiscalização da **Polícia Rodoviária Federal (PRF)** em rodovia federal, aplicando a regra legal e a Resolução CONTRAN pertinente, com desfecho técnico fundamentado.

5. **`radar_pegadinhas`**:
   - Lista com **3 a 5 armadilhas clássicas do Cebraspe** (ex.: inversão de competência entre CONTRAN e SENATRAN, troca de "vedado" por "permitido", confusão de prazos ou de esfera de atuação da PRF vs. órgãos municipais/estaduais).

6. **`sintese_relampago`**:
   - Exatamente **4 tópicos curtos** de alta densidade para revisão rápida pré-prova.

7. **`roteiro_audio`** — **bate-papo descontraído estilo podcast, com dois apresentadores**:
   - **`[PROF]`**: professor especialista na PRF, didático e bem-humorado, que explica a regra e fecha cada dúvida.
   - **`[ALUNO]`**: co-host concurseiro que faz perguntas práticas, pede exemplos de rodovia e aponta as pegadinhas da banca Cebraspe/CESPE.
   - **Formato estrito:** cada fala em **uma linha própria** (no JSON, separe as falas com `\n`), iniciada **exatamente** por `[PROF]:` ou `[ALUNO]:`. Nenhum outro rótulo, nome ou narrador. Alterne as falas (pelo menos 20), começando e terminando com `[PROF]:`.
   - **Proibido:** Markdown, asteriscos (`*`), hashtags (`#`), tabelas (`|`), listas com marcadores, emojis, blocos de código ou cifrões (`$`). Prefira números e artigos por extenso ("artigo vinte e nove") para a leitura em voz alta.
   - **Extensão:** nas duas trilhas, **25 a 30 minutos** (**3.800 a 4.800 palavras**), proporcional ao número de artigos vigentes: capítulo curto perto de 3.800 palavras (cerca de 25 minutos), capítulo extenso entre 4.500 e 4.800 (cerca de 28 a 30 minutos). Exceção única: o **Dia 15** (arts. 161 a 255, 103 artigos) vai até **12.000 palavras** (cerca de 85 a 90 minutos). Os prefixos não contam.
   - **Profundidade:** aula completa, pausada e explicativa. O roteiro percorre a norma **em sequência** e dá a **cada artigo vigente** a sua própria explicação, citando-o por extenso ("artigo quinto"), com as quatro partes:
     1. **Regra principal** em linguagem clara e didática;
     2. **Parágrafos, incisos, exceções, prazos e números exatos** do artigo;
     3. **Exemplo prático de fiscalização ou abordagem da PRF** na rodovia federal;
     4. **Pegadinha clássica do Cebraspe/CESPE** (troca de órgão, de prazo, de exceção ou palavra absoluta), com a versão correta.
   - **Proibido:** resumir regras, citar artigos de passagem ou agrupar artigos diferentes na mesma frase corrida. Artigo vetado ou revogado aparece só para ser identificado como tal, numa fala curta.
   - **Fechamento obrigatório:** rodada de **10 afirmações comentadas de Certo ou Errado** no estilo Cebraspe (o `[ALUNO]` lê a afirmação, o `[PROF]` dá o gabarito, o motivo e o artigo) e, por fim, o **resumo dos números e prazos-chave** do capítulo, na última fala do `[PROF]`.
   - **Cobertura:** todo item de `required_articles` precisa aparecer citado por si no áudio e no texto, ou o `--check` falha.
   - **Papéis:** o `[ALUNO]` levanta as dúvidas e as pegadinhas do Cebraspe; o `[PROF]` as desmonta com a regra vigente (CTB + CONTRAN) e o exemplo de abordagem da PRF de cada artigo.
   - **Player:** o app lê `[PROF]` e `[ALUNO]` com duas vozes `pt-BR` distintas (Web Speech API), remove os prefixos da fala e da legenda e mostra quem está falando. Roteiros antigos em texto corrido continuam funcionando (lidos só pela voz do professor). Se `audio_url` tiver um MP3, ele tem prioridade.
   - **Exemplo:**

```text
[PROF]: Fala, futuro PRF! Hoje o papo é sobre as disposições preliminares do CTB.
[ALUNO]: Professor, a primeira dúvida: estacionamento de shopping é via terrestre?
[PROF]: É sim! O artigo segundo equipara as áreas privadas de uso coletivo às vias terrestres.
[ALUNO]: Então a pegadinha é a banca dizer que o CTB não vale ali, certo?
[PROF]: Exatamente. Item errado na certa.
```

8. **`diagrams` (Obrigatório: 1 a 3 fluxogramas ricos)** e **`mindmaps` (Obrigatório: 1 a 2 mapas mentais visuais)**:
   - **`diagrams`**: array de `{ "title": "...", "nodes": ["etapa 1", "etapa 2", ...] }` (2 a 6 nós por fluxograma), gravado na coluna `diagrams` (`jsonb`) e exibido na aba *Esquemas visuais* e na apostila PDF. Deve organizar hierarquias do CTB, competências do SNT, classificações, penalidades e prazos.
   - **`mindmaps`**: array de objetos `MindMap` (validado pelo schema de `src/lib/mindmap.ts` e serializado automaticamente como blocos `:::mindmap ... :::` em `content_markdown` pelo `import-lessons.mjs` para renderizar o `VisualMindMap`). Cada mapa deve conter:
     - `title`: título curto (`"Tema — Arts. X–Y"`)
     - `article_ids`: array com os IDs dos artigos (ex.: `["1", "2", "3"]`)
     - `central_node`: `{ "label": "até 12 palavras", "icon_name": "shield|car|scale|clock|file-check|alert-triangle|check|git-branch", "subtitle": "até 24 palavras" }`
     - `branches`: 3 a 6 ramos, cada um com `color` (`"navy" | "gold" | "emerald" | "crimson" | "sky"`), `icon`, `title` (até 12 palavras), `mnemonic_hook` (gatilho visual/acrônimo até 35 palavras) e `leaves` (**mínimo 2** e até 12 frases curtas, incluindo pegadinhas Cebraspe).

## 3. Formato do Arquivo `scripts/lessons-batch.json`

```json
{
  "lessons": [
    {
      "day_number": 1,
      "roman_numeral": "I",
      "title": "Disposições Preliminares",
      "article_range": "Arts. 1º a 4º",
      "required_articles": ["1", "2", "3", "4"],
      "alerta_banca": "...",
      "base_legal_destacada": "...",
      "explicacao_esquematizada": "...",
      "cena_operacional": "...",
      "radar_pegadinhas": ["...", "...", "..."],
      "sintese_relampago": ["...", "...", "...", "..."],
      "roteiro_audio": "[PROF]: Fala, futuro PRF!...\n[ALUNO]: Professor, e a pegadinha da banca?...\n[PROF]: ...",
      "diagrams": [
        {
          "title": "Abrangência do CTB",
          "nodes": ["Vias terrestres abertas à circulação", "Vias urbanas, rurais e privadas de uso coletivo", "Responsabilidade objetiva dos órgãos do SNT"]
        }
      ],
      "mindmaps": [
        {
          "title": "Disposições Preliminares — Arts. 1º a 4º",
          "article_ids": ["1", "2", "3", "4"],
          "central_node": {
            "label": "Disposições Preliminares",
            "icon_name": "shield",
            "subtitle": "Alcance do CTB, responsabilidade objetiva e vias equiparadas"
          },
          "branches": [
            {
              "color": "navy",
              "icon": "car",
              "title": "Conceito de Trânsito",
              "mnemonic_hook": "C-P-E-C: Circulação, Parada, Estacionamento e Carga/Descarga",
              "leaves": [
                "Pessoas, veículos e animais",
                "Vias terrestres abertas à circulação"
              ]
            },
            {
              "color": "crimson",
              "icon": "alert-triangle",
              "title": "Vias Equiparadas",
              "mnemonic_hook": "Praia, Condomínio e Shopping também têm multa!",
              "leaves": [
                "Praias abertas à circulação pública",
                "Condomínios autônomos e estacionamentos coletivos"
              ]
            }
          ]
        }
      ],
      "is_complete": true
    }
  ]
}
```

> Nota: O script `scripts/import-lessons.mjs` monta automaticamente o `content_markdown` completo a partir dos 6 blocos textuais (caso `content_markdown` não seja informado explicitamente), higieniza `roteiro_audio`, resolve `user_id` e `chapter_id` na tabela `ctb_chapters` e realiza o `upsert` em `public.lessons`.

## 4. Como Executar a Importação para o Supabase

1. Garanta que o arquivo `.env` na raiz do projeto possua:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` (recomendado para operações administrativas com bypass de RLS) **ou** `SUPABASE_PUBLISHABLE_KEY` + `SUPABASE_USER_EMAIL` + `SUPABASE_USER_PASSWORD`.
   - Opcionalmente, `SUPABASE_USER_ID` se houver múltiplos usuários em `ctb_chapters`.
2. Gere ou atualize `scripts/lessons-batch.json` com o lote desejado (ex.: dias 1 a 5, 6 a 10, 11 a 15, 16 a 20).
3. Valide sem gravar nada (inclui os limites do schema de mapas mentais, que o app descartaria em silêncio, o formato `[PROF]:`/`[ALUNO]:` com 3.800 a 4.800 palavras e a citação de cada item de `required_articles` no texto e no áudio). `--days N-M` limita a validação e a importação a esses dias do lote; sem ele, vale o lote inteiro:

```powershell
node scripts/import-lessons.mjs --check --days 1-5
```

4. Com `Lote válido`, importe. O script valida todas as aulas selecionadas antes da primeira escrita:

```powershell
node scripts/import-lessons.mjs --days 1-5
```

5. Confira a saída no terminal (`[OK] Dia X ... -> lesson_id=...`).

6. Gere e publique o podcast em MP3 com vozes neurais (`[PROF]` = `pt-BR-AntonioNeural`, `[ALUNO]` = `pt-BR-FranciscaNeural`). O script sobe `dia-N.mp3` e `dia-N.cues.json` (tempo de cada fala; o player não usa hoje) no bucket público `lesson-audios` e grava `audio_url`. Cada aula de 25 a 30 minutos leva vários minutos; rode em segundo plano:

```powershell
node scripts/generate-podcast-audio.mjs --days 6-10
```

   Use `--dry-run --out <pasta>` para gerar só os arquivos locais. Se um `roteiro_audio` mudar numa reimportação, o import desvincula o MP3 antigo (`[AVISO]`) e este passo deve ser repetido para o dia.

7. Valide a aula diretamente na rota `/aula/<dia>` do SEREI-PRF.

## 5. Trilha Resoluções CONTRAN (`track = "contran"`)

Trilha separada dos 20 dias do CTB, com os 10 módulos de `src/lib/contran.ts` (rota `/resolucoes`). Um módulo sem linha publicada aparece como *"Conteúdo em preparação — este módulo estará disponível em breve no seu cronograma"*.

**Lote.** Mesmos blocos, mapas, fluxogramas e roteiro das seções 2 e 3, com estas diferenças:

```json
{
  "track": "contran",
  "lessons": [
    {
      "module_number": 1,
      "title": "Fiscalização de Alcoolemia e Substâncias Psicoativas",
      "resolutions": "Res. 432/2013 e alterações vigentes",
      "alerta_banca": "...",
      "base_legal_destacada": "...",
      "explicacao_esquematizada": "...",
      "cena_operacional": "...",
      "radar_pegadinhas": ["..."],
      "sintese_relampago": ["...", "...", "...", "..."],
      "roteiro_audio": "[PROF]: ...\n[ALUNO]: ...\n[PROF]: ...",
      "diagrams": [{ "title": "...", "nodes": ["...", "..."] }],
      "mindmaps": [{ "title": "...", "article_ids": ["1", "2"], "central_node": { "label": "...", "icon_name": "scale", "subtitle": "..." }, "branches": [] }],
      "is_complete": true
    }
  ]
}
```

- `module_number` (1 a 10), `title` e `resolutions` substituem `day_number`, `roman_numeral` e `article_range`. Em `article_ids` vão os artigos da resolução.
- `required_articles` (obrigatório): todos os artigos e anexos da norma, como `["1", "2", "Anexo I"]`; com mais de uma resolução no módulo, prefixe o número dela: `["945:1", "955:1", "955:Anexo"]`. O `--check` falha se qualquer item não estiver citado por si no `content_markdown` ("Art. 5º", "arts. 51 e 52", "Anexo II") e no `roteiro_audio` ("artigo quinto", "artigos cinquenta e um e cinquenta e dois", "anexo dois"). Intervalos ("arts. 1º a 5º") não contam.
- `roteiro_audio` com 3.800 a 4.800 palavras faladas, com as quatro partes por artigo vigente e o fechamento de 10 afirmações de Certo ou Errado da seção 7.
- O `--check` exige, por módulo, pelo menos 3.000 palavras de texto fora dos mapas, 1.500 na `explicacao_esquematizada` e 2 tabelas Markdown, e recusa expressões vagas ("dentre outras", "entre outros", "etc.", "conforme critérios da norma", "nos termos da norma", "e assim por diante", "demais casos previstos"). A trilha `ctb` mantém o piso de 800 palavras, sem exigir tabelas.
- Siga a seção **Completude Normativa e Didática Explicativa** da skill `matt-prf-lessons`.

**Comandos.**

```powershell
node scripts/import-lessons.mjs --check --modules 1-5   # o "track" vem do lote (ou --track contran)
node scripts/import-lessons.mjs --modules 1-5
node scripts/generate-podcast-audio.mjs --track contran --modules 1-10
```

O áudio sai como `contran-N.mp3` (+ `contran-N.cues.json`) no bucket `lesson-audios` e grava `track_lessons.audio_url`.

Para corrigir só o texto de um módulo já publicado, mantendo o MP3, use `--keep-audio` (apenas na trilha `contran`). A regra de 3.800 a 4.800 palavras deixa de valer para esse roteiro, e o importador grava só se o `roteiro_audio` do lote for idêntico ao publicado e houver MP3 em todos os módulos; se não, para sem gravar nada:

```powershell
node scripts/import-lessons.mjs scripts/contran-batch-modulos-1-5.json --keep-audio
```

**Tabela `public.track_lessons`** (migração `supabase/migrations/20261213120000_track_lessons.sql`, que também concede SELECT a `anon`/`authenticated` e escrita à `service_role`; aplique com `npx supabase db push` e regenere `src/integrations/supabase/types.ts`, como descrito em `AGENTS.md`): `id uuid pk default gen_random_uuid()`, `track text not null check (track in ('contran'))`, `module_number int not null check (module_number between 1 and 10)`, `title text not null`, `resolutions text not null`, `content_markdown text not null`, `diagrams jsonb not null default '[]'`, `roteiro_audio text`, `audio_url text`, `is_complete boolean not null default false`, `generated_at timestamptz`, `created_at`/`updated_at timestamptz default now()`, `unique (track, module_number)`. RLS ligado, só com SELECT para `anon` e `authenticated`; a escrita fica com a service role do importador.

## 6. Trilhas de Direito do Bloco III (`igualdade_racial`, `adm`, `const`, `leg_esp`, `penal`, `proc_penal`, `dh`)

Cada trilha tem módulos numerados de 1 a 10 em `src/lib/tracks.ts` (rotas `/trilhas/$trilha/$modulo`), gravados em `public.track_lessons` como os da trilha `contran` e revisados na mesma fila. Um módulo `pendente` no catálogo, ou sem linha publicada, aparece como "Conteúdo em preparação".

**Fonte única.** A letra da lei vem só dos arquivos de `referencia-ctresb/` (cópias sem alteração de `ctresb/leis`; veja `referencia-ctresb/README.md`). Artigo, inciso, pena, prazo ou lei de alteração que não esteja nesses arquivos não entra no texto nem nas questões: vai para `pendencias` no lote, até o arquivo ser acrescentado à pasta. A didática, as pegadinhas e as questões inéditas são redigidas a partir dos artigos lidos, conferidos um a um.

**Lote.** Um módulo por lote, em `scripts/direito-batch-<trilha>-<N>.json` (`{ "track": "<trilha>", "lessons": [ ... ] }`), com os mesmos campos e pisos da seção 5, mais:
- `resolutions`: as leis estudadas, como o aluno as vê ("Lei nº 7.716/1989, com as alterações da Lei nº 14.532/2023");
- `sources` (obrigatório): os caminhos de `referencia-ctresb/` lidos; o `--check` falha se algum não existir;
- `pendencias`: os pontos do tema que os arquivos não cobrem (não aparecem para o aluno);
- `required_articles` com o número da lei como prefixo: `["7716:1", "7716:2-A", "14532:1"]`.

**Revisões.** `scripts/revisoes/<trilha>-<N>.json` (por exemplo `igualdade_racial-1.json`), com `track` igual à trilha, `day_number` igual ao módulo e `sources` com os mesmos caminhos. O `validar-revisoes.mjs` recusa a fonte que não exista e o item cuja `legal_basis` cite "Lei nº N/AAAA" ou "Decreto-Lei nº N/AAAA" fora de `sources`.

**Comandos.**

```powershell
node scripts/import-lessons.mjs scripts/direito-batch-igualdade_racial-1.json --check
node scripts/validar-revisoes.mjs igualdade_racial-1
node scripts/gerar-revisoes.mjs igualdade_racial-1
node scripts/generate-podcast-audio.mjs --track igualdade_racial --modules 1
```
