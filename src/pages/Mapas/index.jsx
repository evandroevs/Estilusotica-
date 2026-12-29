/** Mapas mentais da agência: lista, criar, favoritar e abrir o editor. */
import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Eye, MoreHorizontal, Plus, Star, Trash2 } from "lucide-react";
import { useAtualizarMapa, useEmpresas, useMapas, useRemoverMapa, useSalvarMapa } from "../../hooks/usePlataforma";
import { haQuanto } from "../../lib/plataforma/datas";
import { novoId } from "../../lib/plataforma/repo";
import { docInicial, resumir } from "../../lib/mapa/modelo.js";
import { Cabecalho, FiltroEmpresa, Folha, ItemMenu, Menu, NomeEmpresa, Vazio } from "../../components/plataforma/ui";
import { GlifoMapa } from "./barras";

function FolhaNovoMapa({ empresas, padrao, onFechar, onCriar }) {
  const [titulo, setTitulo] = useState("");
  const [empresa, setEmpresa] = useState(padrao ?? "");
  return (
    <Folha titulo="Novo mapa mental" onFechar={onFechar} largura={460}
      rodape={<>
        <button type="button" className="b b-soft ml-auto" onClick={onFechar}>Cancelar</button>
        <button type="submit" form="form-mapa" className="b b-primary" disabled={!titulo.trim()}>Criar e abrir</button>
      </>}>
      <form id="form-mapa" className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (titulo.trim()) onCriar(titulo.trim(), empresa || null); }}>
        <label className="block">
          <span className="field-label">Sobre o que é o mapa</span>
          <input data-foco className="field" style={{ height: 42, fontSize: 15 }} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Campanha de volta às aulas" />
        </label>
        <label className="block">
          <span className="field-label">Empresa</span>
          <select className="field" value={empresa} onChange={(e) => setEmpresa(e.target.value)}>
            <option value="">Sem empresa (só a agência)</option>
            {empresas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        </label>
      </form>
    </Folha>
  );
}

export default function Mapas() {
  const navigate = useNavigate();
  const { empresas, porId, soCliente } = useEmpresas();
  const { linhas, isLoading } = useMapas();
  const salvar = useSalvarMapa();
  const atualizar = useAtualizarMapa();
  const remover = useRemoverMapa();
  const [params, setParams] = useSearchParams();
  const [novo, setNovo] = useState(false);

  const filtro = porId[params.get("empresa")] ? params.get("empresa") : "";
  const mapas = useMemo(() => linhas
    .filter((m) => (!m.workspace_id || porId[m.workspace_id]) && (!filtro || m.workspace_id === filtro))
    .sort((a, b) => Number(!!b.favorito) - Number(!!a.favorito) || (b.updated_at ?? "").localeCompare(a.updated_at ?? "")), [linhas, porId, filtro]);
  const editaveis = empresas.filter((e) => e.papel !== "cliente");

  async function criar(titulo, workspace_id) {
    const doc = docInicial(titulo);
    const id = novoId();
    await salvar.mutateAsync({ id, workspace_id, titulo, doc, favorito: false, visivel_cliente: false, resumo: resumir(doc) });
    navigate(`/mapas/${id}`);
  }

  return (
    <div className="max-w-[980px] mx-auto">
      <Cabecalho titulo="Mapas mentais" sub="Ideias, planos de campanha e estruturas, um quadro por assunto">
        {!soCliente && empresas.length > 1 && <FiltroEmpresa empresas={empresas} valor={filtro} onChange={(id) => setParams(id ? { empresa: id } : {})} />}
        {!soCliente && <button type="button" className="b b-primary" onClick={() => setNovo(true)}><Plus size={16} />Novo mapa</button>}
      </Cabecalho>

      <div className="surface overflow-hidden [&>*+*]:border-t [&>*+*]:border-[color:var(--hairline)]">
        {isLoading && <div className="px-6 py-6"><div className="h-4 w-48 rounded bg-gray-800 animate-pulse" /></div>}
        {!isLoading && !mapas.length && (
          <Vazio icone={GlifoMapa} titulo={filtro ? "Nenhum mapa desta empresa" : "Nenhum mapa ainda"} texto="Crie um quadro e puxe as ideias com Tab e Enter, como no Whimsical.">
            {!soCliente && <button type="button" className="b b-primary" onClick={() => setNovo(true)}>Novo mapa</button>}
          </Vazio>
        )}
        {mapas.map((m) => {
          const empresa = m.workspace_id ? porId[m.workspace_id] : null;
          return (
            <div key={m.id} className="row flex items-center gap-3.5 pl-5 pr-3 py-3">
              <span className="grid place-items-center rounded-[11px] shrink-0 text-accent" style={{ width: 40, height: 40, background: "rgb(var(--c-accent) / 0.1)" }}><GlifoMapa size={20} /></span>
              <button type="button" className="flex-1 min-w-0 text-left" onClick={() => navigate(`/mapas/${m.id}`)}>
                <span className="block t-body truncate" style={{ fontWeight: 600 }}>{m.titulo || "Sem título"}</span>
                <span className="flex items-center gap-2.5 t-cap mt-0.5 min-w-0">
                  {empresa ? <NomeEmpresa empresa={empresa} /> : <span>Agência</span>}
                  {m.resumo && <span className="truncate">{m.resumo}</span>}
                  {m.visivel_cliente && <span className="inline-flex items-center gap-1 shrink-0"><Eye size={11} />Cliente vê</span>}
                </span>
              </button>
              <span className="t-cap hidden sm:block whitespace-nowrap">{haQuanto(m.updated_at)}</span>
              {!soCliente && <>
                <button type="button" className="b b-icon" aria-pressed={!!m.favorito} aria-label={m.favorito ? "Tirar dos favoritos" : "Marcar como favorito"} title="Favorito"
                  onClick={() => atualizar.mutate({ id: m.id, favorito: !m.favorito })}>
                  <Star size={16} fill={m.favorito ? "#F5B400" : "none"} color={m.favorito ? "#F5B400" : "currentColor"} />
                </button>
                <Menu alinhar="dir" largura={200} gatilho={<button type="button" className="b b-icon" aria-label={`Opções de ${m.titulo}`}><MoreHorizontal size={17} /></button>}>
                  <ItemMenu icone={Trash2} perigo onClick={() => { if (window.confirm(`Apagar o mapa "${m.titulo || "Sem título"}"?`)) remover.mutate(m.id); }}>Apagar</ItemMenu>
                </Menu>
              </>}
            </div>
          );
        })}
      </div>

      {novo && <FolhaNovoMapa empresas={editaveis} padrao={filtro} onFechar={() => setNovo(false)} onCriar={criar} />}
    </div>
  );
}
