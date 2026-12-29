/**
 * Quadro do mapa mental: tudo que acontece na área de desenho.
 *
 * - câmera (mover e zoom), grade de pontos
 * - nós dispostos sozinhos (lib/mapa/layout), linhas curvas ou retas
 * - seleção, edição do texto no lugar, teclado (Tab, Enter, setas…)
 * - arrastar: a raiz move o mapa; um tópico muda de lugar no mapa, com
 *   prévia ao vivo de onde ele vai cair
 * - notas adesivas e textos soltos
 *
 * O documento vem de fora (`doc`) e toda mudança sai por `aplicar(novoDoc)`.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link2, Plus } from "lucide-react";
import * as M from "../../lib/mapa/modelo.js";
import { alvoDeSoltar, dispor, pontoRecolher, vizinho } from "../../lib/mapa/layout.js";
import { iconeDe } from "./icones";
import { AjudaAtalhos, BarraFerramentas, BarraFlutuante, Controles, GlifoMapa } from "./barras";
import "./mapa.css";

const ZOOM_MIN = 0.2, ZOOM_MAX = 3;
const VAZIO = "Tópico";
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

/* ─── Medir o texto dos nós (no DOM, com as mesmas classes da tela) ── */

const medidas = new Map();
let medidor = null;
function medirTexto(texto, classes, maxW, vazio) {
  const chave = `${classes}|${maxW}|${vazio}|${texto}`;
  let m = medidas.get(chave);
  if (m) return m;
  if (!medidor) {
    const host = document.createElement("div");
    host.className = "mm-medidor";
    const no = document.createElement("div");
    const t = document.createElement("span");
    t.className = "mm-t";
    no.appendChild(t); host.appendChild(no); document.body.appendChild(host);
    medidor = { no, t };
  }
  medidor.no.className = `mm-no ${classes}`;
  medidor.t.style.maxWidth = `${maxW}px`;
  medidor.t.textContent = texto ? (texto.endsWith("\n") ? `${texto}\u200b` : texto) : vazio;
  const r = medidor.t.getBoundingClientRect();
  m = { w: Math.ceil(r.width) + 1, h: Math.round(r.height) };
  if (medidas.size > 5000) medidas.clear();
  medidas.set(chave, m);
  return m;
}

function classesNo(no, nv) {
  return `${nv === 0 ? "mm-raiz" : nv === 1 ? "mm-n1" : ""}${no.negrito ? " mm-b" : ""}${no.italico ? " mm-i" : ""}`;
}
function tamanhoNo(no, nv, texto, editando) {
  const raiz = nv === 0;
  const t = medirTexto(texto, classesNo(no, nv), raiz ? 280 : 300, editando ? "\u200b" : VAZIO);
  const tw = Math.max(t.w, editando ? 14 : 0);
  const extra = (no.icone ? (raiz ? 20 : 16) + 6 : 0) + (no.link ? 14 + 6 : 0);
  return { w: tw + (raiz ? 36 : 16) + extra, h: t.h + (raiz ? 20 : 6), tw };
}

/* ─── Texto editável no lugar ───────────────────────────────────── */

function Editavel({ como: Como = "span", className, inicial, tudo, largura, edicao, tipo, id, vazio }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    el.textContent = inicial;
    el.focus({ preventScroll: true });
    const r = document.createRange();
    r.selectNodeContents(el);
    if (!tudo) r.collapse(false);
    const s = window.getSelection();
    s.removeAllRanges(); s.addRange(r);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Como ref={ref} className={className} contentEditable="plaintext-only" suppressContentEditableWarning spellCheck={false}
      data-editor data-vazio={vazio} style={largura ? { width: largura } : undefined}
      onInput={(e) => edicao.onInput(e.currentTarget.textContent ?? "")} onKeyDown={edicao.onKeyDown} onBlur={() => edicao.onBlur(tipo, id)} />
  );
}

/* ─── O que está desenhado no quadro (só muda quando o mapa muda) ── */

const Mundo = memo(function Mundo({ doc, pos, tam, linhas, sel, edit, fantasmas, alvoPai, edicao }) {
  const selNo = sel?.tipo === "no" ? sel.id : null;
  return (
    <>
      <svg className="mm-linhas" aria-hidden>
        {linhas.map((l) => (
          <path key={l.id} d={l.d} stroke={l.cor} strokeDasharray={l.tracejado ? "5 7" : undefined} opacity={fantasmas?.has(l.id) ? 0.3 : 1} />
        ))}
        {Object.keys(pos).map((id) => {
          const n = doc.nos[id];
          if (!n?.recolhido || !n.filhos.length || !n.pai) return null;
          const p = pos[id], pt = pontoRecolher(p);
          const x0 = p.orientacao === "v" ? pt.x : pt.dx > 0 ? p.x + p.w : p.x;
          const y0 = p.orientacao === "v" ? p.y + p.h : pt.y;
          return <path key={`r${id}`} d={`M${x0},${y0} L${pt.x},${pt.y}`} stroke={M.corDe(doc, id)} />;
        })}
      </svg>

      {doc.notas.map((n) => {
        const editando = edit?.tipo === "nota" && edit.id === n.id;
        return (
          <div key={n.id} data-nota={n.id} className={`mm-nota${sel?.tipo === "nota" && sel.id === n.id ? " mm-sel" : ""}`}
            style={{ left: n.x, top: n.y, width: n.w, minHeight: n.h, background: M.hexNota(n.cor), cursor: editando ? "text" : undefined }}>
            {editando
              ? <Editavel como="div" className="mm-area" inicial={edit.inicial} tudo={edit.tudo} vazio="Escreva aqui" edicao={edicao} tipo="nota" id={n.id} />
              : <div className="mm-area" data-vazio="Escreva aqui">{n.texto}</div>}
            <span className="mm-redim" data-redim={n.id} />
          </div>
        );
      })}

      {doc.textos.map((t) => {
        const editando = edit?.tipo === "texto" && edit.id === t.id;
        return (
          <div key={t.id} data-texto={t.id} data-tam={t.tamanho ?? "m"} className={`mm-solto${sel?.tipo === "texto" && sel.id === t.id ? " mm-sel" : ""}`}
            style={{ left: t.x, top: t.y, cursor: editando ? "text" : undefined }}>
            {editando
              ? <Editavel como="div" className="mm-area" inicial={edit.inicial} tudo={edit.tudo} vazio="Texto" edicao={edicao} tipo="texto" id={t.id} />
              : <div className="mm-area" data-vazio="Texto">{t.texto}</div>}
          </div>
        );
      })}

      {Object.keys(pos).map((id) => {
        const n = doc.nos[id], p = pos[id], t = tam[id];
        if (!n || !t) return null;
        const raiz = p.nivel === 0;
        const editando = edit?.tipo === "no" && edit.id === id;
        const Icone = n.icone ? iconeDe(n.icone) : null;
        const cor = M.corDe(doc, id);
        const classes = `mm-no ${classesNo(n, p.nivel)}${selNo === id ? " mm-sel" : ""}${editando ? " mm-editando" : ""}${!n.texto && !editando ? " mm-vazio" : ""}${fantasmas?.has(id) ? " mm-fantasma" : ""}${alvoPai === id ? " mm-alvo" : ""}`;
        const pt = n.filhos.length && n.pai ? pontoRecolher(p) : null;
        return (
          <div key={id}>
            <div data-no={id} className={classes} style={{ left: p.x, top: p.y, width: p.w }}>
              {Icone && <Icone className="mm-icone" size={raiz ? 20 : 16} style={{ color: raiz ? "rgb(var(--c-accent))" : cor }} />}
              {editando
                ? <Editavel className="mm-t" inicial={edit.inicial} tudo={edit.tudo} largura={t.tw} edicao={edicao} tipo="no" id={id} />
                : <span className="mm-t" data-vazio={VAZIO} style={{ width: t.tw }}>{n.texto}</span>}
              {n.link && <span className="mm-link" data-link={id} title={n.link} role="link"><Link2 size={14} /></span>}
            </div>
            {pt && (
              <span className="mm-recolher" data-recolher={id} data-aberto={n.recolhido ? "0" : "1"} data-mostrar={selNo === id ? "1" : undefined}
                title={n.recolhido ? "Expandir" : "Recolher"} style={{ left: pt.x, top: pt.y, background: cor }}>
                {n.recolhido ? M.descendentes(doc, id).length : ""}
              </span>
            )}
          </div>
        );
      })}
    </>
  );
});

/* ─── Aplica ao documento o arrasto em andamento ────────────────── */

function comArrasto(doc, a) {
  if (!a) return doc;
  if (a.tipo === "no") {
    if (!a.alvo) return doc;
    const n = doc.nos[a.id];
    const novo = M.mover(doc, a.id, a.alvo.pai, a.alvo.indice, a.alvo.lado);
    const igual = novo.nos[a.id].pai === n.pai && novo.nos[a.id].lado === n.lado && novo.nos[n.pai].filhos.join() === doc.nos[n.pai].filhos.join();
    return igual ? doc : novo;
  }
  if (a.tipo === "raiz") {
    const r = doc.nos[a.id];
    return r ? M.editar(doc, a.id, { x: (r.x ?? 0) + a.dx, y: (r.y ?? 0) + a.dy }) : doc;
  }
  const tipo = a.tipo === "redim" ? "nota" : a.tipo;
  const it = (tipo === "nota" ? doc.notas : doc.textos).find((i) => i.id === a.id);
  if (!it) return doc;
  return a.tipo === "redim"
    ? M.editarItem(doc, "nota", a.id, { w: Math.max(120, Math.round(it.w + a.dx)), h: Math.max(72, Math.round(it.h + a.dy)) })
    : M.editarItem(doc, tipo, a.id, { x: Math.round(it.x + a.dx), y: Math.round(it.y + a.dy) });
}

function enquadrar(lim, largura, altura, maxZ = 1) {
  const z = limitar(Math.min((largura - 300) / Math.max(lim.w, 1), (altura - 260) / Math.max(lim.h, 1), maxZ), ZOOM_MIN, ZOOM_MAX);
  return { z, x: largura / 2 - (lim.x + lim.w / 2) * z, y: altura / 2 - (lim.y + lim.h / 2) * z };
}

/* ─── Quadro ────────────────────────────────────────────────────── */

export default function Quadro({ doc, aplicar, descartarUltimo, desfazer, refazer, podeDesfazer, podeRefazer, mapaId, leitura = false }) {
  const palco = useRef(null);
  const docRef = useRef(doc);

  const [sel, setSel] = useState(null);         // { tipo: "no" | "nota" | "texto", id }
  const [edit, setEdit] = useState(null);       // { tipo, id, inicial, tudo }
  const [rascunho, setRascunho] = useState("");
  const [cam, setCam] = useState(null);         // { x, y, z } — tela = mundo × z + (x, y)
  const [ferramenta, setFerramenta] = useState("selecionar");
  const [arrasto, setArrasto] = useState(null);
  const [pop, setPop] = useState(null);
  const [espaco, setEspaco] = useState(false);
  const [pegando, setPegando] = useState(false);
  const [ajuda, setAjuda] = useState(false);
  const [grade, setGrade] = useState(() => localStorage.getItem("mapa-grade") !== "0");

  const editRef = useRef(null), rascRef = useRef(""), novos = useRef(new Set());
  const gesto = useRef(null), dedos = useRef(new Map()), ponteiro = useRef(null), base = useRef(null), ultimoClique = useRef(null);
  const camRef = useRef(cam), arrastoRef = useRef(arrasto), posRef = useRef({}), edicaoRef = useRef(null);
  const defArrasto = useCallback((a) => { arrastoRef.current = a; setArrasto(a); }, []);

  const ap = useCallback((novo, op) => { docRef.current = novo; aplicar(novo, op); }, [aplicar]);

  /* ── Disposição ── */
  const docVis = useMemo(() => comArrasto(doc, arrasto), [doc, arrasto]);
  const { pos, tam, linhas, limites } = useMemo(() => {
    const tam = {}, niveis = new Map();
    const nivel = (id) => {
      if (niveis.has(id)) return niveis.get(id);
      const n = docVis.nos[id];
      const v = n?.pai ? nivel(n.pai) + 1 : 0;
      niveis.set(id, v);
      return v;
    };
    const med = (id) => {
      if (tam[id]) return tam[id];
      const editando = edit?.tipo === "no" && edit.id === id;
      return (tam[id] = tamanhoNo(docVis.nos[id], nivel(id), editando ? rascunho : docVis.nos[id].texto, editando));
    };
    return { ...dispor(docVis, med), tam };
  }, [docVis, edit, rascunho]);

  const selValida = sel && (sel.tipo === "no" ? doc.nos[sel.id] : (sel.tipo === "nota" ? doc.notas : doc.textos).some((i) => i.id === sel.id)) ? sel : null;
  const idArrastado = arrasto?.tipo === "no" ? arrasto.id : null;
  const fantasmas = useMemo(() => (idArrastado ? new Set([idArrastado, ...M.descendentes(docVis, idArrastado)]) : null), [idArrastado, docVis]);

  /* ── Câmera ── */
  const tamanhoPalco = () => { const r = palco.current.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; };

  useLayoutEffect(() => {
    if (cam) return;
    const { w, h } = tamanhoPalco();
    if (!w) return;
    let salva = null;
    try { salva = JSON.parse(localStorage.getItem(`mapa-cam:${mapaId}`)); } catch { /* sem câmera salva */ }
    setCam(salva && Number.isFinite(salva.x + salva.y + salva.z) ? salva : enquadrar(limites, w, h));
  }, [cam, limites, mapaId]);

  useEffect(() => {
    if (!cam) return;
    const t = setTimeout(() => { try { localStorage.setItem(`mapa-cam:${mapaId}`, JSON.stringify(cam)); } catch { /* cheio */ } }, 400);
    return () => clearTimeout(t);
  }, [cam, mapaId]);

  const zoomEm = useCallback((fator, px, py) => {
    setCam((c) => {
      if (!c) return c;
      const z = limitar(c.z * fator, ZOOM_MIN, ZOOM_MAX), k = z / c.z;
      return { z, x: px - (px - c.x) * k, y: py - (py - c.y) * k };
    });
  }, []);
  const zoomCentro = (fator) => { const { w, h } = tamanhoPalco(); zoomEm(fator, w / 2, h / 2); };
  const verTudo = () => { const { w, h } = tamanhoPalco(); setCam(enquadrar(limites, w, h)); };
  const paraMundo = (cx, cy) => { const { l, t } = tamanhoPalco(), c = camRef.current; return { x: (cx - l - c.x) / c.z, y: (cy - t - c.y) / c.z }; };
  const pontoDoCursor = () => {
    const { l, t, w, h } = tamanhoPalco(), p = ponteiro.current;
    return p && p.x > l && p.x < l + w && p.y > t && p.y < t + h ? paraMundo(p.x, p.y) : paraMundo(l + w / 2, t + h / 2);
  };

  // Rolagem move o quadro; com ⌘/Ctrl (ou pinça no trackpad) dá zoom no ponto do cursor.
  useEffect(() => {
    const el = palco.current;
    const roda = (e) => {
      if (e.target.closest?.(".mm-rolavel, .sheet")) return;
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect();
        zoomEm(Math.exp(-e.deltaY * (e.ctrlKey && !e.metaKey ? 0.012 : 0.0028)), e.clientX - r.left, e.clientY - r.top);
      } else {
        setCam((c) => c && { ...c, x: c.x - e.deltaX, y: c.y - e.deltaY });
      }
    };
    el.addEventListener("wheel", roda, { passive: false });
    return () => el.removeEventListener("wheel", roda);
  }, [zoomEm]);

  // Mantém o nó selecionado à vista (ao criar, navegar pelo teclado ou digitar).
  useEffect(() => {
    if (!sel || sel.tipo !== "no" || !camRef.current || gesto.current) return;
    const p = posRef.current[sel.id];
    if (!p) return;
    const { w, h } = tamanhoPalco(), c = camRef.current;
    const x1 = p.x * c.z + c.x, y1 = p.y * c.z + c.y, x2 = x1 + p.w * c.z, y2 = y1 + p.h * c.z;
    const dx = x1 < 90 ? 90 - x1 : x2 > w - 70 ? w - 70 - x2 : 0;
    const dy = y1 < 110 ? 110 - y1 : y2 > h - 90 ? h - 90 - y2 : 0;
    if (dx || dy) setCam((cc) => ({ ...cc, x: cc.x + dx, y: cc.y + dy }));
  }, [sel?.id, sel?.tipo, edit?.id, pos]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { palco.current?.focus({ preventScroll: true }); }, []);

  /* ── Edição de texto ── */
  function iniciarEdicao(tipo, id, inicial, tudo = false) {
    rascRef.current = inicial;
    setRascunho(inicial);
    editRef.current = { tipo, id };
    setEdit({ tipo, id, inicial, tudo });
    setPop(null);
  }

  /** Grava o texto em edição. Pode ser chamada mais de uma vez (blur + tecla). */
  function confirmarEdicao() {
    const ed = editRef.current;
    if (!ed) return;
    editRef.current = null;
    setEdit(null);
    const texto = rascRef.current.replace(/[\s\u200b]+$/, "");
    const d = docRef.current;
    const novo = novos.current.delete(ed.id);

    if (ed.tipo === "no") {
      const n = d.nos[ed.id];
      if (!n) return;
      if (!texto && novo && !n.filhos.length) {
        // Criou e não escreveu nada: some, como se não tivesse criado
        docRef.current = descartarUltimo();
        setSel(n.pai ? { tipo: "no", id: n.pai } : null);
      } else if (texto !== n.texto) {
        ap(M.editar(d, ed.id, { texto }), { fundir: novo });
      }
      return;
    }
    const it = (ed.tipo === "nota" ? d.notas : d.textos).find((i) => i.id === ed.id);
    if (!it) return;
    if (!texto && novo && ed.tipo === "texto") { docRef.current = descartarUltimo(); setSel(null); }
    else if (texto !== it.texto) ap(M.editarItem(d, ed.tipo, ed.id, { texto }), { fundir: novo });
  }

  function criarNo(fn) {
    if (leitura) return;
    confirmarEdicao();
    const r = fn(docRef.current);
    if (!r?.id) return;
    novos.current.add(r.id);
    ap(r.doc);
    setSel({ tipo: "no", id: r.id });
    iniciarEdicao("no", r.id, "");
  }

  function criarEm(tipo, x, y) {
    if (leitura) return;
    confirmarEdicao();
    const d = docRef.current;
    const r = tipo === "mapa" ? M.novaRaiz(d, Math.round(x), Math.round(y), "") : tipo === "nota" ? M.addNota(d, Math.round(x - 90), Math.round(y - 70)) : M.addTexto(d, Math.round(x), Math.round(y - 14));
    novos.current.add(r.id);
    ap(r.doc);
    const t = tipo === "mapa" ? "no" : tipo;
    setSel({ tipo: t, id: r.id });
    iniciarEdicao(t, r.id, "");
    setFerramenta("selecionar");
  }

  function apagarSelecao() {
    const s = selValida;
    if (!s || leitura) return;
    confirmarEdicao();
    if (s.tipo === "no") {
      const r = M.remover(docRef.current, s.id);
      ap(r.doc);
      setSel(r.proximo ? { tipo: "no", id: r.proximo } : null);
    } else {
      ap(M.removerItem(docRef.current, s.tipo, s.id));
      setSel(null);
    }
    setPop(null);
  }

  function duplicarSelecao() {
    const s = selValida;
    if (!s || leitura) return;
    confirmarEdicao();
    const r = s.tipo === "no" ? M.duplicar(docRef.current, s.id) : M.duplicarItem(docRef.current, s.tipo, s.id);
    if (!r.id) return;
    ap(r.doc);
    setSel({ tipo: s.tipo, id: r.id });
  }

  /** Muda um campo do nó selecionado (negrito, cor, ícone…). */
  function mudarNo(patch) {
    const s = selValida;
    if (!s || s.tipo !== "no" || leitura) return;
    novos.current.delete(s.id);
    ap(M.editar(docRef.current, s.id, typeof patch === "function" ? patch(docRef.current.nos[s.id]) : patch));
  }

  const edicaoAtual = {
    onInput: (t) => { rascRef.current = t; setRascunho(t); },
    onBlur: (tipo, id) => { if (editRef.current?.tipo === tipo && editRef.current?.id === id) confirmarEdicao(); },
    onKeyDown: (e) => {
      e.stopPropagation();
      const ed = editRef.current;
      if (!ed) return;
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === "Escape") { e.preventDefault(); confirmarEdicao(); palco.current?.focus({ preventScroll: true }); return; }
      if (ed.tipo !== "no") return; // notas e textos: Enter quebra linha normalmente
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        const vazio = !rascRef.current.trim();
        const id = ed.id;
        if (vazio) { confirmarEdicao(); palco.current?.focus({ preventScroll: true }); return; }
        criarNo((d) => (mod ? M.addIrmao(d, id, true) : e.altKey ? M.addPai(d, id) : M.addIrmao(d, id)));
      } else if (e.key === "Tab") {
        e.preventDefault();
        const id = ed.id;
        if (e.shiftKey) {
          confirmarEdicao();
          const pai = docRef.current.nos[id]?.pai;
          if (pai) setSel({ tipo: "no", id: pai });
          palco.current?.focus({ preventScroll: true });
        } else if (rascRef.current.trim()) {
          criarNo((d) => M.addFilho(d, id));
        }
      } else if (mod && e.key.toLowerCase() === "b") { e.preventDefault(); mudarNo((n) => ({ negrito: !n.negrito })); }
      else if (mod && e.key.toLowerCase() === "i") { e.preventDefault(); mudarNo((n) => ({ italico: !n.italico })); }
    },
  };
  // O Mundo recebe sempre os mesmos handlers; eles chamam a versão mais nova daqui.
  // Os refs "sempre atuais" são atualizados depois de cada desenho, antes de qualquer evento.
  useLayoutEffect(() => {
    docRef.current = doc;
    camRef.current = cam;
    posRef.current = pos;
    edicaoRef.current = edicaoAtual;
  });
  const edicao = useMemo(() => ({
    onInput: (t) => edicaoRef.current.onInput(t),
    onBlur: (tipo, id) => edicaoRef.current.onBlur(tipo, id),
    onKeyDown: (e) => edicaoRef.current.onKeyDown(e),
  }), []);

  /* ── Ponteiro ── */
  function aoApertar(e) {
    if (e.target.closest("[data-editor]")) return; // clique dentro do texto em edição
    if (e.button === 2) return;
    confirmarEdicao();
    palco.current.focus({ preventScroll: true });
    setPop(null);
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { palco.current.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }

    if (dedos.current.size === 2) {
      // Dois dedos: pinça para zoom
      const [a, b] = [...dedos.current.values()];
      gesto.current = { tipo: "pinca", d0: Math.hypot(a.x - b.x, a.y - b.y), cam0: { ...camRef.current }, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
      defArrasto(null);
      return;
    }

    const alvo = e.target.closest("[data-recolher],[data-link],[data-redim],[data-no],[data-nota],[data-texto]");
    const d = alvo?.dataset ?? {};
    let tipo = "vazio", id = null;
    if (e.button === 1 || espaco || ferramenta === "mao") tipo = "pan";
    else if (d.recolher) { tipo = "recolher"; id = d.recolher; }
    else if (d.link) { tipo = "link"; id = d.link; }
    else if (d.redim) { tipo = "redim"; id = d.redim; setSel({ tipo: "nota", id }); }
    else if (d.no) { tipo = "no"; id = d.no; setSel({ tipo: "no", id }); }
    else if (d.nota) { tipo = "nota"; id = d.nota; setSel({ tipo: "nota", id }); }
    else if (d.texto) { tipo = "texto"; id = d.texto; setSel({ tipo: "texto", id }); }
    gesto.current = { tipo, id, ponteiro: e.pointerId, x0: e.clientX, y0: e.clientY, cam0: { ...camRef.current }, movido: false };
    if (tipo === "pan") setPegando(true);
  }

  function aoMover(e) {
    ponteiro.current = { x: e.clientX, y: e.clientY };
    if (dedos.current.has(e.pointerId)) dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesto.current;
    if (!g) return;

    if (g.tipo === "pinca") {
      if (dedos.current.size < 2) return;
      const [a, b] = [...dedos.current.values()];
      const { l, t } = tamanhoPalco();
      const z = limitar(g.cam0.z * (Math.hypot(a.x - b.x, a.y - b.y) / (g.d0 || 1)), ZOOM_MIN, ZOOM_MAX), k = z / g.cam0.z;
      const px = g.cx - l, py = g.cy - t, mx = (a.x + b.x) / 2 - g.cx, my = (a.y + b.y) / 2 - g.cy;
      setCam({ z, x: px - (px - g.cam0.x) * k + mx, y: py - (py - g.cam0.y) * k + my });
      return;
    }
    if (g.ponteiro !== e.pointerId) return;

    const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (!g.movido) {
      if (Math.hypot(dx, dy) < 4) return;
      g.movido = true;
      setPegando(true);
      if (g.tipo === "no") base.current = { pos: posRef.current, proibidos: new Set([g.id, ...M.descendentes(docRef.current, g.id)]) };
    }
    const z = camRef.current.z;
    if (g.tipo === "pan" || g.tipo === "vazio" || leitura) {
      setCam({ ...g.cam0, x: g.cam0.x + dx, y: g.cam0.y + dy });
    } else if (g.tipo === "no") {
      if (!docRef.current.nos[g.id]?.pai) defArrasto({ tipo: "raiz", id: g.id, dx: dx / z, dy: dy / z });
      else {
        const m = paraMundo(e.clientX, e.clientY);
        defArrasto({ tipo: "no", id: g.id, sx: e.clientX, sy: e.clientY, alvo: alvoDeSoltar(docRef.current, base.current.pos, g.id, base.current.proibidos, m.x, m.y) });
      }
    } else if (g.tipo === "nota" || g.tipo === "texto" || g.tipo === "redim") {
      defArrasto({ tipo: g.tipo, id: g.id, dx: dx / z, dy: dy / z });
    }
  }

  function aoSoltar(e) {
    dedos.current.delete(e.pointerId);
    try { palco.current.releasePointerCapture(e.pointerId); } catch { /* já solto */ }
    const g = gesto.current;
    if (!g) return;
    if (g.tipo === "pinca") { if (dedos.current.size < 2) gesto.current = null; return; }
    if (g.ponteiro !== e.pointerId) return;
    gesto.current = null;
    setPegando(false);

    if (g.movido) {
      const a = arrastoRef.current;
      if (a) {
        const novo = comArrasto(docRef.current, a);
        if (novo !== docRef.current) ap(novo);
        defArrasto(null);
      }
      return;
    }
    // Clique sem arrastar
    const agora = e.timeStamp, ant = ultimoClique.current;
    const duplo = ant && ant.id === g.id && ant.tipo === g.tipo && agora - ant.t < 380;
    ultimoClique.current = duplo ? null : { id: g.id, tipo: g.tipo, t: agora };
    if (duplo && !leitura && (g.tipo === "no" || g.tipo === "nota" || g.tipo === "texto")) { editarItemClicado(g.tipo, g.id); return; }
    if (g.tipo === "recolher" && !leitura) ap(M.alternarRecolher(docRef.current, g.id));
    else if (g.tipo === "link") { const u = docRef.current.nos[g.id]?.link; if (u) window.open(u, "_blank", "noopener,noreferrer"); }
    else if (g.tipo === "vazio") {
      if (ferramenta === "mapa" || ferramenta === "nota" || ferramenta === "texto") { const m = paraMundo(e.clientX, e.clientY); criarEm(ferramenta, m.x, m.y); }
      else setSel(null);
    }
  }

  function editarItemClicado(tipo, id) {
    const d = docRef.current;
    const texto = tipo === "no" ? d.nos[id]?.texto : (tipo === "nota" ? d.notas : d.textos).find((i) => i.id === id)?.texto;
    iniciarEdicao(tipo, id, texto ?? "", true);
  }

  /* ── Teclado (com o quadro em foco, fora da edição de texto) ── */
  function aoTeclar(e) {
    if (e.target !== palco.current) return;
    const k = e.key, mod = e.metaKey || e.ctrlKey, low = k.toLowerCase();
    const feito = () => { e.preventDefault(); e.stopPropagation(); };
    const s = selValida;

    if (mod && low === "z") { feito(); confirmarEdicao(); (e.shiftKey ? refazer : desfazer)(); return; }
    if (mod && low === "y") { feito(); refazer(); return; }
    if (k === " ") { feito(); setEspaco(true); return; }
    if (k === "?") { feito(); setAjuda(true); return; }
    if (!mod && (k === "=" || k === "+")) { feito(); zoomCentro(1.25); return; }
    if (!mod && k === "-") { feito(); zoomCentro(1 / 1.25); return; }
    if (k === "Escape") { feito(); if (ferramenta !== "selecionar") setFerramenta("selecionar"); else setSel(null); setPop(null); return; }

    if (!s) {
      if (mod || e.altKey) return;
      if (k === "0") { feito(); const { w, h } = tamanhoPalco(); zoomEm(1 / camRef.current.z, w / 2, h / 2); }
      else if (k === "1") { feito(); verTudo(); }
      else if (low === "v") { feito(); setFerramenta("selecionar"); }
      else if (low === "h") { feito(); setFerramenta("mao"); }
      else if (!leitura && (low === "m" || low === "n" || low === "t")) { feito(); const p = pontoDoCursor(); criarEm(low === "m" ? "mapa" : low === "n" ? "nota" : "texto", p.x, p.y); }
      return;
    }
    if (leitura) return;

    if (k === "Backspace" || k === "Delete") { feito(); apagarSelecao(); return; }
    if (mod && low === "d") { feito(); duplicarSelecao(); return; }

    if (s.tipo !== "no") {
      const it = (s.tipo === "nota" ? doc.notas : doc.textos).find((i) => i.id === s.id);
      if (k === "Enter" || k === "F2") { feito(); iniciarEdicao(s.tipo, s.id, it?.texto ?? "", true); }
      else if (k.length === 1 && !mod && !e.altKey) { feito(); iniciarEdicao(s.tipo, s.id, k); }
      return;
    }

    const n = doc.nos[s.id];
    if (k === "Tab") { feito(); if (!e.shiftKey) criarNo((d) => M.addFilho(d, s.id)); else if (n.pai) setSel({ tipo: "no", id: n.pai }); return; }
    if (k === "Enter") { feito(); criarNo((d) => (mod ? M.addIrmao(d, s.id, true) : e.altKey ? M.addPai(d, s.id) : M.addIrmao(d, s.id))); return; }
    if (k === "F2") { feito(); iniciarEdicao("no", s.id, n.texto, false); return; }
    if (k.startsWith("Arrow")) { feito(); const v = vizinho(doc, pos, s.id, k); if (v) setSel({ tipo: "no", id: v }); return; }
    if (mod && k === "/") { feito(); if (n.pai) ap(M.alternarRecolher(docRef.current, s.id)); return; }
    if (mod && low === "b") { feito(); mudarNo((x) => ({ negrito: !x.negrito })); return; }
    if (mod && low === "i") { feito(); mudarNo((x) => ({ italico: !x.italico })); return; }
    if (mod && e.shiftKey && low === "u") { feito(); setPop("link"); return; }
    if (e.shiftKey && !mod && low === "x") { feito(); setPop("icone"); return; }
    if (k.length === 1 && !mod && !e.altKey) { feito(); iniciarEdicao("no", s.id, k); }
  }

  /* ── Copiar e colar como lista ── */
  function aoCopiar(e) {
    if (e.target !== palco.current || selValida?.tipo !== "no") return;
    e.preventDefault();
    e.clipboardData.setData("text/plain", M.paraLista(docRef.current, selValida.id));
    if (e.type === "cut") apagarSelecao();
  }
  function aoColar(e) {
    if (e.target !== palco.current || leitura) return;
    const texto = e.clipboardData.getData("text/plain");
    if (!texto.trim()) return;
    e.preventDefault();
    let d = docRef.current, pai = selValida?.tipo === "no" ? selValida.id : null, resto = texto;
    if (!pai) {
      // Nada selecionado: a primeira linha vira o centro de um mapa novo
      const linhasTexto = texto.replace(/\r/g, "").split("\n").filter((l) => l.trim());
      const p = pontoDoCursor();
      const r = M.novaRaiz(d, Math.round(p.x), Math.round(p.y), linhasTexto[0].trim().replace(/^([-*•]|\d+[.)])\s+/, "").slice(0, 200));
      d = r.doc; pai = r.id; resto = linhasTexto.slice(1).join("\n");
    }
    ap(M.colarLista(d, pai, resto).doc);
    setSel({ tipo: "no", id: pai });
  }

  /* ── O que mostrar em volta da seleção ── */
  const naTela = (x, y) => ({ left: x * cam.z + cam.x, top: y * cam.z + cam.y });
  let barra = null, botoes = [];
  if (cam && selValida && !leitura && !arrasto) {
    const s = selValida;
    if (s.tipo === "no" && pos[s.id]) {
      const p = pos[s.id], n = doc.nos[s.id], raiz = !n.pai;
      const topo = naTela(p.x + p.w / 2, p.y), baixo = naTela(p.x + p.w / 2, p.y + p.h);
      barra = { tipo: raiz ? "raiz" : "no", item: n, x: topo.left, y: topo.top > 118 ? topo.top - 56 : baixo.top + 44 };
      const meio = naTela(p.x, p.y + p.h / 2), fim = naTela(p.x + p.w, p.y + p.h / 2);
      const temFilhos = n.filhos.length > 0 && !n.recolhido;
      if (p.orientacao === "v") {
        botoes.push({ k: "f", left: baixo.left, top: baixo.top + (temFilhos ? 34 : 20), dica: "Tópico filho (Tab)", acao: () => criarNo((d) => M.addFilho(d, s.id)) });
        if (!raiz) botoes.push({ k: "i", left: fim.left + 18, top: fim.top, dica: "Tópico irmão (Enter)", acao: () => criarNo((d) => M.addIrmao(d, s.id)) });
      } else if (raiz) {
        botoes.push({ k: "d", left: fim.left + 20, top: fim.top, dica: "Tópico à direita (Tab)", acao: () => criarNo((d) => M.addFilho(d, s.id, { lado: "dir" })) });
        botoes.push({ k: "e", left: meio.left - 20, top: meio.top, dica: "Tópico à esquerda", acao: () => criarNo((d) => M.addFilho(d, s.id, { lado: "esq" })) });
      } else {
        const fora = p.lado === "esq" ? meio.left - (temFilhos ? 36 : 20) : fim.left + (temFilhos ? 36 : 20);
        botoes.push({ k: "f", left: fora, top: fim.top, dica: "Tópico filho (Tab)", acao: () => criarNo((d) => M.addFilho(d, s.id)) });
        botoes.push({ k: "i", left: p.lado === "esq" ? fim.left + 4 : meio.left - 4, top: baixo.top + 15, dica: "Tópico irmão (Enter)", acao: () => criarNo((d) => M.addIrmao(d, s.id)) });
      }
    } else if (s.tipo === "nota") {
      const n = doc.notas.find((i) => i.id === s.id);
      if (n) { const t = naTela(n.x + n.w / 2, n.y); barra = { tipo: "nota", item: n, x: t.left, y: t.top > 118 ? t.top - 56 : naTela(0, n.y + n.h).top + 16 }; }
    } else if (s.tipo === "texto") {
      const t0 = doc.textos.find((i) => i.id === s.id);
      if (t0) { const t = naTela(t0.x + 40, t0.y); barra = { tipo: "texto", item: t0, x: t.left, y: t.top > 118 ? t.top - 56 : t.top + 56 }; }
    }
  }

  const acoes = {
    negrito: () => mudarNo((n) => ({ negrito: !n.negrito })),
    italico: () => mudarNo((n) => ({ italico: !n.italico })),
    orientacao: (o) => { if (selValida) ap(M.mudarOrientacao(docRef.current, selValida.id, o)); },
    linhas: (l) => mudarNo({ linhas: l }),
    tracejado: (v) => mudarNo({ tracejado: v }),
    cor: (c) => mudarNo({ cor: c ?? undefined }),
    icone: (i) => mudarNo({ icone: i ?? undefined }),
    link: (u) => mudarNo({ link: u ?? undefined }),
    corNota: (c) => ap(M.editarItem(docRef.current, "nota", selValida.id, { cor: c })),
    tamanho: (t) => ap(M.editarItem(docRef.current, "texto", selValida.id, { tamanho: t })),
    duplicar: duplicarSelecao,
    addPai: () => criarNo((d) => M.addPai(d, selValida.id)),
    recolher: () => ap(M.alternarRecolher(docRef.current, selValida.id)),
    copiarLista: () => navigator.clipboard?.writeText(M.paraLista(docRef.current, selValida.id)),
    excluir: apagarSelecao,
    fechar: () => { confirmarEdicao(); setSel(null); },
  };

  const semNada = !doc.raizes.length && !doc.notas.length && !doc.textos.length;
  const cursor = pegando ? "pegando" : espaco || ferramenta === "mao" ? "mao" : ferramenta !== "selecionar" ? "criar" : undefined;
  const passo = cam ? 22 * cam.z : 22;
  const comGrade = grade && cam && cam.z >= 0.45;

  return (
    <div ref={palco} className="mm-palco" tabIndex={0} role="application" aria-label="Quadro do mapa mental" data-cursor={cursor}
      style={comGrade ? { backgroundImage: "radial-gradient(var(--canvas-dot) 1.1px, transparent 1.2px)", backgroundSize: `${passo}px ${passo}px`, backgroundPosition: `${cam.x}px ${cam.y}px` } : undefined}
      onPointerDown={aoApertar} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerCancel={aoSoltar}
      onKeyDown={aoTeclar} onKeyUp={(e) => { if (e.key === " ") setEspaco(false); }} onBlur={() => setEspaco(false)}
      onCopy={aoCopiar} onCut={aoCopiar} onPaste={aoColar} onContextMenu={(e) => e.preventDefault()}>

      {cam && (
        <div className="mm-mundo" style={{ transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.z})` }}>
          <Mundo doc={docVis} pos={pos} tam={tam} linhas={linhas} sel={selValida} edit={edit} fantasmas={fantasmas} alvoPai={arrasto?.tipo === "no" ? arrasto.alvo?.pai : null} edicao={edicao} />
        </div>
      )}

      {semNada && !leitura && (
        <div className="absolute inset-0 grid place-items-center pointer-events-none">
          <div className="text-center pointer-events-auto" onPointerDown={(e) => e.stopPropagation()}>
            <p className="t-title">Quadro em branco</p>
            <p className="t-sub mt-1 mb-4">Comece pelo tópico central e vá puxando as ideias com Tab e Enter.</p>
            <button type="button" className="b b-primary" onClick={() => { const { l, t, w, h } = tamanhoPalco(); const m = paraMundo(l + w / 2, t + h / 2); criarEm("mapa", m.x, m.y); }}>
              <GlifoMapa size={17} />Novo mapa mental
            </button>
          </div>
        </div>
      )}

      {!leitura && <BarraFerramentas ferramenta={ferramenta} onEscolher={(f) => { confirmarEdicao(); setFerramenta(f); palco.current?.focus({ preventScroll: true }); }} />}

      {botoes.map((b) => (
        <button key={b.k} type="button" className="mm-mais" style={{ left: b.left, top: b.top }} title={b.dica} aria-label={b.dica}
          onPointerDown={(e) => e.stopPropagation()} onMouseDown={(e) => e.preventDefault()} onClick={b.acao}>
          <Plus size={14} strokeWidth={2.6} />
        </button>
      ))}

      {barra && <BarraFlutuante {...barra} pop={pop} setPop={setPop} corAtual={barra.tipo === "no" ? M.corDe(doc, selValida.id) : null}
        podeHerdarCor={barra.tipo === "no" && !!doc.nos[doc.nos[selValida.id]?.pai]?.pai} a={acoes} />}

      <Controles zoom={cam?.z ?? 1} podeDesfazer={podeDesfazer && !leitura} podeRefazer={podeRefazer && !leitura} grade={grade}
        onDesfazer={() => { confirmarEdicao(); desfazer(); }} onRefazer={refazer} onZoom={zoomCentro}
        onCem={() => { const { w, h } = tamanhoPalco(); zoomEm(1 / camRef.current.z, w / 2, h / 2); }} onAjustar={verTudo}
        onGrade={() => setGrade((g) => { localStorage.setItem("mapa-grade", g ? "0" : "1"); return !g; })} onAjuda={() => setAjuda(true)} />

      {arrasto?.tipo === "no" && (
        <div className="mm-arrasto" style={{ left: arrasto.sx, top: arrasto.sy }}>{doc.nos[arrasto.id]?.texto || VAZIO}</div>
      )}
      {ajuda && <AjudaAtalhos onFechar={() => { setAjuda(false); palco.current?.focus({ preventScroll: true }); }} />}
    </div>
  );
}
