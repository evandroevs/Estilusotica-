/**
 * Peças de interface da plataforma: janela (folha), menu, marca da empresa,
 * seletor de empresa, traço de tendência e estado vazio.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, X } from "lucide-react";
import { corHex, sigla } from "../../lib/plataforma/empresas";

/* ─── Janela ────────────────────────────────────────────────────── */

export function Folha({ titulo, onFechar, children, rodape, largura }) {
  const ref = useRef(null);
  useEffect(() => {
    const antes = document.activeElement;
    const tecla = (e) => { if (e.key === "Escape") { e.stopPropagation(); onFechar(); } };
    document.addEventListener("keydown", tecla, true);
    const corpo = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    (ref.current?.querySelector("[data-foco]") ?? ref.current?.querySelector("input, textarea, select"))?.focus();
    return () => {
      document.removeEventListener("keydown", tecla, true);
      document.body.style.overflow = corpo;
      antes?.focus?.();
    };
  }, [onFechar]);

  return createPortal(
    <div className="sheet-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={titulo} className="sheet" style={largura ? { width: `min(${largura}px, 100%)` } : undefined}>
        <header className="flex items-center justify-between gap-3 pl-6 pr-4 pt-5 pb-1">
          <h2 className="t-title">{titulo}</h2>
          <button type="button" className="b b-icon" onClick={onFechar} aria-label="Fechar"><X size={17} /></button>
        </header>
        <div className="px-6 pt-3 pb-5">{children}</div>
        {rodape && <footer className="flex items-center gap-2 px-6 py-4 hair-t">{rodape}</footer>}
      </div>
    </div>,
    document.body,
  );
}

/* ─── Menu suspenso ─────────────────────────────────────────────── */

export function Menu({ gatilho, children, alinhar = "esq", largura = 220, className = "" }) {
  const [aberto, setAberto] = useState(false);
  const [pos, setPos] = useState(null);
  const btn = useRef(null);
  const caixa = useRef(null);

  useLayoutEffect(() => {
    if (!aberto) return;
    const r = btn.current.getBoundingClientRect();
    const alt = caixa.current?.offsetHeight ?? 0;
    const abaixo = r.bottom + 6 + alt < window.innerHeight - 8;
    const x = alinhar === "dir" ? r.right - largura : r.left;
    setPos({
      left: Math.max(8, Math.min(x, window.innerWidth - largura - 8)),
      top: abaixo ? r.bottom + 6 : Math.max(8, r.top - alt - 6),
    });
  }, [aberto, alinhar, largura]);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e) => { if (!caixa.current?.contains(e.target) && !btn.current?.contains(e.target)) setAberto(false); };
    const tecla = (e) => { if (e.key === "Escape") { setAberto(false); btn.current?.focus(); } };
    const rolar = () => setAberto(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", tecla);
    window.addEventListener("resize", rolar);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", tecla);
      window.removeEventListener("resize", rolar);
    };
  }, [aberto]);

  return (
    <>
      <span ref={btn} className={`inline-flex ${className}`} onClick={() => setAberto((v) => !v)}>
        {typeof gatilho === "function" ? gatilho(aberto) : gatilho}
      </span>
      {aberto && createPortal(
        <div ref={caixa} role="menu" className="pop fixed z-[130]" style={{ width: largura, ...(pos ?? { visibility: "hidden", left: 0, top: 0 }) }}
          onClick={(e) => { if (e.target.closest("[data-fecha]")) setAberto(false); }}>
          {typeof children === "function" ? children(() => setAberto(false)) : children}
        </div>,
        document.body,
      )}
    </>
  );
}

export function ItemMenu({ icone: Icone, children, onClick, perigo, marcado, atalho }) {
  return (
    <button type="button" role="menuitem" data-fecha className="pop-item" style={perigo ? { color: "#D70015" } : undefined} onClick={onClick}>
      {Icone && <Icone size={15} className="shrink-0 opacity-70" />}
      <span className="flex-1 truncate">{children}</span>
      {atalho && <span className="t-cap">{atalho}</span>}
      {marcado && <Check size={14} className="text-accent shrink-0" />}
    </button>
  );
}

/* ─── Empresa ───────────────────────────────────────────────────── */

export function Marca({ empresa, tamanho = 28 }) {
  const cor = corHex(empresa?.cor);
  return (
    <span aria-hidden className="inline-grid place-items-center shrink-0 font-semibold select-none"
      style={{ width: tamanho, height: tamanho, borderRadius: tamanho * 0.3, background: `${cor}1F`, color: cor, fontSize: tamanho * 0.38, letterSpacing: "-0.02em" }}>
      {sigla(empresa?.nome)}
    </span>
  );
}

export function Ponto({ cor, tamanho = 8 }) {
  return <span aria-hidden className="inline-block rounded-full shrink-0" style={{ width: tamanho, height: tamanho, background: cor }} />;
}

export function NomeEmpresa({ empresa, className = "" }) {
  if (!empresa) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 min-w-0 ${className}`}>
      <Ponto cor={corHex(empresa.cor)} tamanho={7} />
      <span className="truncate">{empresa.nome}</span>
    </span>
  );
}

/** Filtro de empresa: "Todas" + uma por empresa. */
export function FiltroEmpresa({ empresas, valor, onChange, todas = "Todas as empresas" }) {
  const atual = empresas.find((e) => e.id === valor);
  return (
    <Menu largura={240} gatilho={
      <button type="button" className="b b-soft b-sm" aria-haspopup="menu">
        {atual ? <NomeEmpresa empresa={atual} /> : todas}
        <ChevronDown size={13} className="opacity-60" />
      </button>
    }>
      <ItemMenu onClick={() => onChange("")} marcado={!valor}>{todas}</ItemMenu>
      <div className="hair-t my-1" />
      {empresas.map((e) => (
        <ItemMenu key={e.id} onClick={() => onChange(e.id)} marcado={valor === e.id}>
          <NomeEmpresa empresa={e} />
        </ItemMenu>
      ))}
    </Menu>
  );
}

export function SeletorEmpresa({ empresas, valor, onChange, id }) {
  return (
    <select id={id} className="field" value={valor} onChange={(e) => onChange(e.target.value)}>
      {empresas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
    </select>
  );
}

/* ─── Controles ─────────────────────────────────────────────────── */

export function Segmentado({ opcoes, valor, onChange, rotulo }) {
  return (
    <div className="seg" role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button key={o.id} type="button" aria-pressed={valor === o.id} onClick={() => onChange(o.id)}>
          {o.icone && <o.icone size={14} />}{o.nome}
        </button>
      ))}
    </div>
  );
}

export function Interruptor({ ligado, onChange, rotulo, descricao }) {
  return (
    <label className="flex items-center justify-between gap-4 cursor-pointer select-none">
      <span className="min-w-0">
        <span className="block t-body">{rotulo}</span>
        {descricao && <span className="block t-sub">{descricao}</span>}
      </span>
      <button type="button" role="switch" aria-checked={ligado} onClick={() => onChange(!ligado)}
        className="relative shrink-0 rounded-full transition-colors"
        style={{ width: 42, height: 26, background: ligado ? "#34C759" : "var(--fill-hover)" }}>
        <span className="absolute top-[2px] rounded-full bg-white transition-transform"
          style={{ left: 2, width: 22, height: 22, transform: ligado ? "translateX(16px)" : "none", boxShadow: "0 1px 3px rgba(0,0,0,.25)" }} />
      </button>
    </label>
  );
}

/* ─── Cabeçalho de página ───────────────────────────────────────── */

export function Cabecalho({ titulo, sub, children }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 mb-6">
      <div className="min-w-0">
        <h1 className="t-large">{titulo}</h1>
        {sub && <p className="t-sub mt-1" style={{ fontSize: 14 }}>{sub}</p>}
      </div>
      {children && <div className="flex items-center gap-2 flex-wrap">{children}</div>}
    </header>
  );
}

export function Vazio({ icone: Icone, titulo, texto, children }) {
  return (
    <div className="flex flex-col items-center justify-center text-center px-6 py-14">
      {Icone && <Icone size={26} strokeWidth={1.6} className="text-gray-600 mb-3" />}
      <p className="t-body font-semibold">{titulo}</p>
      {texto && <p className="t-sub mt-1 max-w-xs">{texto}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

/* ─── Traço de tendência (uma série, sem eixos) ─────────────────── */

export function Tendencia({ valores, cor = "rgb(var(--c-accent))", largura = 96, altura = 28 }) {
  if (!valores?.length || valores.every((v) => !v)) return <span className="t-cap" style={{ width: largura, display: "inline-block" }}>Sem gasto</span>;
  const max = Math.max(...valores), min = Math.min(...valores);
  const dx = largura / Math.max(1, valores.length - 1);
  const y = (v) => altura - 3 - ((v - min) / (max - min || 1)) * (altura - 6);
  const pts = valores.map((v, i) => `${(i * dx).toFixed(1)},${y(v).toFixed(1)}`);
  const id = `g${Math.round(max * 100)}${valores.length}`;
  return (
    <svg width={largura} height={altura} viewBox={`0 0 ${largura} ${altura}`} role="img" aria-label="Tendência dos últimos dias" className="overflow-visible">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={cor} stopOpacity="0.18" /><stop offset="1" stopColor={cor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`M0,${altura} L${pts.join(" L")} L${largura},${altura} Z`} fill={`url(#${id})`} />
      <path d={`M${pts.join(" L")}`} fill="none" stroke={cor} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={largura} cy={y(valores[valores.length - 1])} r="2.5" fill={cor} />
    </svg>
  );
}
