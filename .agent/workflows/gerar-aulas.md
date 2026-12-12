---
description: Gerar aulas offline do PRF AulaGen (CTB + Resoluções CONTRAN vigentes) em scripts/lessons-batch.json e importar para public.lessons no Supabase sem gastar cota da API web.
---

# Workflow: Gerar Aulas Offline — PRF AulaGen (CTB + CONTRAN)

Este workflow orienta a geração offline das aulas do **PRF AulaGen**, com foco exclusivo em **Legislação de Trânsito**: Código de Trânsito Brasileiro (Lei nº 9.503/1997) e **Resoluções do CONTRAN vigentes**, no estilo da banca **Cebraspe/CESPE**, salvando diretamente no Supabase via `scripts/import-lessons.mjs`.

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

7. **`roteiro_audio`**:
   - Texto corrido em português falado natural, em tom de professor especialista na PRF conversando diretamente com o aluno.
   - **Proibido:** Markdown, asteriscos (`*`), hashtags (`#`), tabelas (`|`), listas com marcadores, blocos de código ou cifrões (`$`).
   - **Extensão:** 2 a 3 minutos em voz alta (**aproximadamente 320 a 450 palavras**).
   - **Conteúdo:** Deve resumir (1) a regra principal vigente (CTB + CONTRAN), (2) a cena prática de abordagem na rodovia, e (3) as principais pegadinhas do Cebraspe no tema.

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
      "alerta_banca": "...",
      "base_legal_destacada": "...",
      "explicacao_esquematizada": "...",
      "cena_operacional": "...",
      "radar_pegadinhas": ["...", "...", "..."],
      "sintese_relampago": ["...", "...", "...", "..."],
      "roteiro_audio": "Texto corrido sem markdown...",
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
3. Execute no terminal, na raiz do projeto:

```powershell
node scripts/import-lessons.mjs
```

4. Confira a saída no terminal (`[OK] Dia X ... -> lesson_id=...`) e valide a aula diretamente na rota `/aula/<dia>` do PRF AulaGen.
