/**
 * Empresas = workspaces do banco + o perfil visual de cada uma (cor e
 * segmento). Enquanto as tabelas da migration 0014 não existem (ver os modos
 * em repo.js) também entram as empresas de rascunho: elas têm tarefas, agenda
 * e mapas, mas ainda não são um workspace, então não têm métricas nem conexões.
 */
import { supabase } from "../supabase";
import { faltaNoBanco, listar, modoDados, novoId, remover, salvar } from "./repo";

// Cores de sistema: vivas o bastante para identificar, sóbrias para conviver.
export const CORES = [
  { id: "indigo",  nome: "Índigo",   hex: "#5E5CE6" },
  { id: "azul",    nome: "Azul",     hex: "#0A84FF" },
  { id: "ciano",   nome: "Ciano",    hex: "#30B0C7" },
  { id: "verde",   nome: "Verde",    hex: "#30A46C" },
  { id: "amarelo", nome: "Âmbar",    hex: "#E5A000" },
  { id: "laranja", nome: "Laranja",  hex: "#F2700F" },
  { id: "rosa",    nome: "Rosa",     hex: "#FF2D78" },
  { id: "roxo",    nome: "Roxo",     hex: "#AF52DE" },
  { id: "grafite", nome: "Grafite",  hex: "#636366" },
];
export const corHex = (id) => (CORES.find((c) => c.id === id) ?? CORES[0]).hex;

export function sigla(nome = "") {
  const p = nome.trim().split(/\s+/).filter((x) => !/^(de|da|do|dos|das|e)$/i.test(x));
  if (!p.length) return "?";
  return ((p[0][0] ?? "") + (p.length > 1 ? p[1][0] : p[0][1] ?? "")).toUpperCase();
}

export const ehLocal = (id) => typeof id === "string" && id.startsWith("local-");

export async function listarEmpresas() {
  const modo = await modoDados();
  // As anotações ficam numa tabela à parte: só a equipe lê (para o cliente a lista volta vazia).
  const [ws, membros, perfis, notas, rascunhos] = await Promise.all([
    supabase.from("workspaces").select("id, nome, created_at").order("created_at"),
    supabase.from("workspace_members").select("workspace_id, role"),
    listar("empresa_perfis"),
    listar("empresa_notas"),
    modo === "banco" ? [] : listar("empresas"),
  ]);
  if (ws.error) throw ws.error;
  const papel = Object.fromEntries((membros.data ?? []).map((m) => [m.workspace_id, m.role]));
  const perfil = Object.fromEntries(perfis.map((p) => [p.workspace_id, p]));
  const nota = Object.fromEntries(notas.map((n) => [n.workspace_id, n.texto]));
  const doBanco = (ws.data ?? []).map((w) => ({ ...w, papel: papel[w.id] ?? "member" }));
  const locais = rascunhos
    .filter((e) => ehLocal(e.id))
    .sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""))
    .map((e) => ({ ...e, papel: "owner", local: true }));
  return [...doBanco, ...locais].map((e, i) => ({
    ...e,
    cor: perfil[e.id]?.cor ?? CORES[i % (CORES.length - 1)].id,
    segmento: perfil[e.id]?.segmento ?? "",
    observacoes: nota[e.id] ?? "",
  }));
}

export async function criarEmpresa({ nome, segmento = "", cor = "indigo" }) {
  if ((await modoDados()) !== "banco") {
    const id = `local-${novoId()}`;
    await salvar("empresas", { id, nome });
    await salvar("empresa_perfis", { workspace_id: id, cor, segmento }, { chave: "workspace_id" });
    return id;
  }
  const { data, error } = await supabase.rpc("criar_empresa", { p_nome: nome, p_segmento: segmento, p_cor: cor });
  if (error) throw error;
  return data;
}

export async function salvarEmpresa({ id, nome, segmento = "", cor, observacoes = "" }) {
  if (ehLocal(id)) {
    await salvar("empresas", { id, nome });
  } else {
    const { error } = await supabase.from("workspaces").update({ nome }).eq("id", id);
    if (error) throw error;
  }
  await salvar("empresa_perfis", { workspace_id: id, cor, segmento }, { chave: "workspace_id" });
  await salvar("empresa_notas", { workspace_id: id, texto: observacoes }, { chave: "workspace_id" });
}

/** Só empresas de rascunho podem ser apagadas por aqui. */
export async function removerEmpresaLocal(id) {
  if (!ehLocal(id)) return;
  for (const t of ["tarefas", "reunioes", "mapas_mentais"]) {
    for (const l of await listar(t, { colunas: "id,workspace_id" })) if (l.workspace_id === id) await remover(t, l.id);
  }
  for (const t of ["empresa_perfis", "empresa_notas"]) await remover(t, id, { chave: "workspace_id" });
  await remover("empresas", id);
}

/* ─── Números e conexões de cada empresa (sempre do banco) ─────────── */

const comEmpresa = (q, id) => q.setHeader("x-workspace-id", id);

/** Totais do período, somando os anúncios da empresa. */
export async function totaisEmpresa(id, inicio, fim) {
  if (ehLocal(id)) return null;
  const { data, error } = await comEmpresa(
    supabase.rpc("get_ads_metrics", { p_start: inicio, p_end: fim, p_product: null, p_campaign: null }), id);
  if (error) throw error;
  const soma = (k) => (data ?? []).reduce((s, r) => s + (Number(r[k]) || 0), 0);
  return {
    investimento: soma("spend"), mensagens: soma("messages"), impressoes: soma("impressions"),
    cliques: soma("link_clicks"), compras: soma("purchases"), vendas: soma("revenue"), anuncios: (data ?? []).length,
  };
}

/** Investimento por dia (para o traço de tendência). */
export async function diarioEmpresa(id, inicio, fim) {
  if (ehLocal(id)) return [];
  const { data, error } = await comEmpresa(supabase.rpc("get_daily_totals", { p_start: inicio, p_end: fim, p_product: null }), id);
  if (error) throw error;
  return (data ?? []).map((d) => ({ data: d.date, investimento: Number(d.spend) || 0 }));
}

/** Situação das fontes de dados da empresa. */
export async function conexoesEmpresa(id) {
  if (ehLocal(id)) return { meta: null, google: null };
  const [meta, google, googleCache] = await Promise.all([
    comEmpresa(supabase.from("meta_connections").select("status, account_name, last_error, updated_at").maybeSingle(), id),
    comEmpresa(supabase.from("google_connections").select("status, customer_name, last_error, last_synced_at").maybeSingle(), id),
    comEmpresa(supabase.from("google_ads_cache").select("date, synced_at").order("date", { ascending: false }).limit(1), id),
  ]);
  const g = google.error
    ? (faltaNoBanco(google.error) && googleCache.data?.length ? { status: "active", customer_name: "", via: "planilha" } : null)
    : google.data;
  return { meta: meta.error ? null : meta.data, google: g, googleAte: googleCache.data?.[0]?.date ?? null };
}
