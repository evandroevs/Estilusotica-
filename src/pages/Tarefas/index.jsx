/**
 * Tarefas de todas as empresas.
 *   Quadro — colunas por etapa; arrastar muda a etapa e a ordem.
 *   Lista  — agrupada por prazo (atrasadas, hoje, semana…), com as concluídas no fim.
 */
import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, CalendarDays, Check, ChevronDown, Columns3, List, Lock, Plus } from "lucide-react";
import { useEmpresas, useSalvarTarefa, useTarefas } from "../../hooks/usePlataforma";
import { daqui, dataCurta, hoje } from "../../lib/plataforma/datas";
import { Cabecalho, FiltroEmpresa, NomeEmpresa, Segmentado, Vazio } from "../../components/plataforma/ui";
import { FolhaTarefa } from "../../components/plataforma/tarefas";
import { atrasada, comEtapa, etapa, ETAPAS, ordemEntre, tarefaNova } from "../../lib/plataforma/tarefas";

const VISOES = [{ id: "quadro", nome: "Quadro", icone: Columns3 }, { id: "lista", nome: "Lista", icone: List }];
const porOrdem = (a, b) => (a.ordem ?? 0) - (b.ordem ?? 0);

function Pessoa({ nome }) {
  if (!nome) return null;
  const ini = nome.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return (
    <span title={nome} className="grid place-items-center rounded-full shrink-0 text-[10px] font-semibold text-gray-400" style={{ width: 22, height: 22, background: "var(--fill)" }}>
      {ini}
    </span>
  );
}

function Prazo({ t }) {
  if (!t.prazo) return null;
  const atras = atrasada(t);
  return (
    <span className="inline-flex items-center gap-1 t-cap whitespace-nowrap" style={atras ? { color: "#D70015", fontWeight: 600 } : undefined}>
      {atras ? <AlertTriangle size={12} /> : <CalendarDays size={12} />}{dataCurta(t.prazo)}
    </span>
  );
}

/* ─── Quadro ────────────────────────────────────────────────────── */

function Cartao({ t, empresa, mostrarEmpresa, podeMover, onAbrir, onPegar, onSoltar, sumido }) {
  return (
    <div data-cartao={t.id} draggable={podeMover}
      onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", t.id); onPegar(t.id); }}
      onDragEnd={onSoltar}
      onClick={() => onAbrir(t)} onKeyDown={(e) => { if (e.key === "Enter") onAbrir(t); }} role="button" tabIndex={0}
      className="surface px-3.5 py-3 transition-[opacity,box-shadow,transform] hover:-translate-y-px"
      style={{ borderRadius: 14, cursor: podeMover ? "grab" : "pointer", opacity: sumido ? 0.35 : 1 }}>
      <p className="t-body leading-snug" style={{ fontWeight: 550, ...(t.status === "feito" ? { color: "rgb(var(--c-gray-500))" } : {}) }}>{t.titulo}</p>
      {mostrarEmpresa && <NomeEmpresa empresa={empresa} className="t-cap mt-1.5" />}
      {(t.prazo || t.responsavel || !t.visivel_cliente) && (
        <div className="flex items-center gap-2 mt-2.5">
          <Prazo t={t} />
          {!t.visivel_cliente && <span title="Só a agência vê" className="inline-flex items-center gap-1 t-cap"><Lock size={11} />Interna</span>}
          <span className="ml-auto"><Pessoa nome={t.responsavel} /></span>
        </div>
      )}
    </div>
  );
}

function Quadro({ tarefas, porId, filtro, podeEditar, onAbrir, onNova }) {
  const salvar = useSalvarTarefa();
  const [pego, setPego] = useState(null);
  const [alvo, setAlvo] = useState(null); // { coluna, indice }
  const refs = useRef({});

  function sobre(e, coluna) {
    if (!pego) return;
    e.preventDefault();
    const cartoes = [...(refs.current[coluna]?.querySelectorAll("[data-cartao]") ?? [])].filter((c) => c.dataset.cartao !== pego);
    let indice = cartoes.length;
    for (let i = 0; i < cartoes.length; i++) {
      const r = cartoes[i].getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) { indice = i; break; }
    }
    if (alvo?.coluna !== coluna || alvo?.indice !== indice) setAlvo({ coluna, indice });
  }

  function soltar(e, coluna) {
    e.preventDefault();
    const t = tarefas.find((x) => x.id === pego);
    const destino = alvo?.coluna === coluna ? alvo.indice : null;
    setPego(null); setAlvo(null);
    if (!t) return;
    const lista = tarefas.filter((x) => x.status === coluna && x.id !== t.id).sort(porOrdem);
    const i = destino ?? lista.length;
    const ordem = ordemEntre(lista[i - 1]?.ordem, lista[i]?.ordem);
    if (t.status === coluna && t.ordem === ordem) return;
    salvar.mutate({ ...comEtapa(t, coluna), ordem });
  }

  return (
    <div className="grid grid-flow-col auto-cols-[minmax(264px,1fr)] gap-4 overflow-x-auto pb-4 -mx-1 px-1 items-start">
      {ETAPAS.map((col) => {
        const lista = tarefas.filter((t) => t.status === col.id).sort(porOrdem);
        const ativo = alvo?.coluna === col.id;
        return (
          <section key={col.id} aria-label={col.nome} ref={(el) => { refs.current[col.id] = el; }}
            onDragOver={(e) => sobre(e, col.id)} onDrop={(e) => soltar(e, col.id)}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAlvo((a) => (a?.coluna === col.id ? null : a)); }}
            className="rounded-[18px] p-2 transition-colors min-h-[180px]"
            style={{ background: ativo ? "rgb(var(--c-accent) / 0.07)" : "rgb(var(--c-gray-100) / 0.035)" }}>
            <header className="flex items-center gap-2 px-2 pt-1.5 pb-2.5">
              <span className="rounded-full" style={{ width: 8, height: 8, background: col.cor }} />
              <h3 className="text-[13.5px] font-semibold text-gray-100">{col.nome}</h3>
              <span className="t-sub t-num">{lista.length}</span>
              {podeEditar && (
                <button type="button" className="b b-icon ml-auto" style={{ width: 26, height: 26 }} aria-label={`Nova tarefa em ${col.nome}`} title="Nova tarefa" onClick={() => onNova(col.id)}>
                  <Plus size={15} />
                </button>
              )}
            </header>
            <div className="flex flex-col gap-2">
              {lista.map((t, i) => (
                <div key={t.id}>
                  {ativo && alvo.indice === i && pego !== t.id && <div className="h-0.5 rounded-full mb-2 mx-1" style={{ background: "rgb(var(--c-accent))" }} />}
                  <Cartao t={t} empresa={porId[t.workspace_id]} mostrarEmpresa={!filtro} podeMover={porId[t.workspace_id]?.papel !== "cliente"}
                    onAbrir={onAbrir} onPegar={setPego} onSoltar={() => { setPego(null); setAlvo(null); }} sumido={pego === t.id} />
                </div>
              ))}
              {ativo && alvo.indice >= lista.filter((t) => t.id !== pego).length && <div className="h-0.5 rounded-full mx-1" style={{ background: "rgb(var(--c-accent))" }} />}
              {!lista.length && !ativo && <p className="t-cap text-center py-6">Nada aqui</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* ─── Lista ─────────────────────────────────────────────────────── */

function grupoDe(t) {
  const h = hoje();
  if (!t.prazo) return "Sem prazo";
  if (t.prazo < h) return "Atrasadas";
  if (t.prazo === h) return "Hoje";
  if (t.prazo === daqui(1)) return "Amanhã";
  if (t.prazo <= daqui(7)) return "Próximos 7 dias";
  return "Depois";
}
const ORDEM_GRUPOS = ["Atrasadas", "Hoje", "Amanhã", "Próximos 7 dias", "Depois", "Sem prazo"];

function Linha({ t, empresa, mostrarEmpresa, onAbrir }) {
  const salvar = useSalvarTarefa();
  const feita = t.status === "feito";
  const leitura = empresa?.papel === "cliente";
  const et = etapa(t.status);
  return (
    <div className="row flex items-center gap-3 pl-5 pr-6 py-3">
      <button type="button" disabled={leitura} aria-label={feita ? `Reabrir: ${t.titulo}` : `Concluir: ${t.titulo}`} title={feita ? "Reabrir" : "Marcar como concluída"}
        onClick={() => salvar.mutate(comEtapa(t, feita ? "fazer" : "feito"))}
        className="group grid place-items-center rounded-full shrink-0 transition-colors"
        style={{ width: 22, height: 22, border: feita ? "none" : "1.5px solid rgb(var(--c-gray-700))", background: feita ? "#30A46C" : "transparent" }}>
        <Check size={13} strokeWidth={3} className={feita ? "" : "opacity-0 group-hover:opacity-100"} style={{ color: feita ? "#fff" : "#30A46C" }} />
      </button>
      <button type="button" className="flex-1 min-w-0 text-left" onClick={() => onAbrir(t)}>
        <span className="block t-body truncate" style={feita ? { color: "rgb(var(--c-gray-500))", textDecoration: "line-through" } : undefined}>{t.titulo}</span>
        <span className="flex items-center gap-2.5 mt-0.5">
          {mostrarEmpresa && <NomeEmpresa empresa={empresa} className="t-cap" />}
          {!t.visivel_cliente && <span className="inline-flex items-center gap-1 t-cap"><Lock size={11} />Interna</span>}
        </span>
      </button>
      {!feita && <span className="chip hidden sm:inline-flex"><span className="rounded-full" style={{ width: 6, height: 6, background: et.cor }} />{et.nome}</span>}
      <span className="hidden sm:block"><Pessoa nome={t.responsavel} /></span>
      <span className="w-[92px] text-right"><Prazo t={t} /></span>
    </div>
  );
}

function Lista({ tarefas, porId, filtro, onAbrir }) {
  const [verFeitas, setVerFeitas] = useState(false);
  const abertas = tarefas.filter((t) => t.status !== "feito");
  const feitas = tarefas.filter((t) => t.status === "feito").sort((a, b) => (b.concluida_em ?? "").localeCompare(a.concluida_em ?? ""));
  const grupos = ORDEM_GRUPOS.map((g) => ({
    nome: g,
    itens: abertas.filter((t) => grupoDe(t) === g).sort((a, b) => (a.prazo ?? "9").localeCompare(b.prazo ?? "9") || porOrdem(a, b)),
  })).filter((g) => g.itens.length);

  if (!tarefas.length) return <div className="surface"><Vazio titulo="Nenhuma tarefa ainda" texto="Crie a primeira para começar a organizar o que falta fazer." /></div>;

  return (
    <div className="space-y-7 max-w-[860px]">
      {!grupos.length && <div className="surface"><Vazio icone={Check} titulo="Tudo concluído" texto="Não há tarefas abertas." /></div>}
      {grupos.map((g) => (
        <section key={g.nome}>
          <h2 className="flex items-baseline gap-2 px-1 mb-2.5">
            <span className="t-title" style={g.nome === "Atrasadas" ? { color: "#D70015" } : undefined}>{g.nome}</span>
            <span className="t-sub t-num">{g.itens.length}</span>
          </h2>
          <div className="surface overflow-hidden [&>*+*]:border-t [&>*+*]:border-[color:var(--hairline)]">
            {g.itens.map((t) => <Linha key={t.id} t={t} empresa={porId[t.workspace_id]} mostrarEmpresa={!filtro} onAbrir={onAbrir} />)}
          </div>
        </section>
      ))}
      {feitas.length > 0 && (
        <section>
          <button type="button" className="flex items-center gap-1.5 px-1 mb-2.5 t-sub font-semibold hover:text-gray-100" aria-expanded={verFeitas} onClick={() => setVerFeitas((v) => !v)}>
            <ChevronDown size={14} className={`transition-transform ${verFeitas ? "" : "-rotate-90"}`} />Concluídas <span className="t-num font-normal">{feitas.length}</span>
          </button>
          {verFeitas && (
            <div className="surface overflow-hidden [&>*+*]:border-t [&>*+*]:border-[color:var(--hairline)]">
              {feitas.map((t) => <Linha key={t.id} t={t} empresa={porId[t.workspace_id]} mostrarEmpresa={!filtro} onAbrir={onAbrir} />)}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/* ─── Página ────────────────────────────────────────────────────── */

export default function Tarefas() {
  const { empresas, porId, soCliente } = useEmpresas();
  const { linhas, isLoading } = useTarefas();
  const [params, setParams] = useSearchParams();
  const [visao, setVisao] = useState(() => localStorage.getItem("tarefas-visao") || "quadro");
  const [aberta, setAberta] = useState(null);

  const filtro = porId[params.get("empresa")] ? params.get("empresa") : "";
  const tarefas = useMemo(() => linhas.filter((t) => porId[t.workspace_id] && (!filtro || t.workspace_id === filtro)), [linhas, porId, filtro]);
  const editaveis = empresas.filter((e) => e.papel !== "cliente");
  const abertas = tarefas.filter((t) => t.status !== "feito");
  const atrasadas = abertas.filter(atrasada).length;

  const trocarVisao = (v) => { setVisao(v); localStorage.setItem("tarefas-visao", v); };
  const nova = (status = "fazer") => setAberta(tarefaNova(filtro && porId[filtro]?.papel !== "cliente" ? filtro : editaveis[0]?.id, status));

  return (
    <div className={visao === "quadro" ? "" : "max-w-[1180px] mx-auto"}>
      <Cabecalho titulo="Tarefas"
        sub={isLoading ? "Carregando…" : `${abertas.length} ${abertas.length === 1 ? "aberta" : "abertas"}${atrasadas ? `, ${atrasadas} ${atrasadas === 1 ? "atrasada" : "atrasadas"}` : ""}`}>
        {!soCliente && empresas.length > 1 && <FiltroEmpresa empresas={empresas} valor={filtro} onChange={(id) => setParams(id ? { empresa: id } : {})} />}
        <Segmentado opcoes={VISOES} valor={visao} onChange={trocarVisao} rotulo="Modo de ver" />
        {editaveis.length > 0 && <button type="button" className="b b-primary" onClick={() => nova()}><Plus size={16} />Nova tarefa</button>}
      </Cabecalho>

      {!empresas.length && !isLoading
        ? <div className="surface"><Vazio titulo="Cadastre uma empresa primeiro" texto="As tarefas ficam ligadas a uma empresa." /></div>
        : visao === "quadro"
          ? <Quadro tarefas={tarefas} porId={porId} filtro={filtro} podeEditar={editaveis.length > 0} onAbrir={setAberta} onNova={nova} />
          : <Lista tarefas={tarefas} porId={porId} filtro={filtro} onAbrir={setAberta} />}

      {aberta && <FolhaTarefa tarefa={aberta} empresas={aberta.id ? empresas : editaveis} onFechar={() => setAberta(null)} />}
    </div>
  );
}
