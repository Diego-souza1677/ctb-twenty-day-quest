# referencia-ctresb

Copied without changes from [ctresb/leis](https://github.com/ctresb/leis), commit `fffa1c0ef82f709c83c0bf8e10c1854fb73f73a9` (2026-12-09), downloaded on 2026-12-27. The license and its notice are in [LICENSE](LICENSE).

This folder is the only source of law text for the Direito tracks (`adm`, `const`, `leg_esp`, `penal`, `proc_penal`, `dh`, `igualdade_racial`). Every module records the path of the file it was built from.

- Keep the upstream paths so each module's source path stays the same as in `ctresb/leis`.
- Leave the files as downloaded, including conversion artifacts such as `constituirse- ão`, so that they compare byte for byte with upstream.
- To add a law, download its file from `ctresb/leis` into the matching path.
- Each file's front matter gives its official source (`fonte`), whether it is the compiled current text (`versao_texto`) and the date it was collected (`baixado_em`). The Lei 14.532/2023 file is the original text, not compiled.

| File                                                   | Law                                                                                                            |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `federal/leis-ordinarias/1989/lei-7716-1989-01-05.md`  | Lei 7.716/1989, crimes resulting from race or color prejudice (compiled, includes the Lei 14.532/2023 changes) |
| `federal/leis-ordinarias/2023/lei-14532-2023-01-11.md` | Lei 14.532/2023, racial insult as racism (original text)                                                       |
| `federal/leis-ordinarias/2010/lei-12288-2010-07-20.md` | Lei 12.288/2010, Estatuto da Igualdade Racial (compiled)                                                       |
| `federal/leis-ordinarias/1990/lei-8112-1990-12-11.md`  | Lei 8.112/1990, regime of federal civil servants (compiled)                                                    |
| `federal/leis-ordinarias/1999/lei-9784-1999-01-29.md`  | Lei 9.784/1999, federal administrative procedure (compiled)                                                    |
| `federal/leis-ordinarias/1992/lei-8429-1992-06-02.md`  | Lei 8.429/1992, administrative improbity (compiled)                                                            |
| `federal/leis-ordinarias/2011/lei-12527-2011-11-18.md` | Lei 12.527/2011, access to information (compiled)                                                              |
| `federal/leis-ordinarias/1998/lei-9654-1998-06-02.md`  | Lei 9.654/1998, Policial Rodoviário Federal career (compiled)                                                  |
| `federal/decretos/1994/dec-1171-1994-06-22.md`         | Decreto 1.171/1994, ethics code of federal civil servants (original text, not compiled)                        |
