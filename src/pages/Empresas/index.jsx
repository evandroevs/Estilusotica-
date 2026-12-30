/**
 * Empresas (clientes da agência): cadastro, identidade e fontes de dados.
 * À esquerda a lista; à direita os detalhes da empresa escolhida.
 */
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowUpRight, Check, Facebook, Instagram, KeyRound, Pencil, Plus, Search, Trash2 } from "lucide-react";
import {
  useAbrirEmpresa, useConexoesEmpresa, useEmpresas, useGerenciarEmpresas, useMapas, useModoDados, useReunioes, useTarefas,
} from "../../hooks/usePlataforma";
import { CORES, ehLocal } from "../../lib/plataforma/empresas";
import { dataCurta, diaMes, partes } from "../../lib/plataforma/datas";
import { Cabecalho, Folha, Marca, Vazio } from "../../components/plataforma/ui";
import { atrasada } from "../../lib/plataforma/tarefas";
import { proximas } from "../../lib/plataforma/reunioes";

/* ─── Janela de criar/editar ────────────────────────────────────── */

function FolhaEmpresa({ empresa, onFechar, onCriada }) {
  const { criar, salvar } = useGerenciarEmpresas();
  const modo = useModoDados();
  const nova = !empresa?.id;
  const [e, setE] = useState(() => ({ nome: "", segmento: "", cor: "indigo", observacoes: "", ...empresa }));
  const m = (x) => setE((y) => ({ ...y, ...x }));
  const ocupado = criar.isPending || salvar.isPending;

  async function enviar(ev) {
    ev.preventDefault();
    const nome = e.nome.trim();
    if (!nome) return;
    try {
      if (nova) onCriada?.(await criar.mutateAsync({ nome, segmento: e.segmento.trim(), cor: e.cor }));
      else await salvar.mutateAsync({ id: e.id, nome, segmento: e.segmento.trim(), cor: e.cor, observacoes: e.observacoes });
      onFechar();
    } catch { /* o aviso de erro já aparece pelo gerenciador */ }
  }

  return (
    <Folha titulo={nova ? "Nova empresa" : "Editar empresa"} onFechar={onFechar} largura={480}
      rodape={<>
        <button type="button" className="b b-soft ml-auto" onClick={onFechar}>Cancelar</button>
        <button type="submit" form="form-empresa" className="b b-primary" disabled={!e.nome.trim() || ocupado}>{nova ? "Criar empresa" : "Salvar"}</button>
      </>}>
      <form id="form-empresa" onSubmit={enviar} className="space-y-4">
        <div className="flex items-center gap-3.5">
          <Marca empresa={e.nome ? e : { ...e, nome: "Nova" }} tamanho={52} />
          <label className="flex-1">
            <span className="field-label">Nome</span>
            <input data-foco className="field" style={{ height: 42, fontSize: 15 }} value={e.nome} onChange={(ev) => m({ nome: ev.target.value })} placeholder="Ex.: Clínica Bem Viver" required />
          </label>
        </div>
        <label className="block">
          <span className="field-label">Segmento</span>
          <input className="field" value={e.segmento} onChange={(ev) => m({ segmento: ev.target.value })} placeholder="Ex.: Ótica, clínica, e-commerce" />
        </label>
        <div>
          <span className="field-label">Cor</span>
          <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Cor da empresa">
            {CORES.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={e.cor === c.id} aria-label={c.nome} title={c.nome} onClick={() => m({ cor: c.id })}
                className="grid place-items-center rounded-full transition-transform hover:scale-110"
                style={{ width: 28, height: 28, background: c.hex, boxShadow: e.cor === c.id ? `0 0 0 2px rgb(var(--c-gray-900)), 0 0 0 4px ${c.hex}` : undefined }}>
                {e.cor === c.id && <Check size={14} strokeWidth={3} color="#fff" />}
              </button>
            ))}
          </div>
        </div>
        {!nova && (
          <label className="block">
            <span className="field-label">Anotações internas</span>
            <textarea className="field" rows={3} value={e.observacoes} onChange={(ev) => m({ observacoes: ev.target.value })} placeholder="Contato, combinados, o que a agência cuida" />
          </label>
        )}
        {nova && modo && modo !== "banco" && (
          <p className="t-sub">Por enquanto a empresa nova entra como rascunho{modo === "local" ? " neste navegador" : ""}. Tarefas, agenda e mapas já funcionam; métricas e conexões entram quando o banco for atualizado.</p>
        )}
      </form>
    </Folha>
  );
}

/* ─── Detalhes ──────────────────────────────────────────────────── */

function LinhaFonte({ icone, nome, estado, detalhe, acao }) {
  const cores = { ok: "#30A46C", erro: "#F2700F", nada: "rgb(var(--c-gray-700))", breve: "rgb(var(--c-gray-700))" };
  const rotulos = { ok: "Conectada", erro: "Precisa reconectar", nada: "Não conectada", breve: "Em preparação" };
  return (
    <div className="flex items-center gap-3.5 px-5 py-3.5">
      <span className="grid place-items-center rounded-[10px] shrink-0" style={{ width: 36, height: 36, background: "var(--fill)" }}>{icone}</span>
      <span className="flex-1 min-w-0">
        <span className="block t-body" style={{ fontWeight: 550 }}>{nome}</span>
        <span className="flex items-center gap-1.5 t-cap mt-0.5" style={estado === "erro" ? { color: "#B25000", fontWeight: 600 } : undefined}>
          <span className="rounded-full shrink-0" style={{ width: 6, height: 6, background: cores[estado] }} />
          <span className="truncate">{rotulos[estado]}{detalhe ? `. ${detalhe}` : ""}</span>
        </span>
      </span>
      {acao}
    </div>
  );
}

function Fato({ rotulo, valor, alerta }) {
  return (
    <div className="px-5 py-4 min-w-0">
      <p className="t-cap">{rotulo}</p>
      <p className="text-[17px] font-semibold mt-1 truncate t-num" style={alerta ? { color: "#D70015" } : undefined}>{valor}</p>
    </div>
  );
}

function Detalhe({ empresa, onEditar }) {
  const navigate = useNavigate();
  const abrir = useAbrirEmpresa();
  const { removerLocal } = useGerenciarEmpresas();
  const con = useConexoesEmpresa(empresa.id);
  const { linhas: tarefas } = useTarefas();
  const { linhas: reunioes } = useReunioes();
  const { linhas: mapas } = useMapas();
  const local = ehLocal(empresa.id);

  const abertas = tarefas.filter((t) => t.workspace_id === empresa.id && t.status !== "feito");
  const atrasadas = abertas.filter(atrasada).length;
  const reuniao = proximas(reunioes.filter((r) => r.workspace_id === empresa.id))[0];
  const nMapas = mapas.filter((m) => m.workspace_id === empresa.id).length;

  const ir = (rota) => { abrir(empresa.id); navigate(rota); };
  const estado = (c) => (c?.status === "active" ? "ok" : c?.status === "error" ? "erro" : "nada");
  const meta = con.data?.meta, google = con.data?.google;
  const botao = (e, texto) => local ? null : (
    <button type="button" className={`b b-sm ${e === "ok" ? "b-soft" : "b-primary"}`} onClick={() => ir("/conexoes")}>{e === "ok" ? "Gerenciar" : e === "erro" ? "Reconectar" : texto}</button>
  );

  return (
    <div className="min-w-0">
      <header className="flex flex-wrap items-center gap-4 mb-6">
        <Marca empresa={empresa} tamanho={56} />
        <div className="flex-1 min-w-0">
          <h2 className="text-[22px] font-bold tracking-tight truncate">{empresa.nome}</h2>
          <p className="t-sub">{empresa.segmento || "Sem segmento definido"}{local && " · rascunho, ainda sem contas ligadas"}</p>
        </div>
        <button type="button" className="b b-soft" onClick={onEditar}><Pencil size={14} />Editar</button>
        {!local && <button type="button" className="b b-primary" onClick={() => ir("/painel")}>Abrir painel<ArrowUpRight size={15} /></button>}
      </header>

      <section className="surface grid grid-cols-3 overflow-hidden mb-7 [&>*+*]:border-l [&>*+*]:border-[color:var(--hairline)]">
        <Fato rotulo="Tarefas abertas" valor={atrasadas ? `${abertas.length} · ${atrasadas} atras.` : abertas.length} alerta={atrasadas > 0} />
        <Fato rotulo="Próxima reunião" valor={reuniao ? `${dataCurta(partes(reuniao.inicio).data)}, ${partes(reuniao.inicio).hora}` : "Nenhuma"} />
        <Fato rotulo="Mapas mentais" valor={nMapas} />
      </section>

      <h3 className="t-title px-1 mb-3">Fontes de dados</h3>
      <section className="surface overflow-hidden mb-7 [&>*+*]:border-t [&>*+*]:border-[color:var(--hairline)]">
        {local ? (
          <p className="t-sub px-5 py-4">As conexões desta empresa ficam disponíveis quando o banco for atualizado e ela deixar de ser rascunho.</p>
        ) : <>
          <LinhaFonte icone={<Facebook size={17} color="#0866FF" />} nome="Meta Ads" estado={estado(meta)}
            detalhe={meta?.status === "active" ? meta.account_name : meta?.status === "error" ? "O acesso venceu" : "Facebook e Instagram Ads"}
            acao={botao(estado(meta), "Conectar")} />
          <LinhaFonte icone={<Search size={16} color="#EA4335" />} nome="Google Ads" estado={estado(google)}
            detalhe={google?.status === "active" ? (con.data?.googleAte ? `Dados até ${diaMes(con.data.googleAte)}` : google.customer_name) : "Pesquisa, YouTube e Performance Max"}
            acao={botao(estado(google), "Conectar")} />
          <LinhaFonte icone={<Instagram size={17} color="#E1306C" />} nome="Instagram" estado="breve"
            detalhe="Seguidores, alcance e posts do perfil" />
        </>}
      </section>

      <h3 className="t-title px-1 mb-3">Acesso do cliente</h3>
      <section className="surface px-5 py-4 mb-7 flex items-start gap-3.5">
        <span className="grid place-items-center rounded-[10px] shrink-0" style={{ width: 36, height: 36, background: "var(--fill)" }}><KeyRound size={16} className="text-gray-500" /></span>
        <div className="min-w-0">
          <p className="t-body" style={{ fontWeight: 550 }}>Login próprio, só com os dados desta empresa</p>
          <p className="t-sub mt-0.5">O cliente vê o painel, as tarefas e as reuniões marcadas como visíveis. Fica disponível depois de duas etapas: atualizar o banco e ligar o login obrigatório da plataforma.</p>
        </div>
      </section>

      {empresa.observacoes && (<>
        <h3 className="t-title px-1 mb-3">Anotações internas</h3>
        <section className="surface px-5 py-4 mb-7"><p className="t-body whitespace-pre-wrap">{empresa.observacoes}</p></section>
      </>)}

      {local && (
        <button type="button" className="b b-danger" onClick={() => { if (window.confirm(`Apagar o rascunho "${empresa.nome}" com as tarefas, reuniões e mapas dele?`)) removerLocal.mutate(empresa.id); }}>
          <Trash2 size={14} />Apagar rascunho
        </button>
      )}
    </div>
  );
}

/* ─── Página ────────────────────────────────────────────────────── */

export default function Empresas() {
  const { empresas, carregando } = useEmpresas();
  const [params, setParams] = useSearchParams();
  const [folha, setFolha] = useState(null); // null | {} (nova) | empresa
  const escolhida = empresas.find((e) => e.id === params.get("id")) ?? empresas[0] ?? null;

  // /empresas?nova=1 (botão + da barra lateral) abre direto a janela de criar
  const pedeNova = !!params.get("nova");
  const aberta = folha ?? (pedeNova ? {} : null);
  function fecharFolha() {
    setFolha(null);
    if (pedeNova) { const p = new URLSearchParams(params); p.delete("nova"); setParams(p, { replace: true }); }
  }

  const escolher = (id) => setParams({ id }, { replace: true });

  return (
    <div className="max-w-[1180px] mx-auto">
      <Cabecalho titulo="Empresas" sub={carregando ? "Carregando…" : `${empresas.length} ${empresas.length === 1 ? "cliente" : "clientes"} na plataforma`}>
        <button type="button" className="b b-primary" onClick={() => setFolha({})}><Plus size={16} />Nova empresa</button>
      </Cabecalho>

      {!carregando && !empresas.length ? (
        <div className="surface">
          <Vazio titulo="Nenhuma empresa cadastrada" texto="Cada cliente da agência é uma empresa, com as próprias contas, tarefas e reuniões.">
            <button type="button" className="b b-primary" onClick={() => setFolha({})}>Nova empresa</button>
          </Vazio>
        </div>
      ) : (
        <div className="grid lg:grid-cols-[300px_minmax(0,1fr)] gap-x-8 gap-y-6 items-start">
          <nav aria-label="Empresas" className="surface overflow-hidden p-1.5 lg:sticky lg:top-[76px]">
            {empresas.map((e) => {
              const ativa = escolhida?.id === e.id;
              return (
                <button key={e.id} type="button" onClick={() => escolher(e.id)} aria-current={ativa ? "true" : undefined}
                  className="w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-left transition-colors"
                  style={{ background: ativa ? "var(--fill)" : undefined }}>
                  <Marca empresa={e} tamanho={34} />
                  <span className="min-w-0 flex-1">
                    <span className="block t-body truncate" style={{ fontWeight: ativa ? 600 : 500 }}>{e.nome}</span>
                    <span className="block t-cap truncate">{e.local ? "Rascunho" : e.segmento || "Sem segmento"}</span>
                  </span>
                </button>
              );
            })}
          </nav>
          {escolhida && <Detalhe key={escolhida.id} empresa={escolhida} onEditar={() => setFolha(escolhida)} />}
        </div>
      )}

      {aberta && <FolhaEmpresa empresa={aberta} onFechar={fecharFolha} onCriada={(id) => escolher(id)} />}
    </div>
  );
}
