## Development and database

The project is developed directly in VS Code against the Supabase project `zqqezumdpvubfkddmpse` (`supabase/config.toml`); no external editor syncs this repo.

- **Schema changes.** Write each change as a SQL migration in `supabase/migrations/` (`npx supabase migration new <name>`) and apply it with `npx supabase db push` (or the Supabase SQL editor, then commit the same SQL as a migration). Every new table enables RLS in the same migration.
- **Generated types.** After a schema change, regenerate `src/integrations/supabase/types.ts` with `npx supabase gen types typescript --project-id zqqezumdpvubfkddmpse > src/integrations/supabase/types.ts`. Generated files (that one and `src/routeTree.gen.ts`) are regenerated, never edited by hand.
- **Secrets.** Keys live in the local `.env` (git-ignored) and in the hosting environment, read only server-side. Never commit, print or paste them.
- **History.** `main` is the published branch: keep it building, and add new commits instead of force-pushing or rewriting pushed commits.
- **Quest connector.** `src/lib/quest.server.ts` still calls the connector gateway with `LOVABLE_API_KEY`; keep that key server-side.

## Study platform architecture
- Student-facing text speaks as the SEREI-PRF study platform: name commentary "Comentário SEREI-PRF, não oficial", new items "Questão inédita no padrão Cebraspe", and keep the reminder to check current law. Leave AI, models, prompts, APIs, quotas, scripts and storage out of the UI; lesson, audio and map production runs offline through `.claude/skills/matt-prf-lessons`, and an unready item shows "Conteúdo em preparação".
- Keep the public study shell and chapter catalog SSR-accessible; student actions require verified Cloud auth so visitors can explore without exposing private data.
- Store all student content and progress in user-scoped Cloud tables; public catalog rows have no owner and cannot be modified by students.
- Keep app-internal CTB import and generation in TanStack server functions, not Edge Functions, to match the deployed runtime.
- Use the user's Gemini credential only in server-side fetch calls; keep generation resumable through one persisted article batch per call.
- Keep supplementary CTB chapters with their preceding main chapter to preserve exhaustive coverage in the 20-day plan.
- Render generated lessons with safe Markdown and structured diagram data, without raw HTML; "Baixar aula em PDF" builds an A4 text PDF in the browser (src/lib/lesson-pdf.ts, pdfmake loaded on click) from the authenticated getLessonPdf read.
- Share study UI in src/components/study and client-safe parsing and scoring in src/lib/study.ts to keep rules testable.
- Keep Quest calls in authenticated TanStack server functions through the linked connector; credentials stay server-side.
- Cache official questions and cursors per student, deduplicate by student/provider ID, and allow only verified server handlers to write provider answers so client edits cannot poison them.
- Sanitize official HTML on every read with an allowlist, allow only HTTPS attachment URLs, and keep commentary visibly separate from official keys, labelled "Gabarito oficial Cebraspe. Comentário SEREI-PRF, não oficial."
- Use the live catalog's exact board, type and subject values and validate returned true/false items to avoid quota spent on irrelevant questions.
- Limit official practice to the configured recent exam years on both provider retrieval and cached reads; persist a separate cursor per year and filter so older practice cannot reappear.
- Preserve official keys during legislative review; require four commentary paragraphs and source-grounded quotes for current/outdated findings, and show uncertainty rather than certify legal currency.
- Consult consolidated chapter text before an uncached official review; keep student lessons intact and present reviews as study material, not guaranteed current law.
- Keep the light study design in semantic CSS tokens and screen-only layout rules; keep all study service behavior.
- Question bank levels come from Quest's real `dificuldade` (1–5) mapped in src/lib/learning.ts; never invent API parameters.
- Bank blocks, block answers, review schedules and review answers are written only by verified server handlers (students have SELECT-only RLS) so scores cannot be edited from the browser.
- Reviews are unique per student/chapter/stage; due times are absolute and "today" is computed in the student's time zone.
- Diagnosis aggregates every saved attempt (lessons, official, bank, reviews) and never deletes earlier results.

- Keep hybrid assembly in hybrid.server.ts with client-safe validators in hybrid.ts; persisted per-block leases and one small batch per call make generation resumable without duplicate blocks.
- Treat generated: identifiers as internal only, never Quest IDs; every official fetch/read filters origin so AI practice cannot become a provider item.
- Read protected bank keys and corrections only in authenticated owner-scoped server helpers; unfinished blocks redact all legal evidence and every alternate reveal path checks active membership.
- Compare the stored chapter to the official Câmara CTB before hybrid generation; deterministic citation checks plus an independent semantic review reject unsupported items rather than certify law.

- A mind-map failure never blocks lesson text: invalid or incomplete maps are dropped and prepared later.
- Keep mind-map schemas/parsing in mindmap.ts and SVG rendering in study components; validate every batch article ID and consume invalid directives so model JSON never reaches readers or review summaries.
- Print mind maps as fully expanded SVG without foreignObject or rasterization so A4 text and connectors stay crisp.
- Keep optional illustrations in authenticated mindmap server functions and private owner/lesson/hash storage; a persistent unique request object prevents a second billed generation, including after uncertain failures.
