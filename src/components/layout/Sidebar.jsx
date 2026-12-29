/**
 * Barra lateral da plataforma.
 *
 *   Agência   → o que vale para todas as empresas (visão geral, tarefas,
 *               agenda, mapas mentais, cadastro de empresas)
 *   Empresas  → cada cliente; a empresa aberta mostra as telas dela
 *               (painel de métricas, criativos, trackeamento, conexões)
 */
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutGrid, ListTodo, CalendarDays, Waypoints, Building2, Plus,
  BarChart3, Trophy, MessageCircle, Plug, PanelLeftClose, PanelLeftOpen, X,
} from "lucide-react";
import { useAbrirEmpresa, useEmpresas, useModoDados } from "../../hooks/usePlataforma";
import { PLATAFORMA } from "../../lib/brand";
import { Marca } from "../plataforma/ui";

const AGENCIA = [
  { to: "/",         Icon: LayoutGrid,   label: "Visão geral" },
  { to: "/tarefas",  Icon: ListTodo,     label: "Tarefas" },
  { to: "/agenda",   Icon: CalendarDays, label: "Agenda" },
  { to: "/mapas",    Icon: Waypoints,    label: "Mapas mentais", soEquipe: true },
  { to: "/empresas", Icon: Building2,    label: "Empresas",      soEquipe: true },
];

const TELAS_EMPRESA = [
  { to: "/painel",        Icon: BarChart3,     label: "Painel" },
  { to: "/top-criativos", Icon: Trophy,        label: "Criativos" },
  { to: "/trackeamento",  Icon: MessageCircle, label: "Trackeamento", soEquipe: true },
  { to: "/conexoes",      Icon: Plug,          label: "Conexões",     soEquipe: true },
];

export function LogoMarca({ tamanho = 30 }) {
  return (
    <span className="brand-grad grid place-items-center shrink-0" style={{ width: tamanho, height: tamanho, borderRadius: tamanho * 0.3, boxShadow: "0 1px 2px rgba(0,0,0,.12), inset 0 0 0 0.5px rgba(255,255,255,.25)" }} aria-hidden>
      <svg width={tamanho * 0.52} height={tamanho * 0.52} viewBox="0 0 16 16" fill="none" stroke="#fff" strokeWidth="2.1" strokeLinecap="round">
        <path d="M3 4h10M3 8h6.5M3 12h10" />
      </svg>
    </span>
  );
}

function Item({ to, Icon, label, collapsed, onClick, recuo = false, fim = false }) {
  return (
    <NavLink to={to} end={fim} onClick={onClick} title={collapsed ? label : undefined}
      className={`group flex items-center gap-2.5 rounded-[9px] whitespace-nowrap transition-colors
        ${collapsed ? "justify-center h-9 px-0" : `h-[34px] ${recuo ? "pl-[38px] pr-2.5" : "px-2.5"}`}`}
      style={({ isActive }) => ({
        background: isActive ? "var(--chrome-active)" : undefined,
        color: isActive ? "var(--nav-hover-text)" : "var(--nav-inactive)",
        fontWeight: isActive ? 600 : 500,
        fontSize: 13.5,
      })}>
      {({ isActive }) => (
        <>
          {(!recuo || collapsed) && <Icon size={16} strokeWidth={isActive ? 2.2 : 1.9} className="shrink-0" style={{ color: isActive ? "rgb(var(--c-accent))" : undefined }} />}
          {!collapsed && <span className="truncate">{label}</span>}
        </>
      )}
    </NavLink>
  );
}

export default function Sidebar({ collapsed, onToggle, isMobile = false, open = false, onClose }) {
  const { empresas, ativa, soCliente } = useEmpresas();
  const abrir = useAbrirEmpresa();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const modo = useModoDados();
  const naEmpresa = TELAS_EMPRESA.some((t) => pathname.startsWith(t.to));
  const pode = (item) => !(item.soEquipe && soCliente);

  function abrirEmpresa(e) {
    if (e.local) navigate("/empresas");
    else { abrir(e.id); navigate("/painel"); }
    onClose?.();
  }

  return (
    <>
      {isMobile && open && (
        <div onClick={onClose} aria-hidden="true" className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px] md:hidden" />
      )}

      <aside
        style={{
          width: isMobile ? 272 : collapsed ? 68 : 256,
          transform: isMobile && !open ? "translateX(-100%)" : "translateX(0)",
          borderRight: "1px solid var(--chrome-border)",
        }}
        className="glass fixed left-0 top-0 h-screen flex flex-col z-50 shrink-0 transition-[width,transform] duration-200 overflow-hidden"
      >
        {/* Marca */}
        <div className={`flex items-center gap-2.5 shrink-0 h-[52px] ${collapsed ? "justify-center px-0" : "px-4"}`}>
          <LogoMarca />
          {!collapsed && (
            <span className="min-w-0 leading-tight">
              <span className="block text-[15px] font-semibold tracking-tight text-gray-100">{PLATAFORMA}</span>
            </span>
          )}
          {isMobile && (
            <button type="button" onClick={onClose} aria-label="Fechar menu" className="b b-icon ml-auto"><X size={17} /></button>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 pb-3" aria-label="Principal">
          <div className="space-y-0.5 pt-1">
            {AGENCIA.filter(pode).map((i) => <Item key={i.to} {...i} fim={i.to === "/"} collapsed={collapsed} onClick={onClose} />)}
          </div>

          <div className={`flex items-center justify-between mt-5 mb-1 ${collapsed ? "justify-center" : "pl-2.5 pr-1"}`}>
            {!collapsed && <span className="t-label">{soCliente ? "Sua empresa" : "Empresas"}</span>}
            {!soCliente && (
              <button type="button" className="b b-icon" style={{ width: 26, height: 26 }} title="Nova empresa" aria-label="Nova empresa"
                onClick={() => { navigate("/empresas?nova=1"); onClose?.(); }}>
                <Plus size={15} />
              </button>
            )}
          </div>

          <div className="space-y-0.5">
            {empresas.map((e) => {
              const aberta = naEmpresa && ativa?.id === e.id;
              return (
                <div key={e.id}>
                  <button type="button" onClick={() => abrirEmpresa(e)} title={collapsed ? e.nome : undefined}
                    className={`hover-chrome w-full flex items-center gap-2.5 rounded-[9px] text-left transition-colors ${collapsed ? "justify-center h-9" : "h-[34px] px-2"}`}
                    style={{ color: aberta ? "var(--nav-hover-text)" : "var(--nav-inactive)", fontWeight: aberta ? 600 : 500, fontSize: 13.5 }}>
                    <Marca empresa={e} tamanho={22} />
                    {!collapsed && <span className="truncate flex-1">{e.nome}</span>}
                    {!collapsed && e.local && <span className="chip" style={{ height: 18, fontSize: 10.5, padding: "0 6px" }}>rascunho</span>}
                  </button>
                  {aberta && (
                    <div className="space-y-0.5 mt-0.5 mb-1">
                      {TELAS_EMPRESA.filter(pode).map((t) => <Item key={t.to} {...t} recuo collapsed={collapsed} onClick={onClose} />)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </nav>

        <div className="shrink-0 px-2.5 py-2.5" style={{ borderTop: "1px solid var(--chrome-border)" }}>
          {!collapsed && modo === "local" && (
            <p className="t-cap px-2.5 pb-2 leading-snug">Rascunho: tarefas, agenda e mapas ficam só neste navegador.</p>
          )}
          {!isMobile && (
            <button type="button" onClick={onToggle} title={collapsed ? "Expandir menu" : "Recolher menu"}
              className={`hover-chrome w-full flex items-center rounded-[9px] h-8 transition-colors ${collapsed ? "justify-center" : "gap-2.5 px-2.5"}`}
              style={{ color: "var(--nav-inactive)", fontSize: 13 }}>
              {collapsed ? <PanelLeftOpen size={16} /> : <><PanelLeftClose size={16} /><span>Recolher</span></>}
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
