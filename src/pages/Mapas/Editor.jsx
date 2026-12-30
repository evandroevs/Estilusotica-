/**
 * Página do editor de mapa mental: carrega o mapa, guarda o histórico de
 * desfazer/refazer, salva sozinha e mostra a barra do topo (título, empresa,
 * favorito, visibilidade para o cliente).
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ChevronDown, ChevronLeft, ClipboardList, Eye, EyeOff, Loader2, Menu as MenuIcon, MoreHorizontal, Star, Trash2 } from "lucide-react";
import { useEmpresas, useMapa, useRemoverMapa, useSalvarMapa } from "../../hooks/usePlataforma";
import { useToast } from "../../context/ToastContext";
import { normalizar, paraLista, resumir } from "../../lib/mapa/modelo.js";
import { ItemMenu, Menu, NomeEmpresa, Vazio } from "../../components/plataforma/ui";
import Quadro from "./Quadro";

const HISTORICO_MAX = 200;

// Rede de segurança: a mudança que ainda não chegou ao banco fica também neste
// navegador. Se a aba fechar antes de o salvamento terminar, ela é recuperada
// na próxima vez que o mapa abrir aqui.
const chavePendente = (id) => `evs:pendente:mapa:${id}`;
function lerPendente(mapa) {
  try {
    const p = JSON.parse(localStorage.getItem(chavePendente(mapa.id)) || "null");
    if (!p?.linha?.doc) return null;
    // Vale se o mapa salvo ainda é o mesmo de quando a mudança foi feita, ou se a mudança é mais nova que ele.
    const maisNova = Date.parse(p.quando) > (Date.parse(mapa.updated_at || "") || 0);
    return p.base === (mapa.updated_at ?? null) || maisNova ? p.linha : null;
  } catch {
    return null; // cópia ilegível: ignora
  }
}
function guardarPendente(id, base, linha) {
  try {
    localStorage.setItem(chavePendente(id), JSON.stringify({ quando: new Date().toISOString(), base: base ?? null, linha }));
  } catch { /* navegador sem espaço: segue sem a rede de segurança */ }
}
function soltarPendente(id) {
  try { localStorage.removeItem(chavePendente(id)); } catch { /* nada a fazer */ }
}

function Carregado({ mapa, onMenu }) {
  const navigate = useNavigate();
  const { empresas, porId } = useEmpresas();
  const salvar = useSalvarMapa();
  const remover = useRemoverMapa();
  const { addToast } = useToast();

  const [recuperado] = useState(() => lerPendente(mapa)); // mudança que não chegou a ser salva da última vez
  const inicial = recuperado ?? mapa;
  const [doc, setDoc] = useState(() => normalizar(inicial.doc));
  const [meta, setMeta] = useState({ titulo: inicial.titulo ?? "", workspace_id: inicial.workspace_id ?? null, favorito: !!inicial.favorito, visivel_cliente: !!inicial.visivel_cliente });
  const [estado, setEstado] = useState(recuperado ? "pendente" : "salvo"); // salvo | pendente | salvando | erro
  const [pilhas, setPilhas] = useState({ desfazer: 0, refazer: 0 }); // tamanhos do histórico, para habilitar os botões

  const docRef = useRef(doc), metaRef = useRef(meta), hist = useRef({ passado: [], futuro: [] });
  const relogio = useRef(null), pendente = useRef(!!recuperado), apagado = useRef(false), gravarRef = useRef(null);
  const base = useRef(mapa.updated_at ?? null); // carimbo do mapa salvo sobre o qual as mudanças estão sendo feitas
  const linhaAtual = useCallback(() => ({
    id: mapa.id, ...metaRef.current, titulo: metaRef.current.titulo.trim() || "Sem título", doc: docRef.current, resumo: resumir(docRef.current),
  }), [mapa.id]);
  const contar = useCallback(() => setPilhas({ desfazer: hist.current.passado.length, refazer: hist.current.futuro.length }), []);

  const empresa = meta.workspace_id ? porId[meta.workspace_id] : null;
  const leitura = empresa?.papel === "cliente";

  const gravar = useCallback(async () => {
    clearTimeout(relogio.current);
    if (!pendente.current || apagado.current) return;
    pendente.current = false;
    setEstado("salvando");
    try {
      const salvo = await salvar.mutateAsync(linhaAtual());
      if (salvo?.updated_at) base.current = salvo.updated_at;
      if (!pendente.current && !apagado.current) soltarPendente(mapa.id);
      setEstado(pendente.current ? "pendente" : "salvo");
    } catch {
      pendente.current = true;
      setEstado("erro");
      relogio.current = setTimeout(() => gravarRef.current?.(), 5000);
    }
  }, [mapa.id, salvar, linhaAtual]);
  useLayoutEffect(() => { gravarRef.current = gravar; }, [gravar]);

  const marcar = useCallback(() => {
    pendente.current = true;
    guardarPendente(mapa.id, base.current, linhaAtual());
    setEstado((e) => (e === "salvando" ? e : "pendente"));
    clearTimeout(relogio.current);
    relogio.current = setTimeout(() => gravarRef.current?.(), 800);
  }, [mapa.id, linhaAtual]);

  // Ao sair da página, fechar a aba ou trocar de aba, grava o que estiver pendente.
  useEffect(() => {
    const aoSair = () => { gravarRef.current?.(); };
    const aoEsconder = () => { if (document.visibilityState === "hidden") gravarRef.current?.(); };
    window.addEventListener("beforeunload", aoSair);
    document.addEventListener("visibilitychange", aoEsconder);
    return () => {
      window.removeEventListener("beforeunload", aoSair);
      document.removeEventListener("visibilitychange", aoEsconder);
      gravarRef.current?.();
    };
  }, []);

  // Abriu com uma mudança recuperada (já nasce como pendente): salva e avisa.
  useEffect(() => {
    if (!recuperado) return;
    relogio.current = setTimeout(() => gravarRef.current?.(), 800);
    addToast("Recuperei a última mudança deste mapa, que ainda não tinha sido salva.");
  }, [recuperado, addToast]);

  const aplicar = useCallback((novo, op = {}) => {
    const h = hist.current;
    if (!op.fundir) {
      h.passado.push(docRef.current);
      if (h.passado.length > HISTORICO_MAX) h.passado.shift();
    }
    h.futuro = [];
    docRef.current = novo;
    setDoc(novo);
    marcar();
    contar();
  }, [marcar, contar]);

  const descartarUltimo = useCallback(() => {
    const ant = hist.current.passado.pop();
    if (ant) { docRef.current = ant; setDoc(ant); marcar(); contar(); }
    return docRef.current;
  }, [marcar, contar]);

  const desfazer = useCallback(() => {
    const h = hist.current, ant = h.passado.pop();
    if (!ant) return;
    h.futuro.push(docRef.current);
    docRef.current = ant; setDoc(ant); marcar(); contar();
  }, [marcar, contar]);
  const refazer = useCallback(() => {
    const h = hist.current, prox = h.futuro.pop();
    if (!prox) return;
    h.passado.push(docRef.current);
    docRef.current = prox; setDoc(prox); marcar(); contar();
  }, [marcar, contar]);

  const mudarMeta = (patch) => { metaRef.current = { ...metaRef.current, ...patch }; setMeta(metaRef.current); marcar(); };

  function apagar() {
    if (!window.confirm(`Apagar o mapa "${meta.titulo || "Sem título"}"? Isso não pode ser desfeito.`)) return;
    apagado.current = true;
    clearTimeout(relogio.current);
    soltarPendente(mapa.id);
    remover.mutate(mapa.id);
    navigate("/mapas");
  }
  function copiarTudo() {
    const texto = docRef.current.raizes.map((r) => paraLista(docRef.current, r)).join("\n\n");
    navigator.clipboard?.writeText(texto).then(() => addToast("Mapa copiado como lista."), () => addToast("Não deu para copiar.", "error"));
  }

  const rotuloEstado = { salvo: "Salvo", pendente: "Salvando…", salvando: "Salvando…", erro: "Sem conexão, tentando salvar de novo" }[estado];

  return (
    <div className="flex flex-col h-full min-h-0">
      <header className="glass relative z-20 flex items-center gap-1.5 shrink-0 pl-2 pr-3 md:pl-3 md:pr-4" style={{ height: 52, borderBottom: "1px solid var(--chrome-border)" }}>
        {onMenu && <button type="button" className="b b-icon" onClick={onMenu} aria-label="Abrir menu"><MenuIcon size={18} /></button>}
        <Link to="/mapas" className="b b-quiet b-sm" style={{ paddingLeft: 4 }}><ChevronLeft size={16} />Mapas</Link>
        <span className="h-5 w-px mx-1" style={{ background: "var(--hairline)" }} />
        <input value={meta.titulo} onChange={(e) => mudarMeta({ titulo: e.target.value })} readOnly={leitura} aria-label="Título do mapa" placeholder="Sem título" spellCheck={false}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur(); }}
          className="min-w-0 rounded-lg px-2 h-8 text-[15px] font-semibold tracking-tight outline-none transition-colors hover:bg-[var(--fill)] focus:bg-[var(--fill)]"
          style={{ width: `${Math.min(46, Math.max(9, meta.titulo.length + 2))}ch`, background: "transparent", border: "none", color: "rgb(var(--c-gray-100))" }} />
        {!leitura && (
          <button type="button" className="b b-icon" onClick={() => mudarMeta({ favorito: !meta.favorito })} aria-pressed={meta.favorito} aria-label="Favorito" title={meta.favorito ? "Tirar dos favoritos" : "Marcar como favorito"}>
            <Star size={16} fill={meta.favorito ? "#F5B400" : "none"} color={meta.favorito ? "#F5B400" : "currentColor"} />
          </button>
        )}

        <span className="ml-auto t-cap hidden sm:inline-flex items-center gap-1.5 mr-1" role="status" style={estado === "erro" ? { color: "#D70015" } : undefined}>
          {(estado === "salvando" || estado === "pendente") && <Loader2 size={12} className="animate-spin" />}{rotuloEstado}
        </span>

        {!leitura && (
          <Menu alinhar="dir" largura={250} gatilho={
            <button type="button" className="b b-soft b-sm" aria-haspopup="menu">
              {empresa ? <NomeEmpresa empresa={empresa} /> : "Sem empresa"}<ChevronDown size={13} className="opacity-60" />
            </button>
          }>
            <p className="t-cap px-2.5 pt-1.5 pb-1">Este mapa é de</p>
            <ItemMenu onClick={() => mudarMeta({ workspace_id: null, visivel_cliente: false })} marcado={!meta.workspace_id}>Sem empresa (só a agência)</ItemMenu>
            {empresas.filter((e) => e.papel !== "cliente").map((e) => (
              <ItemMenu key={e.id} onClick={() => mudarMeta({ workspace_id: e.id })} marcado={meta.workspace_id === e.id}><NomeEmpresa empresa={e} /></ItemMenu>
            ))}
          </Menu>
        )}
        {!leitura && (
          <Menu alinhar="dir" largura={270} gatilho={<button type="button" className="b b-icon" aria-label="Mais opções"><MoreHorizontal size={18} /></button>}>
            <ItemMenu icone={ClipboardList} onClick={copiarTudo}>Copiar o mapa como lista</ItemMenu>
            {meta.workspace_id && (
              <ItemMenu icone={meta.visivel_cliente ? EyeOff : Eye} onClick={() => mudarMeta({ visivel_cliente: !meta.visivel_cliente })}>
                {meta.visivel_cliente ? "Esconder do cliente" : "Mostrar para o cliente"}
              </ItemMenu>
            )}
            <div className="hair-t my-1" />
            <ItemMenu icone={Trash2} perigo onClick={apagar}>Apagar o mapa</ItemMenu>
          </Menu>
        )}
      </header>

      <div className="flex-1 min-h-0">
        <Quadro doc={doc} aplicar={aplicar} descartarUltimo={descartarUltimo} desfazer={desfazer} refazer={refazer}
          podeDesfazer={pilhas.desfazer > 0} podeRefazer={pilhas.refazer > 0} mapaId={mapa.id} leitura={leitura} />
      </div>
    </div>
  );
}

export default function EditorMapa({ onMenu }) {
  const { id } = useParams();
  const { data: mapa, isLoading, isError } = useMapa(id);

  if (isLoading) return <div className="h-full grid place-items-center"><Loader2 size={22} className="text-gray-600 animate-spin" /></div>;
  if (isError || !mapa) {
    return (
      <div className="h-full grid place-items-center">
        <Vazio titulo="Mapa não encontrado" texto="Ele pode ter sido apagado ou você não tem acesso a ele.">
          <Link to="/mapas" className="b b-primary">Voltar para os mapas</Link>
        </Vazio>
      </div>
    );
  }
  return <Carregado key={mapa.id} mapa={mapa} onMenu={onMenu} />;
}
