import { Link } from "react-router-dom";
import { ChevronRight, LogOut, Menu as MenuIcon, Moon, Sun } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";
import { useAuth } from "../../context/AuthContext";
import { ItemMenu, Menu } from "../plataforma/ui";

/** Topo fino e translúcido: onde estou (trilha) + tema + conta. */
export default function TopBar({ trilha = [], sidebarWidth = 256, isMobile = false, onMenuClick }) {
  const { theme, toggleTheme } = useTheme();
  const { user, signOut } = useAuth();
  const claro = theme === "light";
  const inicial = (user?.email?.[0] ?? "E").toUpperCase();

  return (
    <header
      style={{ height: 52, left: sidebarWidth, borderBottom: "1px solid var(--chrome-border)", transition: "left 0.2s" }}
      className="glass fixed top-0 right-0 flex items-center justify-between gap-2 px-4 md:px-8 z-30"
    >
      <div className="flex items-center gap-1.5 min-w-0">
        {isMobile && (
          <button type="button" onClick={onMenuClick} aria-label="Abrir menu" className="b b-icon -ml-1.5"><MenuIcon size={18} /></button>
        )}
        <nav aria-label="Onde estou" className="flex items-center gap-1.5 min-w-0 text-[13.5px]">
          {trilha.map((t, i) => {
            const ultimo = i === trilha.length - 1;
            return (
              <span key={i} className="flex items-center gap-1.5 min-w-0">
                {i > 0 && <ChevronRight size={13} className="text-gray-600 shrink-0" />}
                {t.to && !ultimo
                  ? <Link to={t.to} className="truncate text-gray-500 hover:text-gray-100">{t.nome}</Link>
                  : <span className={`truncate ${ultimo ? "font-semibold text-gray-100" : "text-gray-500"}`}>{t.nome}</span>}
              </span>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button type="button" onClick={toggleTheme} title={claro ? "Tema escuro" : "Tema claro"} aria-label="Alternar tema" className="b b-icon">
          {claro ? <Moon size={16} /> : <Sun size={16} />}
        </button>
        <Menu alinhar="dir" largura={240} gatilho={
          <button type="button" aria-label="Conta" className="grid place-items-center rounded-full text-[12.5px] font-semibold on-accent brand-grad ml-1" style={{ width: 28, height: 28 }}>
            {inicial}
          </button>
        }>
          <div className="px-2.5 py-2">
            <p className="t-cap">Conectado como</p>
            <p className="t-body truncate">{user?.email ?? "Acesso aberto"}</p>
          </div>
          {user && (<><div className="hair-t my-1" /><ItemMenu icone={LogOut} onClick={signOut}>Sair</ItemMenu></>)}
        </Menu>
      </div>
    </header>
  );
}
