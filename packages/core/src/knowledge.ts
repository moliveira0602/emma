import { type Db } from "./db.ts";
import { norm } from "./classify.ts";
import { callTextApi, textProvider } from "./llm.ts";

export function chunk(text: string, size = 900): string[] {
  const out: string[] = [];
  let cur = "";
  for (const part of text.replace(/\r/g, "").split(/\n{2,}|(?<=[.!?])\s+/)) {
    if (cur && cur.length + part.length > size) { out.push(cur.trim()); cur = ""; }
    cur += part + " ";
    while (cur.length > size * 2) { out.push(cur.slice(0, size)); cur = cur.slice(size); }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export async function embed(texts: string[]): Promise<number[][] | null> {
  const provider = textProvider();
  if (!provider?.embeddingModel || !texts.length) return null;
  const res = await callTextApi(provider, "/embeddings", { model: provider.embeddingModel, input: texts }, 15_000);
  if (!res.ok) return null;
  return ((await res.json()) as { data: { embedding: number[] }[] }).data.map((d) => d.embedding);
}

export async function addDocument(db: Db, orgId: string, d: { type: string; origin: string; title: string; content: string }) {
  const src = await db.query("insert into knowledge_sources(organization_id,type,origin) values($1,$2,$3) returning id", [orgId, d.type, d.origin]);
  const doc = await db.query("insert into knowledge_documents(organization_id,source_id,title,content) values($1,$2,$3,$4) returning id",
    [orgId, src.rows[0].id, d.title, d.content]);
  await indexDocument(db, orgId, doc.rows[0].id, d.title, d.content);
  return doc.rows[0].id as string;
}
export async function indexDocument(db: Db, orgId: string, docId: string, title: string, content: string) {
  const parts = chunk(content).map((c) => `${title}\n${c}`);
  const vectors = await embed(parts).catch(() => null);
  await db.query("delete from knowledge_chunks where document_id=$1", [docId]);
  for (const [i, c] of parts.entries())
    await db.query("insert into knowledge_chunks(organization_id,document_id,content,embedding) values($1,$2,$3,$4)",
      [orgId, docId, c, vectors?.[i] ?? null]);
}

const cosine = (a: number[], b: number[]) => {
  let d = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; }
  return d / (Math.sqrt(x * y) || 1);
};

/** Pesquisa híbrida (texto + semântica). Só devolve conhecimento aprovado. */
export async function searchKnowledge(db: Db, query: string, limit = 4) {
  // termos ligados por OU: uma pergunta falada raramente contém só palavras do documento
  const terms = norm(query).match(/[a-z0-9]{3,}/g) ?? [];
  const approved = "from knowledge_chunks c join knowledge_documents d on d.id=c.document_id where d.status='approved'";
  const text = terms.length ? (await db.query(
    `select c.id, c.content, d.title, ts_rank(c.tsv, q) score ${approved.replace("where", "cross join to_tsquery('portuguese', $1) q where")}
     and c.tsv @@ q order by score desc limit 8`, [terms.join(" | ")])).rows : [];
  const [vector] = (await embed([query]).catch(() => null)) ?? [];
  const semantic = vector
    ? (await db.query(`select c.id, c.content, d.title, c.embedding ${approved} and c.embedding is not null limit 2000`)).rows
        .map((r) => ({ ...r, score: cosine(vector, r.embedding) })).filter((r) => r.score > 0.35).sort((a, b) => b.score - a.score).slice(0, 8)
    : [];
  const merged = new Map<string, { title: string; content: string; rank: number }>();
  for (const list of [text, semantic])
    list.forEach((r, i) => {
      const prev = merged.get(r.id)?.rank ?? 0;
      merged.set(r.id, { title: r.title, content: r.content, rank: prev + 1 / (10 + i) });
    });
  return [...merged.values()].sort((a, b) => b.rank - a.rank).slice(0, limit).map(({ title, content }) => ({ title, content }));
}
