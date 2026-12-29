/**
 * Mapa mental — o documento e as operações sobre ele.
 *
 * Tudo aqui é função pura: recebe um documento e devolve OUTRO (o anterior
 * não muda). É isso que deixa o desfazer/refazer do editor trivial.
 *
 * doc = {
 *   v: 1,
 *   nos:    { [id]: no },     // todos os nós de todos os mapas do quadro
 *   raizes: [id],             // um quadro pode ter vários mapas (várias raízes)
 *   notas:  [{ id, x, y, w, h, texto, cor }],   // notas adesivas
 *   textos: [{ id, x, y, texto, tamanho }],     // textos soltos
 * }
 * no = {
 *   id, pai, filhos: [id], texto,
 *   negrito?, italico?, icone?, link?, recolhido?,
 *   cor?        // cor do ramo; quem não tem herda do nó acima
 *   tracejado?  // linha que chega no nó
 *   lado?       // "dir" | "esq" — só nos filhos diretos da raiz (mapa horizontal)
 *   x?, y?      // só na raiz: centro dela no quadro
 *   orientacao? // só na raiz: "h" (para os lados) | "v" (para baixo)
 *   linhas?     // só na raiz: "curva" | "reta"
 * }
 */

export const CORES_RAMO = [
  { id: "magenta", nome: "Magenta",  hex: "#C93BD6" },
  { id: "azul",    nome: "Azul",     hex: "#2B8AE2" },
  { id: "verde",   nome: "Turquesa", hex: "#1FB09B" },
  { id: "laranja", nome: "Laranja",  hex: "#F5821F" },
  { id: "vermelho", nome: "Vermelho", hex: "#E8395D" },
  { id: "roxo",    nome: "Roxo",     hex: "#7A5AF8" },
  { id: "amarelo", nome: "Amarelo",  hex: "#EDB100" },
  { id: "grama",   nome: "Verde",    hex: "#3BA55D" },
  { id: "cinza",   nome: "Cinza",    hex: "#8A94A6" },
];
export const CORES_NOTA = [
  { id: "amarelo", nome: "Amarelo", hex: "#FFE58A" },
  { id: "rosa",    nome: "Rosa",    hex: "#FFC2D9" },
  { id: "lilas",   nome: "Lilás",   hex: "#DCCBFF" },
  { id: "azul",    nome: "Azul",    hex: "#BFE0FF" },
  { id: "verde",   nome: "Verde",   hex: "#BFEFD0" },
  { id: "laranja", nome: "Laranja", hex: "#FFD3A8" },
];
const COR_NEUTRA = "#8A94A6";
export const hexRamo = (id) => CORES_RAMO.find((c) => c.id === id)?.hex ?? COR_NEUTRA;
export const hexNota = (id) => (CORES_NOTA.find((c) => c.id === id) ?? CORES_NOTA[0]).hex;

export const uid = () => crypto.randomUUID().slice(0, 8);

export function docVazio() {
  return { v: 1, nos: {}, raizes: [], notas: [], textos: [] };
}

export function docInicial(titulo = "Ideia central") {
  return novaRaiz(docVazio(), 0, 0, titulo).doc;
}

/** Garante o formato mínimo (mapas antigos, linhas incompletas do banco). */
export function normalizar(doc) {
  const d = doc && typeof doc === "object" ? doc : {};
  return { v: 1, nos: d.nos ?? {}, raizes: d.raizes ?? [], notas: d.notas ?? [], textos: d.textos ?? [] };
}

/* ─── Consultas ─────────────────────────────────────────────────── */

export function raizDe(doc, id) {
  let n = doc.nos[id];
  while (n?.pai) n = doc.nos[n.pai];
  return n ?? null;
}
export function nivel(doc, id) {
  let n = doc.nos[id], k = 0;
  while (n?.pai) { n = doc.nos[n.pai]; k++; }
  return k;
}
/** Lado do nó num mapa horizontal: herdado do ancestral que é filho da raiz. */
export function ladoDe(doc, id) {
  let n = doc.nos[id];
  while (n?.pai && doc.nos[n.pai]?.pai) n = doc.nos[n.pai];
  return n?.pai ? (n.lado ?? "dir") : null;
}
export function corDe(doc, id) {
  let n = doc.nos[id];
  while (n) {
    if (n.cor) return hexRamo(n.cor);
    n = n.pai ? doc.nos[n.pai] : null;
  }
  return COR_NEUTRA;
}
export function descendentes(doc, id) {
  const out = [];
  const pilha = [...(doc.nos[id]?.filhos ?? [])];
  while (pilha.length) {
    const f = pilha.pop();
    if (!doc.nos[f]) continue;
    out.push(f);
    pilha.push(...doc.nos[f].filhos);
  }
  return out;
}
export const contarNos = (doc) => Object.keys(doc.nos).length;

/* ─── Mudanças ──────────────────────────────────────────────────── */

const comNo = (doc, id, patch) => ({ ...doc, nos: { ...doc.nos, [id]: { ...doc.nos[id], ...patch } } });

export function editar(doc, id, patch) {
  return doc.nos[id] ? comNo(doc, id, patch) : doc;
}

export function novaRaiz(doc, x, y, texto = "Ideia central") {
  const id = uid();
  const no = { id, pai: null, filhos: [], texto, x, y, orientacao: "h", linhas: "curva" };
  return { doc: { ...doc, nos: { ...doc.nos, [id]: no }, raizes: [...doc.raizes, id] }, id };
}

/** Próxima cor de ramo ainda não usada pelos irmãos (dá a volta quando acabam). */
function proximaCor(doc, paiId) {
  const usadas = doc.nos[paiId].filhos.map((f) => doc.nos[f]?.cor);
  const livres = CORES_RAMO.slice(0, 8).filter((c) => !usadas.includes(c.id));
  return (livres[0] ?? CORES_RAMO[usadas.length % 8]).id;
}
/**
 * Lado do próximo ramo principal: os três primeiros à direita; depois o lado
 * com menos ramos (empate vai para a direita). O mapa cresce equilibrado sem
 * ficar pulando de lado a cada tópico.
 */
function ladoLeve(doc, raizId) {
  const f = doc.nos[raizId].filhos.map((x) => doc.nos[x]);
  const dir = f.filter((x) => (x.lado ?? "dir") === "dir").length, esq = f.length - dir;
  return dir < 3 || esq >= dir ? "dir" : "esq";
}

function inserir(doc, paiId, indice, extra = {}) {
  const pai = doc.nos[paiId];
  if (!pai) return { doc, id: null };
  const id = uid();
  const naRaiz = !pai.pai;
  const no = { id, pai: paiId, filhos: [], texto: "", ...extra };
  if (naRaiz) {
    no.cor ??= proximaCor(doc, paiId);
    if ((pai.orientacao ?? "h") === "h") no.lado ??= ladoLeve(doc, paiId);
  }
  const filhos = [...pai.filhos];
  filhos.splice(indice ?? filhos.length, 0, id);
  return { doc: { ...doc, nos: { ...doc.nos, [id]: no, [paiId]: { ...pai, filhos, recolhido: false } } }, id };
}

export function addFilho(doc, paiId, extra) {
  return inserir(doc, paiId, null, extra);
}

/** Irmão logo abaixo (ou acima). Na raiz não há irmão: vira um filho. */
export function addIrmao(doc, id, acima = false) {
  const n = doc.nos[id];
  if (!n) return { doc, id: null };
  if (!n.pai) return addFilho(doc, id);
  const i = doc.nos[n.pai].filhos.indexOf(id);
  return inserir(doc, n.pai, acima ? i : i + 1, n.lado ? { lado: n.lado } : {});
}

/** Novo nó entre `id` e o pai dele. */
export function addPai(doc, id) {
  const n = doc.nos[id];
  if (!n?.pai) return { doc, id: null };
  const avo = doc.nos[n.pai];
  const novo = uid();
  const herdado = { cor: n.cor, lado: n.lado };
  const filhos = avo.filhos.map((f) => (f === id ? novo : f));
  return {
    doc: {
      ...doc,
      nos: {
        ...doc.nos,
        [novo]: { id: novo, pai: avo.id, filhos: [id], texto: "", ...(avo.pai ? {} : herdado) },
        [avo.id]: { ...avo, filhos },
        [id]: { ...n, pai: novo, ...(avo.pai ? {} : { cor: undefined, lado: undefined }) },
      },
    },
    id: novo,
  };
}

/** Remove o nó e tudo abaixo dele. Devolve também quem selecionar em seguida. */
export function remover(doc, id) {
  const n = doc.nos[id];
  if (!n) return { doc, proximo: null };
  const fora = new Set([id, ...descendentes(doc, id)]);
  const nos = Object.fromEntries(Object.entries(doc.nos).filter(([k]) => !fora.has(k)));
  if (!n.pai) return { doc: { ...doc, nos, raizes: doc.raizes.filter((r) => r !== id) }, proximo: null };
  const pai = doc.nos[n.pai];
  const i = pai.filhos.indexOf(id);
  const filhos = pai.filhos.filter((f) => f !== id);
  nos[pai.id] = { ...pai, filhos };
  return { doc: { ...doc, nos }, proximo: filhos[i] ?? filhos[i - 1] ?? pai.id };
}

/**
 * Muda o nó de lugar: outro pai e/ou outra posição entre os irmãos.
 * Não deixa mover a raiz nem pendurar um nó dentro dele mesmo.
 */
export function mover(doc, id, paiId, indice, lado) {
  const n = doc.nos[id], novoPai = doc.nos[paiId];
  if (!n?.pai || !novoPai || paiId === id || descendentes(doc, id).includes(paiId)) return doc;
  const antigo = doc.nos[n.pai];
  const nos = { ...doc.nos };
  const iAntigo = antigo.filhos.indexOf(id);
  nos[antigo.id] = { ...antigo, filhos: antigo.filhos.filter((f) => f !== id) };
  const destino = nos[paiId];
  let i = indice ?? destino.filhos.length;
  if (antigo.id === paiId && iAntigo < i) i -= 1; // a lista encolheu antes do ponto de inserção
  const filhos = [...destino.filhos];
  filhos.splice(Math.max(0, Math.min(i, filhos.length)), 0, id);
  nos[paiId] = { ...destino, filhos, recolhido: false };
  const naRaiz = !novoPai.pai;
  nos[id] = {
    ...n, pai: paiId,
    // Filho direto da raiz carrega cor e lado; mais fundo, herda do ramo.
    cor: naRaiz ? (n.cor ?? corPara(doc, id, paiId)) : (antigo.pai ? n.cor : undefined),
    lado: naRaiz ? (lado ?? n.lado ?? "dir") : undefined,
  };
  return { ...doc, nos };
}
function corPara(doc, id, paiId) {
  // Ao virar ramo principal, mantém a cor que o nó já mostrava.
  const hex = corDe(doc, id);
  return CORES_RAMO.find((c) => c.hex === hex && c.id !== "cinza")?.id ?? proximaCor(doc, paiId);
}

export function alternarRecolher(doc, id) {
  const n = doc.nos[id];
  return n?.filhos.length ? comNo(doc, id, { recolhido: !n.recolhido }) : doc;
}

/** Copia o nó com tudo abaixo dele, como próximo irmão (ou novo mapa ao lado, se for raiz). */
export function duplicar(doc, id) {
  const n = doc.nos[id];
  if (!n) return { doc, id: null };
  const nos = { ...doc.nos };
  const clonar = (origem, pai) => {
    const novo = uid();
    const o = doc.nos[origem];
    nos[novo] = { ...o, id: novo, pai, filhos: [] };
    nos[novo].filhos = o.filhos.map((f) => clonar(f, novo));
    return novo;
  };
  const copia = clonar(id, n.pai);
  if (!n.pai) {
    nos[copia] = { ...nos[copia], x: (n.x ?? 0) + 60, y: (n.y ?? 0) + 160 };
    return { doc: { ...doc, nos, raizes: [...doc.raizes, copia] }, id: copia };
  }
  const pai = doc.nos[n.pai];
  const filhos = [...pai.filhos];
  filhos.splice(filhos.indexOf(id) + 1, 0, copia);
  nos[pai.id] = { ...pai, filhos };
  if (!pai.pai) nos[copia].cor = proximaCor({ ...doc, nos }, pai.id);
  return { doc: { ...doc, nos }, id: copia };
}

/** Mudar a orientação do mapa: horizontal precisa de um lado em cada ramo principal. */
export function mudarOrientacao(doc, raizId, orientacao) {
  const r = doc.nos[raizId];
  if (!r || r.pai) return doc;
  const nos = { ...doc.nos, [raizId]: { ...r, orientacao } };
  if (orientacao === "h") {
    const meio = Math.ceil(r.filhos.length / 2);
    r.filhos.forEach((f, i) => { if (!nos[f].lado) nos[f] = { ...nos[f], lado: i < meio ? "dir" : "esq" }; });
  }
  return { ...doc, nos };
}

/* ─── Lista de texto ⇄ ramos (copiar e colar) ───────────────────── */

/** O nó e tudo abaixo dele como lista recuada com tabulações. */
export function paraLista(doc, id, recuo = 0) {
  const n = doc.nos[id];
  if (!n) return "";
  const linha = "\t".repeat(recuo) + (n.texto || "").replace(/\s*\n\s*/g, " ");
  return [linha, ...n.filhos.map((f) => paraLista(doc, f, recuo + 1))].join("\n");
}

/** Cola uma lista recuada (tabs, espaços ou marcadores) como ramos de `paiId`. */
export function colarLista(doc, paiId, texto) {
  const linhas = String(texto ?? "").replace(/\r/g, "").split("\n").filter((l) => l.trim());
  if (!linhas.length || !doc.nos[paiId]) return { doc, criados: 0 };
  const itens = linhas.map((l) => {
    const espacos = l.match(/^[\t ]*/)[0].replace(/\t/g, "    ").length;
    return { espacos, texto: l.trim().replace(/^([-*•·–]|\d+[.)])\s+/, "").slice(0, 400) };
  });
  // Recuos distintos, em ordem, viram níveis 0, 1, 2…
  const degraus = [...new Set(itens.map((i) => i.espacos))].sort((a, b) => a - b);
  let d = doc;
  const pilha = [{ nivel: -1, id: paiId }];
  for (const it of itens) {
    const nv = degraus.indexOf(it.espacos);
    while (pilha.length > 1 && pilha[pilha.length - 1].nivel >= nv) pilha.pop();
    const r = addFilho(d, pilha[pilha.length - 1].id);
    d = editar(r.doc, r.id, { texto: it.texto });
    pilha.push({ nivel: nv, id: r.id });
  }
  return { doc: d, criados: itens.length };
}

/* ─── Notas e textos soltos ─────────────────────────────────────── */

export function addNota(doc, x, y) {
  const id = uid();
  const usadas = doc.notas.length;
  return { doc: { ...doc, notas: [...doc.notas, { id, x, y, w: 180, h: 140, texto: "", cor: CORES_NOTA[usadas % CORES_NOTA.length].id }] }, id };
}
export function addTexto(doc, x, y) {
  const id = uid();
  return { doc: { ...doc, textos: [...doc.textos, { id, x, y, texto: "", tamanho: "m" }] }, id };
}
export function editarItem(doc, tipo, id, patch) {
  const lista = tipo === "nota" ? "notas" : "textos";
  return { ...doc, [lista]: doc[lista].map((i) => (i.id === id ? { ...i, ...patch } : i)) };
}
export function removerItem(doc, tipo, id) {
  const lista = tipo === "nota" ? "notas" : "textos";
  return { ...doc, [lista]: doc[lista].filter((i) => i.id !== id) };
}
export function duplicarItem(doc, tipo, id) {
  const lista = tipo === "nota" ? "notas" : "textos";
  const o = doc[lista].find((i) => i.id === id);
  if (!o) return { doc, id: null };
  const novo = uid();
  return { doc: { ...doc, [lista]: [...doc[lista], { ...o, id: novo, x: o.x + 24, y: o.y + 24 }] }, id: novo };
}

/** Uma linha para a lista de mapas: de que trata e o tamanho. */
export function resumir(doc) {
  const n = contarNos(doc);
  const centro = doc.nos[doc.raizes[0]]?.texto?.split("\n")[0]?.slice(0, 60);
  const topicos = `${n} ${n === 1 ? "tópico" : "tópicos"}`;
  return centro ? `${centro} · ${topicos}` : topicos;
}
