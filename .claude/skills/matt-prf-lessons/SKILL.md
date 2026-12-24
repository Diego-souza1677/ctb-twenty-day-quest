---
name: matt-prf-lessons
description: Metodologia Matt Pocock aplicada à estruturação pedagógica, schemas e geração determinística de aulas do CTB e Resoluções do CONTRAN para o concurso da PRF (banca Cebraspe). Use sempre que criar, revisar, estruturar ou importar lotes de aulas no SEREI-PRF: os Dias 1 a 20 do CTB ou os Módulos 1 a 10 das Resoluções CONTRAN.
---

# Aulas SEREI-PRF: Plan → Validate → Import → Audio

Uma **aula** é a unidade de estudo de um dia (cerca de 5 h, 5 dias por semana, 20 dias). Um **lote** é o conjunto de aulas gravado de uma vez em `scripts/lessons-batch.json` e importado para `public.lessons`.

Há duas **trilhas**, escolhidas pelo campo `"track"` do lote:
- `ctb` (padrão, já completa): Dia N = Capítulo N do CTB, em `ctb_chapters`/`lessons`. Um lote CONTRAN nunca altera essa trilha.
- `contran`: os 10 módulos de Resoluções do CONTRAN, cada aula identificada por `module_number` (1 a 10), gravada em `public.track_lessons` e com áudio `contran-N.mp3`. O catálogo dos módulos está em `src/lib/contran.ts`; o contrato extra fica na seção 5 do workflow.

O **contrato** é a fonte única de verdade: o formato de cada campo, com exemplo completo, está em [`.agent/workflows/gerar-aulas.md`](../../../.agent/workflows/gerar-aulas.md), e o validador executável é `node scripts/import-lessons.mjs --check`. Leia o workflow antes de escrever a primeira aula do lote.

## Passos

### 1. Planejar o lote

Monte uma tabela com uma linha por dia: dia → capítulo do CTB → `article_range` → Resoluções do CONTRAN correlatas. Na trilha `contran`, a linha é: módulo → resoluções do módulo (número, ano, alterações e revogações vigentes) → artigos e anexos de cada uma, para conferir a cobertura integral no passo 2.

- O Dia N é o Capítulo N do CTB, em algarismo romano (`roman_numeral`). Os capítulos suplementares (III-A, XI-A, XIII-A) entram na aula do capítulo anterior.
- Para cada resolução, registre o número, o ano e se está vigente. Cite número e ano somente quando tiver certeza. Na dúvida, escreva "conforme resolução do CONTRAN" e liste a dúvida para o usuário conferir. Uma resolução revogada só aparece acompanhada do alerta de revogação e da norma que a substituiu.

**Concluído quando** todo dia do lote tem a linha preenchida e toda resolução citada tem status de vigência ou está na lista de dúvidas.

### 2. Escrever as aulas no contrato

Substitua o conteúdo de `scripts/lessons-batch.json` pelo lote novo. Os lotes anteriores ficam no histórico do git e no Supabase. Cada aula tem os blocos atômicos abaixo.

**Teoria esquematizada.** Escreva os seis blocos textuais (`alerta_banca`, `base_legal_destacada`, `explicacao_esquematizada`, `cena_operacional`, `radar_pegadinhas`, `sintese_relampago`). O importador monta o `content_markdown` a partir deles e anexa os mapas mentais. Use tópicos diretos, tabelas comparativas de prazos, penalidades e medidas administrativas, exceções legais em **negrito** e alertas de pegadinhas Cebraspe/CESPE. A cobertura é **exaustiva**: todo artigo do `article_range` aparece na explicação, inclusive os vetados e revogados, identificados como tal.

**Mapas mentais (`mindmaps`).** De 1 a 2 mapas por aula, cada um com `title`, `article_ids`, `central_node` e `branches`. Cada ramo tem `color`, `icon`, `title`, `mnemonic_hook` e de 2 a 12 `leaves`. O app **descarta em silêncio** o mapa que viola o schema de `src/lib/mindmap.ts`, e as violações mais comuns são:
- `article_ids` com 1 a 5 itens, no formato `"29"` ou `"25-A"`. Capítulo com mais artigos vira mais de um mapa.
- `central_node.label` com até 12 palavras e `subtitle` com até 24; ramo com `title` de até 12 palavras e `mnemonic_hook` de até 35.
- `color` entre `navy`, `gold`, `emerald`, `crimson` e `sky`.

**Fluxogramas (`diagrams`).** De 1 a 3 por aula, no formato `[{ "title": "...", "nodes": ["Passo 1", "Passo 2"] }]`, com 2 a 6 nós. Use-os para hierarquias do SNT, competências e procedimentos de fiscalização na BR.

**Roteiro podcast (`roteiro_audio`).** Bate-papo descontraído entre `[PROF]` (professor especialista na PRF) e `[ALUNO]` (co-host que pergunta e aponta pegadinhas). Regras:
- Cada fala ocupa uma linha e começa com `[PROF]:` ou `[ALUNO]:`. A primeira e a última falas são do `[PROF]`.
- De **3.800 a 4.800 palavras** (cerca de 25 a 30 minutos) nas duas trilhas, `ctb` e `contran`. Os prefixos não contam. Calibre pelo número de artigos vigentes: capítulo curto perto de 3.800, capítulo extenso entre 4.500 e 4.800. Exceção única: o Dia 15 (arts. 161 a 255, 103 artigos) vai até **12.000 palavras** (cerca de 85 a 90 minutos), para manter as quatro partes por artigo.
- O áudio é uma **aula completa, pausada e explicativa**: percorre a norma **em sequência**, e **cada artigo vigente ganha a sua própria explicação** no diálogo, com estas quatro partes:
  1. **Regra principal**, em linguagem clara e didática;
  2. **Parágrafos, incisos, exceções, prazos e números exatos**;
  3. **Exemplo prático de fiscalização ou abordagem da PRF** na rodovia federal;
  4. **Pegadinha clássica do Cebraspe/CESPE**: a troca de órgão, de prazo, de exceção ou a palavra absoluta, com a versão correta.
- **Proibido** resumir regras, citar artigos de passagem ou agrupar artigos diferentes na mesma frase corrida. Artigo vetado ou revogado é apenas identificado como tal, em uma fala curta, sem ser ensinado como regra.
- **Fechamento obrigatório:** uma rodada de **10 afirmações comentadas de Certo ou Errado** no estilo Cebraspe (o `[ALUNO]` lê a afirmação, o `[PROF]` dá o gabarito e o motivo, citando o artigo), seguida do **resumo final** dos números e prazos-chave do capítulo.
- Texto pronto para a Web Speech API: só frases faladas, com números e artigos por extenso ("artigo vinte e nove").

**Concluído quando** toda aula do lote tem os seis blocos, de 1 a 2 mapas, de 1 a 3 fluxogramas e o roteiro, e todo item da Completude Normativa e do checklist abaixo foi aplicado.

### 3. Validar

```powershell
node scripts/import-lessons.mjs --check --days 1-5
```

`--days N-M` (ou `--modules N-M` na trilha `contran`) valida e importa só essas aulas do lote; sem ele, o lote inteiro. Corrija cada `[ERRO]` e rode de novo. O modo `--check` não conecta ao Supabase. Além do schema, ele mede a **densidade** do `content_markdown` (palavras fora dos mapas, palavras da explicação e tabelas Markdown) e, na trilha `contran`, recusa expressões vagas como "dentre outras" e "conforme critérios da norma". Aula rasa se resolve completando a norma, nunca com enchimento.

**Concluído quando** a saída termina em `Lote válido (trilha …): N aula(s)`, com N igual ao número de aulas do lote.

### 4. Importar

```powershell
node scripts/import-lessons.mjs --days 1-5
```

O script lê sozinho as credenciais do `.env` local. Rode-o sem abrir, imprimir ou copiar o `.env` nem a `SUPABASE_SERVICE_ROLE_KEY`, e faça commit apenas de `scripts/lessons-batch.json` e do código. O `.env` fica fora do git, pelo `.gitignore`.

**Concluído quando** há uma linha `[OK] Dia X` (ou `[OK] Módulo X`) por aula e a saída termina em `N/N aula(s) salva(s)`.

### 5. Publicar o podcast em MP3

```powershell
node scripts/generate-podcast-audio.mjs --days 6-10
node scripts/generate-podcast-audio.mjs --track contran --modules 1-2
```

Gera o MP3 de cada dia com vozes neurais do Edge (`[PROF]` = `pt-BR-AntonioNeural`, `[ALUNO]` = `pt-BR-FranciscaNeural`), publica `dia-N.mp3` (ou `contran-N.mp3`) e o `.cues.json` no bucket público `lesson-audios` e grava `audio_url`. Cada aula de 25 a 30 minutos leva vários minutos para gerar; rode em segundo plano. Toda reimportação que muda um `roteiro_audio` desvincula o MP3 daquele dia (o import avisa com `[AVISO]`), então repita este passo para esses dias.

**Concluído quando** há uma linha `[OK] Dia X` (ou `[OK] Módulo X`) por aula do lote. Informe ao usuário os `lesson_id`, as URLs dos MP3 e as dúvidas de vigência do passo 1.

## Schema de `public.lessons`

O importador grava `content_markdown`, `diagrams` (jsonb), `roteiro_audio`, `audio_url`, `is_complete`, `completed_batches`, `total_batches` e `generated_at`, resolvendo `user_id` e `chapter_id` pelo `day_number` em `ctb_chapters`. Na trilha `contran` ele grava em `public.track_lessons` (sem dono, uma linha por `track` + `module_number`). As colunas `roteiro_audio` e `audio_url` existem no banco, mas faltam nos tipos gerados de `src/integrations/supabase/types.ts`. Mudanças de schema são migrações em `supabase/migrations/`, seguidas da regeneração dos tipos (veja `AGENTS.md`).

## Completude Normativa e Didática Explicativa

Obrigatória em toda aula, e com rigor máximo nas Resoluções do CONTRAN, onde a banca cobra o número exato:

- **Cobertura 100% integral.** Toda aula percorre a norma do módulo de ponta a ponta: cada artigo, parágrafo, inciso e exceção, cada anexo técnico, e cada prazo, valor, porcentagem, dimensão e tolerância, além das alterações e revogações vigentes. É proibido omitir qualquer um deles. Um dispositivo revogado aparece identificado como tal, com a norma que o revogou.
- **Zero omissão de artigos (texto e áudio).** Todo módulo declara `required_articles` com todos os artigos e anexos da norma estudada ("5", "165-A", "Anexo II"; com várias resoluções, "945:5", "970:Anexo XXI"). Cada um é explicado por si: no texto como "Art. 5º" (ou "arts. 51 e 52") e no áudio como "artigo quinto" (ou "artigos cinquenta e um e cinquenta e dois"). Intervalo ("arts. 1º a 5º") não conta como citação. O `--check` acusa `[ERRO]` com a lista do que faltou no texto e no áudio. A lista é obrigatória nas duas trilhas; na `ctb`, ela traz todos os artigos do `article_range`.
- **Zero generalização.** Enumere todos os casos que a resolução prevê, um a um. Expressões como "dentre outras exceções", "entre outros", "etc." ou "conforme critérios da norma" são proibidas: no lugar delas vai a lista completa. O `--check` da trilha `contran` recusa essas expressões.
- **Explicação didática + aplicação prática.** Cada regra vem em linguagem clara de sala de aula, com três partes: o porquê da regra, como a PRF a fiscaliza na pista (equipamento, procedimento, documento, consequência) e um exemplo concreto. Números e faixas vão em tabela comparativa (limite × tolerância × consequência). Cada ponto que a banca costuma trocar ganha um alerta direto **Cebraspe/CESPE**.
- **Foco estrito.** A aula começa no conteúdo do módulo e fica nele: sem introduções genéricas, histórico dispensável ou assuntos de outro módulo. O CTB só entra para amarrar a resolução (tipo infracional, penalidade, medida administrativa).

## Checklist de qualidade Cebraspe/PRF

Aplique a cada aula:

- **Competência.** Separe o normativo/consultivo (CONTRAN, CETRAN, CONTRANDIFE) do executivo/fiscalizatório (SENATRAN, PRF, DNIT, DETRAN, órgãos municipais), e diga quem julga recursos: JARI na 1ª instância; na 2ª, colegiado especial da JARI para penalidade de órgão da União (PRF, DNIT), CETRAN para órgão estadual ou municipal e CONTRANDIFE para o DF (art. 289).
- **Competência das penalidades.** A PRF aplica advertência por escrito, multa e medidas administrativas (art. 20). Na suspensão do direito de dirigir, separe as duas vias:
  - **Suspensão por infração específica** (o tipo já prevê a suspensão, como os arts. 165 e 165-A): processo instaurado junto com o da multa e aplicado pelo órgão ou entidade que impôs a multa, inclusive a PRF (art. 261, § 10, Lei nº 14.071/2020). Para infração cometida antes de 12/04/2021, a competência continua com o DETRAN de registro (Res. CONTRAN nº 723/2018, art. 5º, II).
  - **Suspensão por acúmulo de pontos, por exame toxicológico positivo (art. 148-A) e cassação do documento de habilitação:** competência do órgão executivo de trânsito de registro do condutor (DETRAN) (Res. 723, arts. 5º, I e III, e 19).
- **Penalidade × medida administrativa.** Rotule cada consequência como penalidade (art. 256) ou medida administrativa (art. 269). Retenção, remoção e recolhimento são medidas, não penalidades.
- **Vigência.** Destaque as alterações recentes do CTB (Leis 14.071/2020, 14.229/2021, 14.440/2022, 14.599/2023) e das resoluções do tema, sinalizando o que mudou em relação a provas antigas.
- **Pegadinhas.** Cada pegadinha mostra a troca exata que a banca faz (prazo, competência, "vedado"/"permitido", exceção) e a versão correta.
