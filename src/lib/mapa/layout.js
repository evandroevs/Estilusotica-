/**
 * Mapa mental — disposição automática.
 *
 * Dado o documento e o tamanho de cada nó (medido no DOM), calcula a posição
 * de todos os nós e o desenho das linhas. Dois formatos de mapa:
 *   "h" — a raiz no centro e os ramos abrindo para a direita e a esquerda
 *   "v" — organograma: a raiz no topo e os ramos descendo
 * e dois estilos de linha: "curva" e "reta" (cotovelo com cantos arredondados).
 */
import { corDe } from "./modelo.js";

export const VAO_X = 56;       // distância horizontal entre pai e filho
export const VAO_X_RAIZ = 68;
export const VAO_Y = 7;        // respiro vertical entre irmãos
export const VAO_V = 46;       // organograma: distância entre níveis
export const VAO_H = 20;       // organograma: respiro entre irmãos
const RAIO = 7;                // canto arredondado das linhas retas
const RECUO_RAIZ = 40;         // linha reta sai do topo/base da raiz a esta distância da borda

const visiveis = (doc, n) => (n.recolhido ? [] : n.filhos.filter((f) => doc.nos[f]));

/* ─── Horizontal ────────────────────────────────────────────────── */

function alturaSub(doc, id, med, memo) {
  if (memo.has(id)) return memo.get(id);
  const n = doc.nos[id], f = visiveis(doc, n);
  const filhos = f.reduce((s, x) => s + alturaSub(doc, x, med, memo), 0) + VAO_Y * Math.max(0, f.length - 1);
  const h = Math.max(med(id).h, filhos);
  memo.set(id, h);
  return h;
}

function colocarH(doc, id, borda, cy, lado, nv, med, memo, pos) {
  const { w, h } = med(id);
  const x = lado === "dir" ? borda : borda - w;
  pos[id] = { x, y: cy - h / 2, w, h, lado, nivel: nv, orientacao: "h" };
  empilhar(doc, visiveis(doc, doc.nos[id]), lado === "dir" ? x + w + VAO_X : x - VAO_X, cy, lado, nv + 1, med, memo, pos);
}

function empilhar(doc, filhos, borda, cy, lado, nv, med, memo, pos) {
  const total = filhos.reduce((s, f) => s + alturaSub(doc, f, med, memo), 0) + VAO_Y * Math.max(0, filhos.length - 1);
  let y = cy - total / 2;
  for (const f of filhos) {
    const a = alturaSub(doc, f, med, memo);
    colocarH(doc, f, borda, y + a / 2, lado, nv, med, memo, pos);
    y += a + VAO_Y;
  }
}

/* ─── Organograma ───────────────────────────────────────────────── */

function larguraSub(doc, id, med, memo) {
  if (memo.has(id)) return memo.get(id);
  const n = doc.nos[id], f = visiveis(doc, n);
  const filhos = f.reduce((s, x) => s + larguraSub(doc, x, med, memo), 0) + VAO_H * Math.max(0, f.length - 1);
  const w = Math.max(med(id).w, filhos);
  memo.set(id, w);
  return w;
}

function colocarV(doc, id, cx, topo, nv, med, memo, pos) {
  const { w, h } = med(id);
  pos[id] = { x: cx - w / 2, y: topo, w, h, lado: null, nivel: nv, orientacao: "v" };
  const filhos = visiveis(doc, doc.nos[id]);
  const total = filhos.reduce((s, f) => s + larguraSub(doc, f, med, memo), 0) + VAO_H * Math.max(0, filhos.length - 1);
  let x = cx - total / 2;
  for (const f of filhos) {
    const l = larguraSub(doc, f, med, memo);
    colocarV(doc, f, x + l / 2, topo + h + VAO_V, nv + 1, med, memo, pos);
    x += l + VAO_H;
  }
}

/* ─── Linhas ────────────────────────────────────────────────────── */

const n1 = (v) => Math.round(v * 10) / 10;

function linhaH(p, c, raiz, estilo) {
  const dir = c.lado === "dir";
  const s = dir ? 1 : -1;
  const bx = dir ? c.x : c.x + c.w, by = c.y + c.h / 2;
  const pcy = p.y + p.h / 2;

  if (estilo === "curva") {
    const ax = dir ? p.x + p.w : p.x;
    // Na raiz as curvas saem espalhadas pela lateral: de cima para os ramos de cima.
    const ay = raiz ? pcy + Math.max(-(p.h / 2 - 4), Math.min(p.h / 2 - 4, (by - pcy) * 0.3)) : pcy;
    const dx = Math.abs(bx - ax) * (raiz ? 0.6 : 0.5);
    return `M${n1(ax)},${n1(ay)} C${n1(ax + s * dx)},${n1(ay)} ${n1(bx - s * dx)},${n1(by)} ${n1(bx)},${n1(by)}`;
  }

  if (raiz) {
    // Dentro da altura da raiz: sai reto da lateral. Fora: sai do topo ou da base.
    if (by >= p.y + 3 && by <= p.y + p.h - 3) return `M${n1(dir ? p.x + p.w : p.x)},${n1(by)} H${n1(bx)}`;
    const recuo = Math.min(RECUO_RAIZ, p.w / 2 - 6);
    const tx = dir ? p.x + p.w - recuo : p.x + recuo;
    const acima = by < p.y;
    const ay = acima ? p.y : p.y + p.h;
    const r = Math.min(RAIO, Math.abs(by - ay), Math.abs(bx - tx));
    const v = acima ? 1 : -1;
    return `M${n1(tx)},${n1(ay)} V${n1(by + v * r)} Q${n1(tx)},${n1(by)} ${n1(tx + s * r)},${n1(by)} H${n1(bx)}`;
  }

  const ax = dir ? p.x + p.w : p.x;
  if (Math.abs(by - pcy) < 0.5) return `M${n1(ax)},${n1(pcy)} H${n1(bx)}`;
  const tx = ax + s * (VAO_X / 2);
  const v = by > pcy ? 1 : -1;
  const r = Math.min(RAIO, Math.abs(by - pcy) / 2, VAO_X / 2 - 2);
  return `M${n1(ax)},${n1(pcy)} H${n1(tx - s * r)} Q${n1(tx)},${n1(pcy)} ${n1(tx)},${n1(pcy + v * r)} V${n1(by - v * r)} Q${n1(tx)},${n1(by)} ${n1(tx + s * r)},${n1(by)} H${n1(bx)}`;
}

function linhaV(p, c, estilo) {
  const ax = p.x + p.w / 2, ay = p.y + p.h;
  const bx = c.x + c.w / 2, by = c.y;
  if (estilo === "curva") {
    const dy = (by - ay) * 0.55;
    return `M${n1(ax)},${n1(ay)} C${n1(ax)},${n1(ay + dy)} ${n1(bx)},${n1(by - dy)} ${n1(bx)},${n1(by)}`;
  }
  if (Math.abs(bx - ax) < 0.5) return `M${n1(ax)},${n1(ay)} V${n1(by)}`;
  const my = ay + (by - ay) / 2;
  const s = bx > ax ? 1 : -1;
  const r = Math.min(RAIO, Math.abs(bx - ax) / 2, (by - ay) / 2 - 1);
  return `M${n1(ax)},${n1(ay)} V${n1(my - r)} Q${n1(ax)},${n1(my)} ${n1(ax + s * r)},${n1(my)} H${n1(bx - s * r)} Q${n1(bx)},${n1(my)} ${n1(bx)},${n1(my + r)} V${n1(by)}`;
}

/* ─── Tudo junto ────────────────────────────────────────────────── */

/**
 * @param doc  documento do mapa
 * @param med  (id) => { w, h }  tamanho de cada nó
 * @returns {{ pos: Record<string, {x,y,w,h,lado,nivel,orientacao}>, linhas: Array, limites }}
 */
export function dispor(doc, med) {
  const pos = {};
  const linhas = [];

  for (const rid of doc.raizes) {
    const raiz = doc.nos[rid];
    if (!raiz) continue;
    const { w, h } = med(rid);
    const cx = raiz.x ?? 0, cy = raiz.y ?? 0;
    const memo = new Map();
    const estilo = raiz.linhas ?? "curva";

    if ((raiz.orientacao ?? "h") === "v") {
      colocarV(doc, rid, cx, cy - h / 2, 0, med, memo, pos);
    } else {
      pos[rid] = { x: cx - w / 2, y: cy - h / 2, w, h, lado: null, nivel: 0, orientacao: "h" };
      const filhos = visiveis(doc, raiz);
      empilhar(doc, filhos.filter((f) => (doc.nos[f].lado ?? "dir") === "dir"), cx + w / 2 + VAO_X_RAIZ, cy, "dir", 1, med, memo, pos);
      empilhar(doc, filhos.filter((f) => doc.nos[f].lado === "esq"), cx - w / 2 - VAO_X_RAIZ, cy, "esq", 1, med, memo, pos);
    }

    // Linhas, de cada pai para os filhos visíveis
    const fila = [rid];
    while (fila.length) {
      const pid = fila.shift();
      const p = pos[pid];
      for (const fid of visiveis(doc, doc.nos[pid])) {
        const c = pos[fid];
        if (!p || !c) continue;
        linhas.push({
          id: fid, raiz: rid,
          d: c.orientacao === "v" ? linhaV(p, c, estilo) : linhaH(p, c, pid === rid, estilo),
          cor: corDe(doc, fid),
          tracejado: !!doc.nos[fid].tracejado,
        });
        fila.push(fid);
      }
    }
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const cabe = (x, y, w, h) => { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x + w); maxY = Math.max(maxY, y + h); };
  for (const p of Object.values(pos)) cabe(p.x, p.y, p.w, p.h);
  for (const n of doc.notas) cabe(n.x, n.y, n.w, n.h);
  for (const t of doc.textos) cabe(t.x, t.y, 160, 28);
  const limites = Number.isFinite(minX) ? { x: minX, y: minY, w: maxX - minX, h: maxY - minY } : { x: -200, y: -100, w: 400, h: 200 };

  return { pos, linhas, limites };
}

/** Onde fica o ponto de recolher/expandir de um nó (ponta de fora). */
export function pontoRecolher(p) {
  if (p.orientacao === "v") return { x: p.x + p.w / 2, y: p.y + p.h + 12, dx: 0, dy: 1 };
  const s = p.lado === "esq" ? -1 : 1;
  return { x: (s > 0 ? p.x + p.w : p.x) + s * 14, y: p.y + p.h / 2, dx: s, dy: 0 };
}

/* ─── Navegação pelo teclado ────────────────────────────────────── */

/** Para onde a seta leva, a partir do nó `id`. */
export function vizinho(doc, pos, id, tecla) {
  const n = doc.nos[id], p = pos[id];
  if (!n || !p) return null;
  const filhos = visiveis(doc, n).filter((f) => pos[f]);
  const irmaos = n.pai ? doc.nos[n.pai].filhos.filter((f) => pos[f]) : [];
  const i = irmaos.indexOf(id);
  const maisPerto = (lista, eixo) => lista.slice().sort((a, b) => Math.abs(centro(pos[a])[eixo] - centro(p)[eixo]) - Math.abs(centro(pos[b])[eixo] - centro(p)[eixo]))[0] ?? null;

  if (p.orientacao === "v") {
    if (tecla === "ArrowDown") return maisPerto(filhos, "x");
    if (tecla === "ArrowUp") return n.pai;
    if (tecla === "ArrowLeft") return irmaos[i - 1] ?? primoH(doc, pos, id, -1);
    if (tecla === "ArrowRight") return irmaos[i + 1] ?? primoH(doc, pos, id, 1);
    return null;
  }
  const paraFora = p.lado === "esq" ? "ArrowLeft" : "ArrowRight";
  const paraDentro = p.lado === "esq" ? "ArrowRight" : "ArrowLeft";
  if (!n.pai) {
    if (tecla === "ArrowRight") return maisPerto(filhos.filter((f) => pos[f].lado === "dir"), "y");
    if (tecla === "ArrowLeft") return maisPerto(filhos.filter((f) => pos[f].lado === "esq"), "y");
    return null;
  }
  if (tecla === paraFora) return maisPerto(filhos, "y");
  if (tecla === paraDentro) return n.pai;
  if (tecla === "ArrowUp" || tecla === "ArrowDown") {
    const passo = tecla === "ArrowUp" ? -1 : 1;
    const mesmoLado = irmaos.filter((f) => pos[f].lado === p.lado);
    const j = mesmoLado.indexOf(id);
    return mesmoLado[j + passo] ?? primoV(doc, pos, id, passo);
  }
  return null;
}
const centro = (p) => ({ x: p.x + p.w / 2, y: p.y + p.h / 2 });

/** Sem irmão naquela direção: o nó do mesmo nível mais próximo, em outro ramo. */
function primoV(doc, pos, id, passo) {
  const p = pos[id], c = centro(p);
  const cand = Object.keys(pos).filter((k) => k !== id && pos[k].nivel === p.nivel && pos[k].lado === p.lado && pos[k].orientacao === "h" && (centro(pos[k]).y - c.y) * passo > 0 && mesmaRaiz(doc, k, id));
  return cand.sort((a, b) => Math.abs(centro(pos[a]).y - c.y) - Math.abs(centro(pos[b]).y - c.y))[0] ?? null;
}
function primoH(doc, pos, id, passo) {
  const p = pos[id], c = centro(p);
  const cand = Object.keys(pos).filter((k) => k !== id && pos[k].nivel === p.nivel && pos[k].orientacao === "v" && (centro(pos[k]).x - c.x) * passo > 0 && mesmaRaiz(doc, k, id));
  return cand.sort((a, b) => Math.abs(centro(pos[a]).x - c.x) - Math.abs(centro(pos[b]).x - c.x))[0] ?? null;
}
function mesmaRaiz(doc, a, b) {
  const topo = (id) => { let n = doc.nos[id]; while (n?.pai) n = doc.nos[n.pai]; return n?.id; };
  return topo(a) === topo(b);
}

/* ─── Soltar um nó arrastado ────────────────────────────────────── */

/**
 * Decide onde um nó arrastado cairia se fosse solto no ponto (x, y) do quadro.
 * Usa as posições de ANTES do arrasto, para o alvo não tremer enquanto o
 * mapa se rearruma na prévia.
 * @returns {{ pai, indice, lado } | null}
 */
export function alvoDeSoltar(doc, pos, arrastado, proibidos, x, y) {
  let melhor = null, menor = Infinity;
  for (const [id, p] of Object.entries(pos)) {
    if (proibidos.has(id)) continue;
    const dx = Math.max(p.x - x, 0, x - (p.x + p.w));
    const dy = Math.max(p.y - y, 0, y - (p.y + p.h));
    // A distância pesa diferente em cada direção: quem está na mesma "linha" do
    // cursor ganha, e o espaço do lado de fora do nó (onde ficam os filhos) conta pouco.
    let d;
    if (p.orientacao === "v") d = Math.hypot(dx * 3, dy * (y > p.y + p.h ? 0.5 : 1.3));
    else {
      const fora = p.lado === "esq" ? x < p.x : p.lado === "dir" ? x > p.x + p.w : true;
      d = Math.hypot(dx * (fora ? 0.5 : 1.3), dy * 3);
    }
    if (d < menor) { menor = d; melhor = id; }
  }
  if (!melhor || menor > 240) return null;

  const n = doc.nos[melhor], p = pos[melhor], c = centro(p);
  const filhosDe = (id) => doc.nos[id].filhos.filter((f) => f !== arrastado);

  if (p.orientacao === "v") {
    // Abaixo do nó → vira filho dele; na altura dele → irmão, antes ou depois
    if (!n.pai || y > p.y + p.h + 10) {
      const f = filhosDe(melhor).filter((k) => pos[k]);
      const i = f.findIndex((k) => x < centro(pos[k]).x);
      return { pai: melhor, indice: indiceReal(doc, melhor, f, i), lado: undefined };
    }
    const irm = doc.nos[n.pai].filhos;
    return { pai: n.pai, indice: irm.indexOf(melhor) + (x > c.x ? 1 : 0), lado: undefined };
  }

  if (!n.pai) {
    // Em volta da raiz: o lado do cursor decide o lado do ramo
    const lado = x >= c.x ? "dir" : "esq";
    const f = filhosDe(melhor).filter((k) => pos[k] && (doc.nos[k].lado ?? "dir") === lado);
    const i = f.findIndex((k) => y < centro(pos[k]).y);
    return { pai: melhor, indice: indiceReal(doc, melhor, f, i), lado };
  }
  const fora = p.lado === "dir" ? x > p.x + p.w * 0.6 : x < p.x + p.w * 0.4;
  if (fora) {
    // Passou da metade de fora do nó → pendura nele
    const f = filhosDe(melhor).filter((k) => pos[k]);
    const i = f.findIndex((k) => y < centro(pos[k]).y);
    return { pai: melhor, indice: indiceReal(doc, melhor, f, i), lado: undefined };
  }
  const irm = doc.nos[n.pai].filhos;
  return { pai: n.pai, indice: irm.indexOf(melhor) + (y > c.y ? 1 : 0), lado: doc.nos[n.pai].pai ? undefined : n.lado ?? "dir" };
}
/** Converte a posição entre os filhos visíveis para o índice na lista completa. */
function indiceReal(doc, pai, visiveisFiltrados, i) {
  const todos = doc.nos[pai].filhos;
  if (i < 0) return todos.length;
  return todos.indexOf(visiveisFiltrados[i]);
}
