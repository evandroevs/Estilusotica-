/**
 * Barras do editor de mapa mental:
 *   - ferramentas (esquerda): selecionar, mover o quadro, mapa, nota, texto
 *   - barra flutuante do item selecionado: negrito, itálico, formato do mapa,
 *     estilo e cor da linha, ícone, link, duplicar e mais ações
 *   - controles (canto inferior direito): desfazer/refazer, zoom, ajustar, ajuda
 */
import { useEffect, useRef, useState } from "react";
import {
  Bold, ChevronsDownUp, ChevronsUpDown, ClipboardList, CircleHelp, Copy, CornerLeftUp, Hand, Italic, Link2, Maximize,
  Minus, MoreHorizontal, MousePointer2, Network, Plus, Redo2, StickyNote, Trash2, Type, Undo2, Unlink, X, Grid3x3,
} from "lucide-react";
import { CORES_NOTA, CORES_RAMO } from "../../lib/mapa/modelo.js";
import { buscarIcones } from "./icones";
import { Folha } from "../../components/plataforma/ui";

/* Desenhos pequenos que não existem na biblioteca de ícones */
const Glifo = ({ children, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>
);
export const GlifoMapa = (p) => <Glifo {...p}><rect x="2" y="7.5" width="6" height="5" rx="1.4" /><path d="M8 10h3M11 10c2.5 0 2-5 6-5M11 10c2.5 0 2 5 6 5M11 10h6" /></Glifo>;
const GlifoHorizontal = () => <Glifo><rect x="2" y="7.5" width="5.5" height="5" rx="1.3" /><path d="M7.5 10H11M11 5h6M11 10h6M11 15h6M11 5v10" /></Glifo>;
const GlifoCurva = () => <Glifo><path d="M3 5c7 0 5 10 14 10" /></Glifo>;
const GlifoReta = () => <Glifo><path d="M3 5h5.5a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 0 1.5 1.5H17" /></Glifo>;
const GlifoSolida = () => <Glifo><path d="M4 16 16 4" /></Glifo>;
const GlifoTracejada = () => <Glifo><path d="M4 16 16 4" strokeDasharray="3 3.4" /></Glifo>;

/* ─── Ferramentas ───────────────────────────────────────────────── */

const FERRAMENTAS = [
  { id: "selecionar", nome: "Selecionar", tecla: "V", Icone: MousePointer2 },
  { id: "mao", nome: "Mover o quadro", tecla: "H", Icone: Hand },
  null,
  { id: "mapa", nome: "Mapa mental", tecla: "M", Icone: GlifoMapa },
  { id: "nota", nome: "Nota adesiva", tecla: "N", Icone: StickyNote },
  { id: "texto", nome: "Texto", tecla: "T", Icone: Type },
];

export function BarraFerramentas({ ferramenta, onEscolher }) {
  return (
    <div className="mm-hud mm-ferr" role="toolbar" aria-label="Ferramentas" aria-orientation="vertical" onPointerDown={(e) => e.stopPropagation()} onMouseDown={(e) => e.preventDefault()}>
      {FERRAMENTAS.map((f, i) => f ? (
        <button key={f.id} type="button" aria-pressed={ferramenta === f.id} aria-label={`${f.nome} (${f.tecla})`} onClick={() => onEscolher(f.id)} className="relative">
          <f.Icone size={18} />
          <span className="mm-dica">{f.nome}<kbd>{f.tecla}</kbd></span>
        </button>
      ) : <hr key={i} />)}
    </div>
  );
}

/* ─── Controles ─────────────────────────────────────────────────── */

export function Controles({ zoom, podeDesfazer, podeRefazer, grade, onDesfazer, onRefazer, onZoom, onCem, onAjustar, onGrade, onAjuda }) {
  return (
    <div className="mm-ctrl" onPointerDown={(e) => e.stopPropagation()} onMouseDown={(e) => e.preventDefault()}>
      <div className="mm-grupo">
        <button type="button" onClick={onDesfazer} disabled={!podeDesfazer} aria-label="Desfazer" title="Desfazer (⌘Z)"><Undo2 size={16} /></button>
        <button type="button" onClick={onRefazer} disabled={!podeRefazer} aria-label="Refazer" title="Refazer (⇧⌘Z)"><Redo2 size={16} /></button>
      </div>
      <div className="mm-grupo">
        <button type="button" onClick={() => onZoom(1 / 1.25)} aria-label="Diminuir zoom" title="Diminuir (-)"><Minus size={15} /></button>
        <button type="button" onClick={onCem} title="Voltar para 100% (0)" style={{ minWidth: 52 }}>{Math.round(zoom * 100)}%</button>
        <button type="button" onClick={() => onZoom(1.25)} aria-label="Aumentar zoom" title="Aumentar (=)"><Plus size={15} /></button>
      </div>
      <div className="mm-grupo">
        <button type="button" onClick={onAjustar} aria-label="Ver tudo" title="Ver tudo (1)"><Maximize size={15} /></button>
        <button type="button" onClick={onGrade} aria-pressed={grade} aria-label="Grade de pontos" title="Grade de pontos"><Grid3x3 size={15} /></button>
      </div>
      <div className="mm-grupo">
        <button type="button" onClick={onAjuda} aria-label="Atalhos do teclado" title="Atalhos do teclado (?)"><CircleHelp size={16} /></button>
      </div>
    </div>
  );
}

/* ─── Barra flutuante ───────────────────────────────────────────── */

function Bt({ ativo, rotulo, onClick, children }) {
  // onMouseDown preventDefault: o clique não tira o foco de quem está editando o texto
  return (
    <button type="button" className="mm-bt" aria-pressed={ativo ? "true" : undefined} aria-label={rotulo} title={rotulo}
      onMouseDown={(e) => e.preventDefault()} onClick={onClick}>{children}</button>
  );
}

function PainelIcones({ atual, onEscolher }) {
  const [termo, setTermo] = useState("");
  const lista = buscarIcones(termo);
  return (
    <div className="mm-hud mm-painel" style={{ width: 268 }}>
      <input autoFocus value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Buscar ícone" aria-label="Buscar ícone" onKeyDown={(e) => e.stopPropagation()} />
      <div className="mm-rolavel grid grid-cols-6 gap-1 mt-2.5 overflow-y-auto pr-1" style={{ maxHeight: 208 }}>
        {lista.map(({ nome, Comp }) => (
          <button key={nome} type="button" className="mm-bt" style={{ width: 36, height: 36 }} aria-pressed={atual === nome ? "true" : undefined} title={nome.replace("_", " ")} onClick={() => onEscolher(atual === nome ? null : nome)}>
            <Comp size={18} />
          </button>
        ))}
        {!lista.length && <p className="col-span-6 text-[12.5px] py-4 text-center" style={{ color: "var(--mm-hud-fraco)" }}>Nenhum ícone com esse nome</p>}
      </div>
      {atual && <button type="button" className="mm-item mt-1.5" onClick={() => onEscolher(null)}><X size={14} />Tirar o ícone</button>}
    </div>
  );
}

function PainelLink({ atual, onSalvar }) {
  const [url, setUrl] = useState(atual ?? "");
  const salvar = () => {
    const u = url.trim();
    onSalvar(u ? (/^[a-z][a-z0-9+.-]*:/i.test(u) ? u : `https://${u}`) : null);
  };
  return (
    <div className="mm-hud mm-painel" style={{ width: 300 }}>
      <div className="flex gap-1.5">
        <input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Cole o endereço (https://…)" aria-label="Endereço do link"
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); salvar(); } }} />
        <button type="button" className="mm-bt" style={{ width: 54, background: "rgb(var(--c-accent))", color: "#fff", fontSize: 12.5, fontWeight: 600 }} onClick={salvar}>OK</button>
      </div>
      {atual && <button type="button" className="mm-item mt-1.5" onClick={() => onSalvar(null)}><Unlink size={14} />Tirar o link</button>}
    </div>
  );
}

/**
 * Barra do item selecionado. `x`/`y` = ponto (na tela) acima do qual ela fica centrada.
 * @param tipo "raiz" | "no" | "nota" | "texto"
 */
export function BarraFlutuante({ tipo, item, x, y, pop, setPop, corAtual, podeHerdarCor, a }) {
  const ref = useRef(null);
  const [med, setMed] = useState({ larg: 0, quadro: 9999 });
  useEffect(() => {
    const el = ref.current;
    if (el) setMed({ larg: el.offsetWidth, quadro: el.offsetParent?.clientWidth ?? 9999 });
  }, [tipo, item?.orientacao, x]);
  const troca = (p) => setPop(pop === p ? null : p);
  const larg = med.larg;
  const esq = Math.max(larg / 2 + 64, Math.min(x, med.quadro - larg / 2 - 10));
  const noOuRaiz = tipo === "no" || tipo === "raiz";

  return (
    <div ref={ref} className="mm-hud mm-flut" role="toolbar" aria-label="Opções do item selecionado" style={{ left: esq, top: y, transform: "translateX(-50%)", visibility: larg ? "visible" : "hidden" }}
      onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      {noOuRaiz && <>
        <Bt rotulo="Negrito (⌘B)" ativo={item.negrito} onClick={a.negrito}><Bold size={16} strokeWidth={2.6} /></Bt>
        <Bt rotulo="Itálico (⌘I)" ativo={item.italico} onClick={a.italico}><Italic size={16} /></Bt>
        <hr />
      </>}

      {tipo === "raiz" && <>
        <Bt rotulo="Mapa para os lados" ativo={(item.orientacao ?? "h") === "h"} onClick={() => a.orientacao("h")}><GlifoHorizontal /></Bt>
        <Bt rotulo="Mapa para baixo (organograma)" ativo={item.orientacao === "v"} onClick={() => a.orientacao("v")}><Network size={17} /></Bt>
        <hr />
        <Bt rotulo="Linhas curvas" ativo={(item.linhas ?? "curva") === "curva"} onClick={() => a.linhas("curva")}><GlifoCurva /></Bt>
        <Bt rotulo="Linhas retas" ativo={item.linhas === "reta"} onClick={() => a.linhas("reta")}><GlifoReta /></Bt>
        <hr />
      </>}

      {tipo === "no" && <>
        <Bt rotulo="Linha contínua" ativo={!item.tracejado} onClick={() => a.tracejado(false)}><GlifoSolida /></Bt>
        <Bt rotulo="Linha tracejada" ativo={!!item.tracejado} onClick={() => a.tracejado(true)}><GlifoTracejada /></Bt>
        <hr />
        <div className="relative">
          <Bt rotulo="Cor do ramo" ativo={pop === "cor"} onClick={() => troca("cor")}><span className="mm-cor" style={{ background: corAtual }} /></Bt>
          {pop === "cor" && (
            <div className="mm-hud mm-painel" style={{ width: 190 }}>
              <div className="grid grid-cols-5 gap-2">
                {CORES_RAMO.map((c) => (
                  <button key={c.id} type="button" title={c.nome} aria-label={c.nome} onClick={() => { a.cor(c.id); setPop(null); }}
                    className="rounded-full transition-transform hover:scale-110" style={{ width: 24, height: 24, background: c.hex, boxShadow: corAtual === c.hex ? "0 0 0 2px var(--mm-hud), 0 0 0 4px #fff" : undefined }} />
                ))}
              </div>
              {item.cor && podeHerdarCor && <button type="button" className="mm-item mt-2" onClick={() => { a.cor(null); setPop(null); }}><CornerLeftUp size={14} />Cor do ramo acima</button>}
            </div>
          )}
        </div>
      </>}

      {noOuRaiz && <>
        <div className="relative">
          <Bt rotulo="Ícone (⇧X)" ativo={pop === "icone"} onClick={() => troca("icone")}><Grid3x3 size={16} /></Bt>
          {pop === "icone" && <PainelIcones atual={item.icone} onEscolher={(n) => { a.icone(n); setPop(null); }} />}
        </div>
        <div className="relative">
          <Bt rotulo="Link (⇧⌘U)" ativo={pop === "link" || !!item.link} onClick={() => troca("link")}><Link2 size={16} /></Bt>
          {pop === "link" && <PainelLink atual={item.link} onSalvar={(u) => { a.link(u); setPop(null); }} />}
        </div>
        <hr />
      </>}

      {tipo === "nota" && <>
        {CORES_NOTA.map((c) => (
          <Bt key={c.id} rotulo={`Nota ${c.nome.toLowerCase()}`} onClick={() => a.corNota(c.id)}>
            <span className="mm-cor" style={{ background: c.hex, boxShadow: item.cor === c.id ? "0 0 0 2px var(--mm-hud), 0 0 0 3.5px #fff" : "inset 0 0 0 1px rgba(0,0,0,.12)" }} />
          </Bt>
        ))}
        <hr />
      </>}

      {tipo === "texto" && <>
        {[["p", 12, "Texto pequeno"], ["m", 15, "Texto médio"], ["g", 19, "Texto grande"]].map(([t, s, r]) => (
          <Bt key={t} rotulo={r} ativo={(item.tamanho ?? "m") === t} onClick={() => a.tamanho(t)}><span style={{ fontSize: s, fontWeight: 650, lineHeight: 1 }}>A</span></Bt>
        ))}
        <hr />
      </>}

      <Bt rotulo="Duplicar (⌘D)" onClick={a.duplicar}><Copy size={15} /></Bt>

      {noOuRaiz ? (
        <div className="relative">
          <Bt rotulo="Mais ações" ativo={pop === "mais"} onClick={() => troca("mais")}><MoreHorizontal size={17} /></Bt>
          {pop === "mais" && (
            <div className="mm-hud mm-painel" style={{ width: 248, left: "auto", right: 0, padding: 5 }} onClick={() => setPop(null)}>
              {tipo === "no" && <button type="button" className="mm-item" onClick={a.addPai}><CornerLeftUp size={14} />Adicionar um tópico acima<kbd>⌥↵</kbd></button>}
              {tipo === "no" && item.filhos.length > 0 && (
                <button type="button" className="mm-item" onClick={a.recolher}>
                  {item.recolhido ? <ChevronsUpDown size={14} /> : <ChevronsDownUp size={14} />}{item.recolhido ? "Expandir o ramo" : "Recolher o ramo"}<kbd>⌘/</kbd>
                </button>
              )}
              <button type="button" className="mm-item" onClick={a.copiarLista}><ClipboardList size={14} />Copiar como lista<kbd>⌘C</kbd></button>
              <div style={{ height: 1, background: "var(--mm-hud-linha)", margin: "4px 6px" }} />
              <button type="button" className="mm-item" style={{ color: "#FF8A8A" }} onClick={a.excluir}><Trash2 size={14} />Apagar<kbd>⌫</kbd></button>
            </div>
          )}
        </div>
      ) : (
        <Bt rotulo="Apagar (⌫)" onClick={a.excluir}><Trash2 size={15} /></Bt>
      )}
      <hr />
      <Bt rotulo="Tirar a seleção (Esc)" onClick={a.fechar}><X size={16} /></Bt>
    </div>
  );
}

/* ─── Ajuda ─────────────────────────────────────────────────────── */

const ATALHOS = [
  ["Montar o mapa", [
    ["Novo mapa (tópico central)", "M"], ["Tópico filho", "Tab"], ["Tópico irmão abaixo", "Enter"], ["Tópico irmão acima", "⌘ Enter"],
    ["Tópico acima (pai novo)", "⌥ Enter"], ["Quebra de linha no texto", "⇧ Enter"], ["Editar o texto", "Duplo clique"], ["Apagar", "⌫"],
  ]],
  ["Organizar", [
    ["Andar pelos tópicos", "Setas"], ["Recolher ou expandir o ramo", "⌘ /"], ["Duplicar", "⌘ D"], ["Negrito e itálico", "⌘ B, ⌘ I"],
    ["Ícone", "⇧ X"], ["Link", "⇧ ⌘ U"], ["Mudar de lugar", "Arrastar"], ["Colar uma lista como ramos", "⌘ V"],
  ]],
  ["Quadro", [
    ["Mover o quadro", "Arrastar o fundo"], ["Zoom", "⌘ + rolagem"], ["Zoom em 100%", "0"], ["Ver tudo", "1"],
    ["Nota adesiva", "N"], ["Texto solto", "T"], ["Desfazer e refazer", "⌘ Z, ⇧ ⌘ Z"],
  ]],
];

export function AjudaAtalhos({ onFechar }) {
  return (
    <Folha titulo="Atalhos do teclado" onFechar={onFechar} largura={720}>
      <div className="grid sm:grid-cols-3 gap-x-7 gap-y-5">
        {ATALHOS.map(([grupo, itens]) => (
          <section key={grupo}>
            <h3 className="t-label mb-2">{grupo}</h3>
            <dl className="space-y-2">
              {itens.map(([oque, tecla]) => (
                <div key={oque} className="flex items-baseline justify-between gap-3">
                  <dt className="t-sub" style={{ color: "rgb(var(--c-gray-300))" }}>{oque}</dt>
                  <dd className="text-[12px] font-semibold text-gray-400 whitespace-nowrap rounded-md px-1.5 py-0.5" style={{ background: "var(--fill)" }}>{tecla}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <p className="t-cap mt-5">No Windows, use Ctrl no lugar de ⌘ e Alt no lugar de ⌥.</p>
    </Folha>
  );
}
