/**
 * Agenda da agência: calendário do mês com as reuniões de todas as empresas
 * e os prazos das tarefas, mais a lista das próximas reuniões.
 */
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Square, Video } from "lucide-react";
import { useEmpresas, useReunioes, useTarefas } from "../../hooks/usePlataforma";
import { corHex } from "../../lib/plataforma/empresas";
import { dataCurta, hoje, iso, mesAno, partes } from "../../lib/plataforma/datas";
import { Cabecalho, FiltroEmpresa, NomeEmpresa, Vazio } from "../../components/plataforma/ui";
import { FolhaReuniao } from "../../components/plataforma/reunioes";
import { ehLink, proximas, reuniaoNova } from "../../lib/plataforma/reunioes";
import { FolhaTarefa } from "../../components/plataforma/tarefas";

const DIAS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const MAX_POR_DIA = 3;

export default function Agenda() {
  const { empresas, porId, soCliente } = useEmpresas();
  const { linhas: todasReunioes } = useReunioes();
  const { linhas: todasTarefas } = useTarefas();
  const [params, setParams] = useSearchParams();
  const [mes, setMes] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [reuniao, setReuniao] = useState(null);
  const [tarefa, setTarefa] = useState(null);

  const filtro = porId[params.get("empresa")] ? params.get("empresa") : "";
  const vale = (x) => porId[x.workspace_id] && (!filtro || x.workspace_id === filtro);
  const reunioes = useMemo(() => todasReunioes.filter(vale), [todasReunioes, porId, filtro]); // eslint-disable-line react-hooks/exhaustive-deps
  const tarefas = useMemo(() => todasTarefas.filter((t) => vale(t) && t.prazo && t.status !== "feito"), [todasTarefas, porId, filtro]); // eslint-disable-line react-hooks/exhaustive-deps
  const editaveis = empresas.filter((e) => e.papel !== "cliente");
  const padrao = filtro && porId[filtro]?.papel !== "cliente" ? filtro : editaveis[0]?.id;

  // Grade do mês começando na segunda
  const dias = useMemo(() => {
    const recuo = (mes.getDay() + 6) % 7;
    const ultimo = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    const total = Math.ceil((recuo + ultimo) / 7) * 7;
    return Array.from({ length: total }, (_, i) => new Date(mes.getFullYear(), mes.getMonth(), 1 - recuo + i));
  }, [mes]);

  const porDia = useMemo(() => {
    const m = {};
    for (const r of reunioes) (m[partes(r.inicio).data] ??= { reunioes: [], tarefas: [] }).reunioes.push(r);
    for (const t of tarefas) (m[t.prazo] ??= { reunioes: [], tarefas: [] }).tarefas.push(t);
    for (const d of Object.values(m)) d.reunioes.sort((a, b) => a.inicio.localeCompare(b.inicio));
    return m;
  }, [reunioes, tarefas]);

  const seguintes = proximas(reunioes).slice(0, 12);
  const h = hoje();
  const ir = (n) => setMes((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  const esteMes = () => { const d = new Date(); setMes(new Date(d.getFullYear(), d.getMonth(), 1)); };

  return (
    <div className="max-w-[1280px] mx-auto">
      <Cabecalho titulo="Agenda" sub={`${seguintes.length ? `${seguintes.length} ${seguintes.length === 1 ? "reunião marcada" : "reuniões marcadas"}` : "Nenhuma reunião marcada"}`}>
        {!soCliente && empresas.length > 1 && <FiltroEmpresa empresas={empresas} valor={filtro} onChange={(id) => setParams(id ? { empresa: id } : {})} />}
        {editaveis.length > 0 && <button type="button" className="b b-primary" onClick={() => setReuniao(reuniaoNova(padrao))}><Plus size={16} />Nova reunião</button>}
      </Cabecalho>

      <div className="grid xl:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
        <section className="surface overflow-hidden" aria-label="Calendário">
          <header className="flex items-center justify-between gap-3 px-5 py-3.5">
            <h2 className="t-title">{mesAno(mes)}</h2>
            <div className="flex items-center gap-1">
              <button type="button" className="b b-soft b-sm mr-1" onClick={esteMes}>Hoje</button>
              <button type="button" className="b b-icon" aria-label="Mês anterior" onClick={() => ir(-1)}><ChevronLeft size={17} /></button>
              <button type="button" className="b b-icon" aria-label="Próximo mês" onClick={() => ir(1)}><ChevronRight size={17} /></button>
            </div>
          </header>

          <div className="grid grid-cols-7 hair-t hair-b" aria-hidden>
            {DIAS.map((d, i) => <span key={d} className="t-cap px-2.5 py-2" style={i > 4 ? { opacity: 0.7 } : undefined}>{d}</span>)}
          </div>

          <div className="grid grid-cols-7">
            {dias.map((d, i) => {
              const k = iso(d), fora = d.getMonth() !== mes.getMonth(), ehHoje = k === h;
              const itens = porDia[k] ?? { reunioes: [], tarefas: [] };
              const todos = [...itens.reunioes.map((r) => ({ r })), ...itens.tarefas.map((t) => ({ t }))];
              const visiveis = todos.slice(0, MAX_POR_DIA), resto = todos.length - visiveis.length;
              return (
                <div key={k} className="group relative min-h-[76px] md:min-h-[112px] p-1.5 flex flex-col gap-1 min-w-0"
                  style={{ borderRight: (i + 1) % 7 ? "1px solid var(--hairline)" : undefined, borderBottom: i < dias.length - 7 ? "1px solid var(--hairline)" : undefined, background: fora ? "rgb(var(--c-gray-100) / 0.022)" : undefined }}>
                  <div className="flex items-center justify-between">
                    <span className="grid place-items-center rounded-full t-num text-[12.5px]"
                      style={{ width: 24, height: 24, ...(ehHoje ? { background: "rgb(var(--c-accent))", color: "#fff", fontWeight: 600 } : { color: fora ? "rgb(var(--c-gray-600))" : "rgb(var(--c-gray-100))" }) }}>
                      {d.getDate()}
                    </span>
                    {padrao && (
                      <button type="button" aria-label={`Marcar reunião em ${d.toLocaleDateString("pt-BR")}`} title="Marcar reunião"
                        className="b b-icon opacity-0 group-hover:opacity-100 focus:opacity-100" style={{ width: 22, height: 22 }} onClick={() => setReuniao(reuniaoNova(padrao, k))}>
                        <Plus size={13} />
                      </button>
                    )}
                  </div>
                  {visiveis.map(({ r, t }) => r ? (
                    <button key={r.id} type="button" title={`${partes(r.inicio).hora} ${r.titulo}`} onClick={() => setReuniao(r)}
                      className="flex items-center gap-1.5 w-full text-left rounded-md px-1.5 h-[22px] min-w-0 transition-opacity hover:opacity-80"
                      style={{ background: `${corHex(porId[r.workspace_id]?.cor)}1C` }}>
                      <span className="rounded-full shrink-0" style={{ width: 6, height: 6, background: corHex(porId[r.workspace_id]?.cor) }} />
                      <span className="hidden md:inline t-num text-[11px] text-gray-400 shrink-0">{partes(r.inicio).hora}</span>
                      <span className="text-[11.5px] font-medium truncate text-gray-100">{r.titulo}</span>
                    </button>
                  ) : (
                    <button key={t.id} type="button" title={`Prazo: ${t.titulo}`} onClick={() => setTarefa(t)}
                      className="flex items-center gap-1.5 w-full text-left px-1.5 h-[20px] min-w-0 text-gray-500 hover:text-gray-100">
                      <Square size={10} className="shrink-0" style={{ color: corHex(porId[t.workspace_id]?.cor) }} />
                      <span className="text-[11.5px] truncate">{t.titulo}</span>
                    </button>
                  ))}
                  {resto > 0 && <span className="t-cap px-1.5" style={{ fontSize: 11 }}>mais {resto}</span>}
                </div>
              );
            })}
          </div>

          <footer className="flex items-center gap-5 px-5 py-3 hair-t t-cap">
            <span className="inline-flex items-center gap-1.5"><span className="rounded-full" style={{ width: 6, height: 6, background: "rgb(var(--c-gray-500))" }} />Reunião</span>
            <span className="inline-flex items-center gap-1.5"><Square size={10} />Prazo de tarefa</span>
          </footer>
        </section>

        <section aria-label="Próximas reuniões">
          <h2 className="t-title px-1 mb-3">Próximas</h2>
          <div className="surface overflow-hidden [&>*+*]:border-t [&>*+*]:border-[color:var(--hairline)]">
            {seguintes.map((r) => {
              const p = partes(r.inicio);
              return (
                <div key={r.id} className="row flex items-start gap-3 px-5 py-3.5">
                  <span className="w-[62px] shrink-0">
                    <span className="block text-[13px] font-semibold text-gray-100">{dataCurta(p.data)}</span>
                    <span className="block t-cap t-num">{p.hora}</span>
                  </span>
                  <button type="button" className="flex-1 min-w-0 text-left" onClick={() => setReuniao(r)}>
                    <span className="block t-body truncate" style={{ fontWeight: 550 }}>{r.titulo}</span>
                    <NomeEmpresa empresa={porId[r.workspace_id]} className="t-cap mt-0.5" />
                    {r.pauta && <span className="block t-cap mt-1 line-clamp-2">{r.pauta}</span>}
                  </button>
                  {ehLink(r.local) && <a href={r.local} target="_blank" rel="noreferrer" className="b b-icon" aria-label="Entrar na chamada" title="Entrar na chamada"><Video size={15} /></a>}
                </div>
              );
            })}
            {!seguintes.length && <Vazio icone={CalendarDays} titulo="Nenhuma reunião marcada" texto="Passe o mouse num dia do calendário e toque no + para marcar." />}
          </div>
        </section>
      </div>

      {reuniao && <FolhaReuniao reuniao={reuniao} empresas={reuniao.id ? empresas : editaveis} onFechar={() => setReuniao(null)} />}
      {tarefa && <FolhaTarefa tarefa={tarefa} empresas={empresas} onFechar={() => setTarefa(null)} />}
    </div>
  );
}
