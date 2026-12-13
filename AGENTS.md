<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Study platform architecture
- Student-facing text speaks as the SEREI-PRF study platform: name commentary "Comentário SEREI-PRF, não oficial", new items "Questão inédita no padrão Cebraspe", and keep the reminder to check current law. Leave AI, models, prompts, APIs, quotas, scripts and storage out of the UI; lesson, audio and map production runs offline through `.claude/skills/matt-prf-lessons`, and an unready item shows "Conteúdo em preparação".
- Keep the public study shell and chapter catalog SSR-accessible; student actions require verified Cloud auth so visitors can explore without exposing private data.
- Store all student content and progress in user-scoped Cloud tables; public catalog rows have no owner and cannot be modified by students.
- Keep app-internal CTB import and generation in TanStack server functions, not Edge Functions, to match the deployed runtime.
- Use the user's Gemini credential only in server-side fetch calls; keep generation resumable through one persisted article batch per call.
- Keep supplementary CTB chapters with their preceding main chapter to preserve exhaustive coverage in the 20-day plan.
- Render generated lessons with safe Markdown and structured diagram data, without raw HTML, and export via an A4 print stylesheet.
- Share study UI in src/components/study and client-safe parsing and scoring in src/lib/study.ts to keep rules testable.
- Keep Quest calls in authenticated TanStack server functions through the linked connector; credentials stay server-side.
- Cache official questions and cursors per student, deduplicate by student/provider ID, and allow only verified server handlers to write provider answers so client edits cannot poison them.
- Sanitize official HTML on every read with an allowlist, allow only HTTPS attachment URLs, and keep commentary visibly separate from official keys, labelled "Gabarito oficial Cebraspe. Comentário SEREI-PRF, não oficial."
- Use the live catalog's exact board, type and subject values and validate returned true/false items to avoid quota spent on irrelevant questions.
- Limit official practice to the configured recent exam years on both provider retrieval and cached reads; persist a separate cursor per year and filter so older practice cannot reappear.
- Preserve official keys during legislative review; require four commentary paragraphs and source-grounded quotes for current/outdated findings, and show uncertainty rather than certify legal currency.
- Consult consolidated chapter text before an uncached official review; keep student lessons intact and present reviews as study material, not guaranteed current law.
- Keep the light study design in semantic CSS tokens and screen-only layout rules; preserve the independent A4 print layout and all study service behavior.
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
