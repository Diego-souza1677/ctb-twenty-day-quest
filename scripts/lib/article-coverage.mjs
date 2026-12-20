// Article-by-article coverage check for lessons: every entry of `required_articles` must be
// cited explicitly in content_markdown ("Art. 5º", "arts. 51 e 52", "Anexo III") and in the
// spoken roteiro_audio ("artigo quinto", "artigos cinquenta e um e cinquenta e dois",
// "anexo três"). Ranges ("arts. 1º a 5º") do not count: each article is cited by itself.
//
// Entry formats: "5", "165-A", "Anexo II", "Anexo" (single unnumbered annex). In modules that
// cover several resolutions, prefix the resolution number: "945:5", "970:Anexo XXI".
// A number shared by several resolutions must be cited at least once per resolution.

const UNITS = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove"];
const TEENS = ["dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const TENS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const HUNDREDS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
const ORDINALS = ["", "primeiro", "segundo", "terceiro", "quarto", "quinto", "sexto", "sétimo", "oitavo", "nono"];

const WORD_VALUE = new Map();
UNITS.forEach((w, i) => WORD_VALUE.set(w, i));
WORD_VALUE.set("uma", 1);
WORD_VALUE.set("duas", 2);
WORD_VALUE.set("catorze", 14);
TEENS.forEach((w, i) => WORD_VALUE.set(w, 10 + i));
TENS.forEach((w, i) => w && WORD_VALUE.set(w, i * 10));
HUNDREDS.forEach((w, i) => w && WORD_VALUE.set(w, i * 100));
WORD_VALUE.set("cem", 100);
ORDINALS.forEach((w, i) => w && WORD_VALUE.set(w, i));

const ROMAN = { I: 1, V: 5, X: 10, L: 50, C: 100 };
function romanToInt(roman) {
  let total = 0;
  for (let i = 0; i < roman.length; i += 1) {
    const value = ROMAN[roman[i]];
    const next = ROMAN[roman[i + 1]] ?? 0;
    total += value < next ? -value : value;
  }
  return total;
}

function normalize(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[“”"()\[\]]/g, " ")
    .replace(/\s+/g, " ");
}

function magnitude(v) {
  return v >= 100 ? 100 : v >= 20 ? 10 : 1;
}

function bare(token) {
  return (token ?? "").replace(/[,.;:!?]+$/, "");
}

/**
 * Parse one spoken number starting at tokens[i] ("cento e sessenta e cinco", "quinto");
 * returns [value, nextIndex] or null. Parts joined by "e" must shrink in magnitude, so
 * "cinquenta e um e cinquenta e dois" yields 51 and stops before the second number.
 */
function parseSpokenNumber(tokens, i) {
  const first = WORD_VALUE.get(bare(tokens[i]));
  if (first === undefined) return null;
  let value = first;
  let mag = magnitude(first);
  let j = i + 1;
  if (bare(tokens[i]) !== tokens[i] || bare(tokens[i]) === "cem" || ORDINALS.includes(bare(tokens[i]))) {
    return [value, j];
  }
  while (tokens[j] === "e") {
    const next = WORD_VALUE.get(bare(tokens[j + 1]));
    if (next === undefined || magnitude(next) >= mag || ORDINALS.includes(bare(tokens[j + 1]))) break;
    value += next;
    mag = magnitude(next);
    j += 2;
    if (bare(tokens[j - 1]) !== tokens[j - 1]) break;
  }
  return [value, j];
}

/** Collect article and annex citations from the spoken script. */
function spokenCitations(script) {
  const original = String(script ?? "").replace(/\[(PROF|ALUNO)\]:/g, " ");
  const rawTokens = original.replace(/\s+/g, " ").trim().split(" ");
  const tokens = rawTokens.map((t) => normalize(t).trim());
  const articles = [];
  const annexes = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const word = tokens[i].replace(/[,.;:!?]+$/, "");
    const isArticle = word === "artigo" || word === "artigos";
    const isAnnex = word === "anexo" || word === "anexos";
    if (!isArticle && !isAnnex) continue;
    let j = i + 1;
    while (j < tokens.length) {
      let parsed = parseSpokenNumber(tokens, j);
      let value;
      if (parsed) {
        [value, j] = parsed;
      } else if (isAnnex && /^[ivxlc]+[,.;:]?$/.test(tokens[j])) {
        value = romanToInt(rawTokens[j].replace(/[,.;:]+$/, "").toUpperCase());
        j += 1;
      } else {
        break;
      }
      let suffix = "";
      const maybeLetter = (rawTokens[j] ?? "").replace(/[,.;:!?]+$/, "");
      // A capital after punctuation starts the next sentence ("artigo vinte e oito. O condutor").
      const numberClosed = /[,.;:!?]$/.test(tokens[j - 1] ?? "");
      if (isArticle && !numberClosed && /^[A-Z]$/.test(maybeLetter)) {
        suffix = `-${maybeLetter}`;
        j += 1;
      }
      (isArticle ? articles : annexes).push(`${value}${suffix}`);
      const sep = (tokens[j] ?? "").replace(/[,.;:!?]+$/, "");
      const endedWithComma = /,$/.test(tokens[j - 1] ?? "");
      if (sep === "e" && (parseSpokenNumber(tokens, j + 1) || (isAnnex && /^[ivxlc]+[,.;:]?$/.test(tokens[j + 1] ?? "")))) {
        j += 1;
        continue;
      }
      if (endedWithComma && (parseSpokenNumber(tokens, j) || (isAnnex && /^[ivxlc]+[,.;:]?$/.test(tokens[j] ?? "")))) {
        continue;
      }
      break;
    }
  }
  return { articles, annexes };
}

/** Collect article and annex citations from Markdown text. */
function writtenCitations(text) {
  const src = String(text ?? "").replace(/:::mindmap[\s\S]*?:::/g, " ");
  const articles = [];
  const annexes = [];
  const articleList = /\b(?:arts?\.|artigos?)\s*((?:n[ºo°]\s*)?\d+\s*[º°o]?(?:-[A-Z])?(?:\s*(?:,|e)\s*\d+\s*[º°o]?(?:-[A-Z])?)*)/gi;
  for (const match of src.matchAll(articleList)) {
    for (const item of match[1].matchAll(/(\d+)\s*[º°o]?(-[A-Z])?/g)) {
      articles.push(`${Number(item[1])}${item[2] ?? ""}`);
    }
  }
  const annexList = /\b[Aa]nexos?\s+((?:[IVXLC]+|\d+)(?:\s*(?:,|e)\s*(?:[IVXLC]+|\d+))*)\b/g;
  for (const match of src.matchAll(annexList)) {
    for (const item of match[1].matchAll(/[IVXLC]+|\d+/g)) {
      annexes.push(String(/^\d+$/.test(item[0]) ? Number(item[0]) : romanToInt(item[0])));
    }
  }
  const bareAnnexes = (src.match(/\bAnexo\b(?!s?\s+(?:[IVXLC]+|\d+)\b)/g) ?? []).length;
  return { articles, annexes, bareAnnexes };
}

function parseRequirement(entry) {
  const raw = String(entry).trim();
  const [norm, ref] = raw.includes(":") ? raw.split(/:(.+)/) : [null, raw];
  const annex = ref.match(/^Anexo(?:\s+([IVXLC]+|\d+))?$/i);
  if (annex) {
    const id = annex[1] ? String(/^\d+$/.test(annex[1]) ? Number(annex[1]) : romanToInt(annex[1].toUpperCase())) : "";
    return { raw, norm, kind: "annex", id };
  }
  const art = ref.match(/^(\d+)(-[A-Z])?$/);
  if (!art) return { raw, norm, kind: "invalid" };
  return { raw, norm, kind: "article", id: `${Number(art[1])}${art[2] ?? ""}` };
}

function countOf(list, id) {
  return list.filter((x) => x === id).length;
}

/**
 * Returns the required entries missing from the text and from the audio.
 * `required` must be a non-empty array of strings in the formats described above.
 */
export function articleCoverageProblems(required, contentMarkdown, roteiroAudio) {
  if (!Array.isArray(required) || required.length === 0) {
    return { invalid: ["required_articles ausente ou vazio"], missingText: [], missingAudio: [] };
  }
  const reqs = required.map(parseRequirement);
  const invalid = reqs.filter((r) => r.kind === "invalid").map((r) => r.raw);
  const written = writtenCitations(contentMarkdown);
  const spoken = spokenCitations(roteiroAudio);
  const need = new Map();
  for (const r of reqs.filter((r) => r.kind !== "invalid")) {
    const key = `${r.kind}:${r.id}`;
    need.set(key, (need.get(key) ?? 0) + 1);
  }
  const missingText = [];
  const missingAudio = [];
  for (const r of reqs.filter((r) => r.kind !== "invalid")) {
    const key = `${r.kind}:${r.id}`;
    const times = need.get(key);
    const inText =
      r.kind === "article"
        ? countOf(written.articles, r.id)
        : r.id
          ? countOf(written.annexes, r.id)
          : written.bareAnnexes;
    const inAudio =
      r.kind === "article"
        ? countOf(spoken.articles, r.id)
        : r.id
          ? countOf(spoken.annexes, r.id)
          : spoken.annexes.length + (String(roteiroAudio).toLowerCase().match(/\banexo\b/g) ?? []).length;
    if (inText < times) missingText.push(r.raw);
    if (inAudio < times) missingAudio.push(r.raw);
  }
  return {
    invalid,
    missingText: [...new Set(missingText)],
    missingAudio: [...new Set(missingAudio)],
  };
}

// Exposed for the self-test below and for debugging lessons.
export const _internals = { spokenCitations, writtenCitations, parseRequirement };
