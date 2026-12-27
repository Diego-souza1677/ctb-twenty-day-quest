@AGENTS.md

## Aulas do SEREI-PRF

Todo lote de aulas (os 20 dias do CTB estão prontos; os próximos são os 10 módulos das Resoluções CONTRAN, trilha `contran`) segue a skill [`matt-prf-lessons`](.claude/skills/matt-prf-lessons/SKILL.md): planejar, validar com `node scripts/import-lessons.mjs --check`, importar e gerar o MP3 com `node scripts/generate-podcast-audio.mjs --days N-M` (CONTRAN: `--track contran --modules N-M`; Direito: `--track <trilha> --modules N-M`). O contrato de cada campo está em [`.agent/workflows/gerar-aulas.md`](.agent/workflows/gerar-aulas.md).
