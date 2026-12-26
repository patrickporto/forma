import { localEncoder, localEmbeddings } from "./history-encoder";
import { terms } from "./rag";
export const reviewAge = 180 * 86400000;
const tokens = (text: string) =>
  new Set(
    terms(text.normalize("NFD").replace(/\p{M}/gu, "")).filter(
      (w) =>
        w.length >= 3 &&
        !/^(meu|minha|sou|uso|trabalho|prefiro|gosto|prefer|like|respostas|answers|with|work|para|com|the|and|uma|que|projeto|project|nome|name|this|este|sobre|por|mais|sempre|estou)$/.test(
          w,
        ),
    ),
  );
type Fact = { id: string; slot: string; body: string; updated: number };
export function connections(rows: Fact[]) {
  const keys = rows.map((r) => tokens(r.body));
  return rows.map((r, i) =>
    rows.filter(
      (other, j) => i !== j && [...keys[i]].some((w) => keys[j].has(w)),
    ),
  );
}
export async function rankFacts(rows: Fact[], text: string) {
  const words = tokens(text);
  const links = connections(rows);
  const scores = rows.map(
    (r) =>
      [...tokens(r.body)].filter((w) => words.has(w)).length * 2 +
      Number(
        /^(name|occupation|language|responses|writing|project:|correction:)/.test(
          r.slot,
        ),
      ),
  );
  if (localEncoder && rows.length > 4 && words.size) {
    try {
      const [query, ...vectors] = await Promise.race([
        localEmbeddings([text.slice(0, 500), ...rows.map((r) => r.body)]),
        rankingTimeout(),
      ]);
      const q = new Float32Array(
        query.buffer,
        query.byteOffset,
        query.length / 4,
      );
      vectors.forEach((v, i) => {
        const values = new Float32Array(v.buffer, v.byteOffset, v.length / 4);
        const dot = values.reduce((sum, x, j) => sum + x * q[j], 0);
        if (dot >= 0.42) scores[i] += dot * 3;
      });
    } catch {
      /* Lexical matches remain available offline. */
    }
  }
  const linked = new Set(
    links.flatMap((list, i) => (scores[i] > 1 ? list.map((r) => r.id) : [])),
  );
  return rows
    .map((r, i) => ({ r, score: scores[i] + Number(linked.has(r.id)) }))
    .filter((x) => x.score > 0 || rows.length <= 4)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map((x) => x.r);
}
function rankingTimeout(): Promise<never> {
  return new Promise((_, reject) => setTimeout(reject, 650));
}
export function writingCorrection(text: string) {
  const s = text
    .trim()
    .replace(/[.!]+$/, "")
    .toLowerCase();
  if (
    /^(?:resuma|seja mais breve|mais curto|encurte|reduza o texto|make it shorter|be more concise|shorter)$/.test(
      s,
    )
  )
    return ["length", "Prefer concise answers"];
  if (
    /^(?:mais detalhes|seja mais detalhado|detalhe mais|more detail|expand on that)$/.test(
      s,
    )
  )
    return ["length", "Prefer detailed answers"];
  if (/^(?:sem emojis|retire os emojis|no emojis|remove the emojis)$/.test(s))
    return ["emoji", "Avoid emojis"];
  if (/^(?:use tópicos|em tópicos|use bullet points|use bullets)$/.test(s))
    return ["format", "Prefer bullet points"];
}
