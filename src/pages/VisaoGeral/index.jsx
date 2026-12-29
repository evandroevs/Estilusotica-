/**
 * Visão geral da agência: todas as empresas numa tela.
 * Números do mês (investimento e mensagens), o que está pendente e as
 * próximas reuniões. Clicar numa empresa abre o painel dela.
 */
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueries } from "@tanstack/react-query";
import { AlertTriangle, CalendarDays, Check, ChevronRight, ListTodo, Plus, Video } from "lucide-react";
import {
  useAbrirEmpresa, useConexoesEmpresa, useDiarioEmpresa, useEmpresas, useReunioes, useSalvarTarefa, useTarefas,
} from "../../hooks/usePlataforma";
import { corHex, ehLocal, totaisEmpresa } from "../../lib/plataforma/empresas";
import { daqui, dataCurta, dataLonga, deISO, hoje, inicioDoMes, inteiro, partes, reais } from "../../lib/plataforma/datas";
import { Cabecalho, Marca, NomeEmpresa, Tendencia, Vazio } from "../../components/plataforma/ui";
import { FolhaTarefa } from "../../components/plataforma/tarefas";
import { atrasada, comEtapa, tarefaNova } from "../../lib/plataforma/tarefas";
import { FolhaReuniao } from "../../components/plataforma/reunioes";
import { ehLink, proximas, reuniaoNova } from "../../lib/plataforma/reunioes";

const MES_CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function Numero({ rotulo, valor, nota, alerta }) {
  return (
    <div className="px-6 py-5 min-w-0">
      <p className="t-sub">{rotulo}</p>
      <p className="t-figure mt-1.5 truncate">{valor}</p>
      <p className="t-cap mt-1 truncate" style={alerta ? { color: "#D70015", fontWeight: 600 } : undefined}>{nota}</p>
    </div>
  );
}

function Fonte({ nome, estado }) {
  const cor = estado === "ok" ? "#30A46C" : estado === "erro" ? "#F2700F" : "rgb(var(--c-gray-700))";
  const dica = estado === "ok" ? `${nome}: conectada` : estado === "erro" ? `${nome}: precisa reconectar` : `${nome}: não conectada`;
  return (
    <span title={dica} className="inline-flex items-center gap-1.5 t-cap whitespace-nowrap" style={estado === "erro" ? { color: "#B25000", fontWeight: 600 } : undefined}>
      <span className="rounded-full" style={{ width: 6, height: 6, background: cor }} />
      {nome}{estado === "erro" && ": reconectar"}
    </span>
  );
}

const GRADE = "grid items-center gap-x-4 px-6 grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,0.8fr))_108px_minmax(0,1fr)_minmax(0,0.9fr)_20px]";

function LinhaEmpresa({ empresa, totais, carregando, tarefas, reunioes }) {
  const navigate = useNavigate();
  const abrir = useAbrirEmpresa();
  const local = ehLocal(empresa.id);
  const diario = useDiarioEmpresa(empresa.id, daqui(-13), hoje());
  const con = useConexoesEmpresa(empresa.id);

  const abertas = tarefas.filter((t) => t.status !== "feito");
  const atrasadas = abertas.filter(atrasada).length;
  const reuniao = proximas(reunioes)[0];
  const pr = reuniao ? partes(reuniao.inicio) : null;
  const custo = totais?.mensagens ? totais.investimento / totais.mensagens : null;
  const tem = !!totais && totais.anuncios > 0;
  // Sem números: avisa uma vez só (na primeira coluna) e deixa as outras em branco
  const espera = carregando ? <span className="inline-block h-3 w-14 rounded bg-gray-800 animate-pulse" /> : null;
  const semDados = carregando ? espera : <span className="text-gray-600 font-normal">Sem dados</span>;

  function entrar() {
    if (local) navigate("/empresas");
    else { abrir(empresa.id); navigate("/painel"); }
  }

  return (
    <button type="button" onClick={entrar} className={`row w-full text-left py-3.5 ${GRADE}`}>
      <span className="flex items-center gap-3 min-w-0">
        <Marca empresa={empresa} tamanho={34} />
        <span className="min-w-0">
          <span className="block t-body font-semibold truncate">{empresa.nome}</span>
          <span className="flex items-center gap-2.5 mt-0.5">
            {local
              ? <span className="t-cap">Rascunho, ainda sem contas ligadas</span>
              : <>
                  <Fonte nome="Meta" estado={con.data?.meta?.status === "active" ? "ok" : con.data?.meta?.status === "error" ? "erro" : "nada"} />
                  <Fonte nome="Google" estado={con.data?.google?.status === "active" ? "ok" : con.data?.google?.status === "error" ? "erro" : "nada"} />
                </>}
          </span>
        </span>
      </span>

      <span className="hidden lg:block t-body t-num font-semibold">{tem ? reais(totais.investimento) : semDados}</span>
      <span className="hidden lg:block t-body t-num">{tem ? inteiro(totais.mensagens) : espera}</span>
      <span className="hidden lg:block t-body t-num">{custo ? reais(custo, 2) : espera}</span>
      <span className="hidden lg:block">
        {local ? null : <Tendencia valores={(diario.data ?? []).map((d) => d.investimento)} cor={corHex(empresa.cor)} />}
      </span>
      <span className="hidden lg:block t-body min-w-0 truncate">
        {abertas.length ? <>{abertas.length} {abertas.length === 1 ? "aberta" : "abertas"}</> : <span className="text-gray-600">Nenhuma</span>}
        {atrasadas > 0 && <span style={{ color: "#D70015", fontWeight: 600 }}> · {atrasadas} {atrasadas === 1 ? "atrasada" : "atrasadas"}</span>}
      </span>
      <span className="hidden lg:block t-body min-w-0 truncate">
        {pr ? <>{dataCurta(pr.data)}, {pr.hora}</> : <span className="text-gray-600">Nenhuma</span>}
      </span>

      {/* Telas estreitas: só o essencial à direita */}
      <span className="lg:hidden text-right">
        <span className="block t-body t-num font-semibold">{tem ? reais(totais.investimento) : "Sem dados"}</span>
        <span className="block t-cap">{abertas.length} {abertas.length === 1 ? "tarefa" : "tarefas"}{atrasadas > 0 && <span style={{ color: "#D70015" }}> · {atrasadas} atras.</span>}</span>
      </span>
      <ChevronRight size={15} className="hidden lg:block text-gray-600 justify-self-end" />
    </button>
  );
}

export default function VisaoGeral() {
  const { empresas, porId, carregando, soCliente } = useEmpresas();
  const { linhas: tarefas } = useTarefas();
  const { linhas: reunioes } = useReunioes();
  const salvarTarefa = useSalvarTarefa();
  const [tarefa, setTarefa] = useState(null);
  const [reuniao, setReuniao] = useState(null);

  const inicio = inicioDoMes(), fim = hoje();
  const totais = useQueries({
    queries: empresas.map((e) => ({
      queryKey: ["ag", "totais", e.id, inicio, fim],
      queryFn: () => totaisEmpresa(e.id, inicio, fim),
      enabled: !ehLocal(e.id),
      retry: false,
    })),
  });

  const geral = useMemo(() => {
    const t = totais.reduce((s, q) => ({ inv: s.inv + (q.data?.investimento ?? 0), msg: s.msg + (q.data?.mensagens ?? 0) }), { inv: 0, msg: 0 });
    const abertas = tarefas.filter((x) => x.status !== "feito" && porId[x.workspace_id]);
    const semana = proximas(reunioes).filter((r) => porId[r.workspace_id] && partes(r.inicio).data <= daqui(6));
    return { ...t, abertas: abertas.length, atrasadas: abertas.filter(atrasada).length, semana: semana.length };
  }, [totais, tarefas, reunioes, porId]);

  const carregandoNumeros = totais.some((q) => q.isLoading);
  const agora = tarefas
    .filter((t) => t.status !== "feito" && t.prazo && t.prazo <= daqui(1) && porId[t.workspace_id])
    .sort((a, b) => a.prazo.localeCompare(b.prazo));
  const seguintes = proximas(reunioes).filter((r) => porId[r.workspace_id]).slice(0, 5);
  const editaveis = empresas.filter((e) => e.papel !== "cliente");
  const mes = MES_CURTO[deISO(fim).getMonth()];

  return (
    <div className="max-w-[1180px] mx-auto">
      <Cabecalho titulo="Visão geral" sub={dataLonga().replace(/^./, (c) => c.toUpperCase())}>
        {editaveis.length > 0 && <>
          <button type="button" className="b b-soft" onClick={() => setReuniao(reuniaoNova(editaveis[0].id))}><CalendarDays size={15} />Nova reunião</button>
          <button type="button" className="b b-primary" onClick={() => setTarefa(tarefaNova(editaveis[0].id))}><Plus size={16} />Nova tarefa</button>
        </>}
      </Cabecalho>

      {/* Números do mês: uma faixa só, sem caixinhas */}
      <section className="surface grid grid-cols-2 lg:grid-cols-4 overflow-hidden" aria-label="Resumo do mês">
        <Numero rotulo={`Investimento em ${mes}`} valor={carregandoNumeros ? "…" : reais(geral.inv)} nota="Meta Ads, todas as empresas" />
        <div className="hair-l"><Numero rotulo={`Mensagens em ${mes}`} valor={carregandoNumeros ? "…" : inteiro(geral.msg)} nota={geral.msg ? `${reais(geral.inv / geral.msg, 2)} por mensagem` : "Conversas iniciadas"} /></div>
        <div className="hair-t lg:border-t-0 lg:hair-l"><Numero rotulo="Tarefas abertas" valor={inteiro(geral.abertas)} alerta={geral.atrasadas > 0}
          nota={geral.atrasadas ? `${geral.atrasadas} ${geral.atrasadas === 1 ? "atrasada" : "atrasadas"}` : "Nenhuma atrasada"} /></div>
        <div className="hair-t hair-l lg:border-t-0"><Numero rotulo="Reuniões nos próximos 7 dias" valor={inteiro(geral.semana)} nota={seguintes[0] ? `Próxima: ${dataCurta(partes(seguintes[0].inicio).data).toLowerCase()}` : "Nenhuma marcada"} /></div>
      </section>

      {/* Empresas */}
      <section className="mt-9">
        <div className="flex items-center justify-between mb-3 px-1">
          <h2 className="t-title">{soCliente ? "Sua empresa" : "Empresas"}</h2>
          {!soCliente && <Link to="/empresas" className="b b-quiet b-sm">Gerenciar</Link>}
        </div>
        <div className="surface overflow-hidden">
          <div className={`hidden lg:grid py-2.5 hair-b ${GRADE}`}>
            {["Empresa", `Investido em ${mes}`, "Mensagens", "Custo por mensagem", "Últimos 14 dias", "Tarefas", "Próxima reunião", ""].map((c, i) => <span key={i} className="t-cap">{c}</span>)}
          </div>
          {carregando && <div className="px-6 py-6"><div className="h-4 w-48 rounded bg-gray-800 animate-pulse" /></div>}
          {!carregando && !empresas.length && (
            <Vazio titulo="Nenhuma empresa cadastrada" texto="Cadastre a primeira empresa para acompanhar métricas, tarefas e reuniões.">
              <Link to="/empresas?nova=1" className="b b-primary">Nova empresa</Link>
            </Vazio>
          )}
          <div className="[&>*+*]:border-t [&>*+*]:border-[color:var(--hairline)]">
            {empresas.map((e, i) => (
              <LinhaEmpresa key={e.id} empresa={e} totais={totais[i]?.data} carregando={totais[i]?.isLoading}
                tarefas={tarefas.filter((t) => t.workspace_id === e.id)} reunioes={reunioes.filter((r) => r.workspace_id === e.id)} />
            ))}
          </div>
        </div>
      </section>

      <div className="grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-x-6 gap-y-9 mt-9">
        {/* Para resolver agora */}
        <section>
          <div className="flex items-center justify-between mb-3 px-1">
            <h2 className="t-title">Para resolver agora</h2>
            <Link to="/tarefas" className="b b-quiet b-sm">Todas as tarefas</Link>
          </div>
          <div className="surface overflow-hidden [&>*+*]:border-t [&>*+*]:border-[color:var(--hairline)]">
            {agora.map((t) => {
              const atras = atrasada(t);
              return (
                <div key={t.id} className="row flex items-center gap-3 pl-5 pr-6 py-3">
                  <button type="button" aria-label={`Concluir: ${t.titulo}`} title="Marcar como concluída"
                    onClick={() => salvarTarefa.mutate(comEtapa(t, "feito"))}
                    className="group grid place-items-center rounded-full shrink-0 transition-colors hover:border-[#30A46C]"
                    style={{ width: 22, height: 22, border: "1.5px solid rgb(var(--c-gray-700))" }}>
                    <Check size={13} strokeWidth={3} className="opacity-0 group-hover:opacity-100" style={{ color: "#30A46C" }} />
                  </button>
                  <button type="button" className="flex-1 min-w-0 text-left" onClick={() => setTarefa(t)}>
                    <span className="block t-body truncate">{t.titulo}</span>
                    <NomeEmpresa empresa={porId[t.workspace_id]} className="t-cap mt-0.5" />
                  </button>
                  <span className="t-sub whitespace-nowrap inline-flex items-center gap-1" style={atras ? { color: "#D70015", fontWeight: 600 } : undefined}>
                    {atras && <AlertTriangle size={13} />}{atras ? `Atrasada, ${dataCurta(t.prazo).toLowerCase()}` : dataCurta(t.prazo)}
                  </span>
                </div>
              );
            })}
            {!agora.length && <Vazio icone={ListTodo} titulo="Tudo em dia" texto="Nada vence hoje nem amanhã." />}
          </div>
        </section>

        {/* Próximas reuniões */}
        <section>
          <div className="flex items-center justify-between mb-3 px-1">
            <h2 className="t-title">Próximas reuniões</h2>
            <Link to="/agenda" className="b b-quiet b-sm">Agenda</Link>
          </div>
          <div className="surface overflow-hidden [&>*+*]:border-t [&>*+*]:border-[color:var(--hairline)]">
            {seguintes.map((r) => {
              const p = partes(r.inicio), d = deISO(p.data);
              return (
                <div key={r.id} className="row flex items-center gap-3.5 px-5 py-3">
                  <span className="flex flex-col items-center justify-center shrink-0 rounded-[10px] leading-none gap-1" style={{ width: 42, height: 44, background: "var(--fill)" }} aria-hidden>
                    <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: "#D70015" }}>{MES_CURTO[d.getMonth()]}</span>
                    <span className="text-[17px] font-semibold t-num">{d.getDate()}</span>
                  </span>
                  <button type="button" className="flex-1 min-w-0 text-left" onClick={() => setReuniao(r)}>
                    <span className="block t-body truncate">{r.titulo}</span>
                    <span className="flex items-center gap-2 t-cap mt-0.5">
                      <span className="whitespace-nowrap">{dataCurta(p.data)}, {p.hora}</span>
                      <NomeEmpresa empresa={porId[r.workspace_id]} />
                    </span>
                  </button>
                  {ehLink(r.local) && <a href={r.local} target="_blank" rel="noreferrer" className="b b-soft b-sm"><Video size={13} />Entrar</a>}
                </div>
              );
            })}
            {!seguintes.length && <Vazio icone={CalendarDays} titulo="Nenhuma reunião marcada" />}
          </div>
        </section>
      </div>

      {tarefa && <FolhaTarefa tarefa={tarefa} empresas={tarefa.id ? empresas : editaveis} onFechar={() => setTarefa(null)} />}
      {reuniao && <FolhaReuniao reuniao={reuniao} empresas={reuniao.id ? empresas : editaveis} onFechar={() => setReuniao(null)} />}
    </div>
  );
}
