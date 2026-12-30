import { useState, useEffect, useCallback, lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Link, useLocation } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Building2, Loader2 } from "lucide-react";
import { queryClient }     from "./lib/queryClient";
import { AuthProvider, useAuth } from "./context/AuthContext";
import Sidebar            from "./components/layout/Sidebar";
import { PLATAFORMA }     from "./lib/brand";
import TopBar             from "./components/layout/TopBar";
import { ToastProvider }  from "./context/ToastContext";
import { ThemeProvider }  from "./context/ThemeContext";
import { useIsMobile }    from "./hooks/useIsMobile";
import { useEmpresas }    from "./hooks/usePlataforma";
import { importarRascunhos, temRascunhosNoNavegador } from "./lib/plataforma/rascunhos";
import { useToast }       from "./context/ToastContext";
import { Vazio }          from "./components/plataforma/ui";

// Code splitting por rota: cada página vira um chunk próprio — o primeiro
// carregamento baixa só o necessário (React Flow e Recharts só nas páginas que usam).
const VisaoGeral    = lazy(() => import("./pages/VisaoGeral"));
const Tarefas       = lazy(() => import("./pages/Tarefas"));
const Agenda        = lazy(() => import("./pages/Agenda"));
const Mapas         = lazy(() => import("./pages/Mapas"));
const EditorMapa    = lazy(() => import("./pages/Mapas/Editor"));
const Empresas      = lazy(() => import("./pages/Empresas"));
const Dashboard     = lazy(() => import("./pages/Dashboard"));
const TopCreativos  = lazy(() => import("./pages/TopCreativos"));
const Conexoes      = lazy(() => import("./pages/Conexoes"));
const Trackeamento  = lazy(() => import("./pages/Trackeamento"));
const MetaCallback  = lazy(() => import("./pages/MetaCallback"));
const GoogleCallback = lazy(() => import("./pages/GoogleCallback"));
const Login         = lazy(() => import("./pages/Login"));
const GA4Callback   = lazy(() => import("./pages/GA4Callback"));
const NotFound      = lazy(() => import("./pages/NotFound"));

const RequireMetaConnection = lazy(() => import("./components/RequireMetaConnection"));

function PageLoader() {
  return (
    <div className="flex items-center justify-center h-64">
      <Loader2 size={22} className="text-gray-600 animate-spin" />
    </div>
  );
}

// Telas da agência (valem para todas as empresas)
const TELAS_AGENCIA = {
  "/":         "Visão geral",
  "/tarefas":  "Tarefas",
  "/agenda":   "Agenda",
  "/mapas":    "Mapas mentais",
  "/empresas": "Empresas",
};
// Telas de uma empresa (seguem a empresa aberta na barra lateral)
const TELAS_DA_EMPRESA = {
  "/painel":          "Painel",
  "/top-criativos":   "Criativos",
  "/conexoes":        "Conexões",
  "/trackeamento":    "Trackeamento",
  "/meta/callback":   "Conectando…",
  "/google/callback": "Conectando…",
};

/**
 * As telas de métricas leem a empresa ativa. A `key` faz a árvore inteira
 * nascer de novo quando a empresa muda, então nenhum estado da empresa
 * anterior sobra na tela (antes isso era garantido recarregando a página).
 */
function EscopoEmpresa({ empresa, carregando, children }) {
  if (carregando) return <PageLoader />;
  if (!empresa) {
    return (
      <Vazio icone={Building2} titulo="Nenhuma empresa com dados ainda" texto="Cadastre a primeira empresa e conecte as contas de anúncio dela.">
        <Link to="/empresas?nova=1" className="b b-primary">Nova empresa</Link>
      </Vazio>
    );
  }
  return <div key={empresa.id}>{children}</div>;
}

// Leva para a conta (ou para as tabelas) o que ficou salvo só neste navegador (ver lib/plataforma/rascunhos.js).
function ImportadorDeRascunhos({ onFim }) {
  const { session } = useAuth();
  const { addToast } = useToast();
  const usuario = session?.user?.id;
  useEffect(() => {
    if (!usuario) { onFim(); return; }
    importarRascunhos()
      .then((n) => {
        if (!n) return;
        queryClient.invalidateQueries({ queryKey: ["ag"] });
        addToast("O que estava salvo só neste navegador agora está na sua conta.");
      })
      .catch((e) => {
        console.error("Importação dos rascunhos falhou:", e);
        addToast("Não consegui levar os rascunhos para a sua conta. Eles continuam salvos neste navegador.", "error");
      })
      .finally(onFim);
  }, [usuario, addToast, onFim]);
  return null;
}

// ─── AppLayout (só renderizado quando autenticado) ─────────────

function AppLayout() {
  const { pathname } = useLocation();
  const { ativa, carregando } = useEmpresas();
  const isMobile = useIsMobile();

  const [collapsed, setCollapsed] = useState(() =>
    localStorage.getItem("sidebar-collapsed") === "true",
  );
  // No mobile a sidebar vira drawer: sempre expandida por dentro, escondida
  // fora da tela até o usuário abrir pelo botão da TopBar.
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Com rascunhos no navegador, as telas esperam eles subirem para a conta:
  // sem isso abririam vazias (ou "mapa não encontrado") por alguns segundos.
  const [subindo, setSubindo] = useState(temRascunhosNoNavegador);
  const fimDaSubida = useCallback(() => setSubindo(false), []);

  // Com o drawer aberto, trava o scroll do body para não rolar por baixo.
  useEffect(() => {
    if (!isMobile || !drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [isMobile, drawerOpen]);

  const sidebarWidth = isMobile ? 0 : collapsed ? 68 : 256;
  // O editor de mapa mental ocupa a área toda, com a barra dele.
  const telaCheia = /^\/mapas\/.+/.test(pathname);

  const trilha = TELAS_DA_EMPRESA[pathname]
    ? [{ nome: ativa?.nome ?? "Empresa", to: "/painel" }, { nome: TELAS_DA_EMPRESA[pathname] }]
    : [{ nome: TELAS_AGENCIA[pathname] ?? PLATAFORMA }];

  function handleToggle() {
    setCollapsed(prev => {
      const next = !prev;
      localStorage.setItem("sidebar-collapsed", String(next));
      return next;
    });
  }

  const daEmpresa = (el) => <EscopoEmpresa empresa={ativa} carregando={carregando}>{el}</EscopoEmpresa>;

  return (
    <div className="flex min-h-screen bg-gray-950">
      <ImportadorDeRascunhos onFim={fimDaSubida} />
      <Sidebar
        collapsed={isMobile ? false : collapsed}
        onToggle={handleToggle}
        isMobile={isMobile}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      />

      <div
        className="flex flex-col flex-1 min-w-0 transition-[margin] duration-200"
        style={{ marginLeft: sidebarWidth }}
      >
        {!telaCheia && (
          <TopBar
            trilha={trilha}
            sidebarWidth={sidebarWidth}
            isMobile={isMobile}
            onMenuClick={() => setDrawerOpen(true)}
          />
        )}

        <main
          className={telaCheia ? "flex-1 min-h-0" : "flex-1 px-4 md:px-8 pt-6 md:pt-8 pb-16"}
          style={telaCheia ? { height: "100vh" } : { marginTop: 52 }}
        >
          {subindo ? <PageLoader /> : (
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/"               element={<VisaoGeral />} />
              <Route path="/tarefas"        element={<Tarefas />} />
              <Route path="/agenda"         element={<Agenda />} />
              <Route path="/mapas"          element={<Mapas />} />
              <Route path="/mapas/:id"      element={<EditorMapa onMenu={isMobile ? () => setDrawerOpen(true) : null} />} />
              <Route path="/empresas"       element={<Empresas />} />
              <Route path="/painel"         element={daEmpresa(<Dashboard />)} />
              <Route path="/top-criativos"  element={daEmpresa(<RequireMetaConnection><TopCreativos /></RequireMetaConnection>)} />
              <Route path="/conexoes"       element={daEmpresa(<Conexoes />)} />
              <Route path="/trackeamento"   element={daEmpresa(<Trackeamento />)} />
              <Route path="/meta/callback"  element={<MetaCallback />} />
              <Route path="/google/callback" element={<GoogleCallback />} />
              <Route path="*"              element={<NotFound />}     />
            </Routes>
          </Suspense>
          )}
        </main>
      </div>
    </div>
  );
}

// ─── SessionGate — plataforma aberta por padrão ─────────────────
// Hoje o painel abre sem login. Com sessão, as queries rodam sob RLS do
// workspace do usuário; sem sessão, elas voltam o que o RLS liberar para
// o anon.
//
// Para reativar o login obrigatório (SaaS multi-tenant), basta definir
// VITE_REQUIRE_AUTH=1 no .env.local e nas envs da Vercel.
const REQUIRE_AUTH = import.meta.env.VITE_REQUIRE_AUTH === "1";

function SessionGate() {
  const { loading, session } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <Loader2 size={24} className="text-gray-600 animate-spin" />
      </div>
    );
  }

  if (!session && REQUIRE_AUTH) return <Login />;

  return <AppLayout />;
}

// ─── Root ───────────────────────────────────────────────────────

export default function App() {
  return (
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <Suspense fallback={
              <div className="min-h-screen bg-gray-950 flex items-center justify-center">
                <Loader2 size={24} className="text-gray-600 animate-spin" />
              </div>
            }>
              <Routes>
                {/* Callback OAuth do Google (popup) */}
                <Route path="/ga4/callback" element={<GA4Callback />} />
                <Route path="/*" element={<SessionGate />} />
              </Routes>
            </Suspense>
          </ToastProvider>
        </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </BrowserRouter>
  );
}
