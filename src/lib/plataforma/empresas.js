/**
 * Empresas = workspaces do banco + o perfil visual de cada uma (cor e
 * segmento). No modo "local" (ver repo.js) também entram as empresas de
 * rascunho, que só existem neste navegador.
 */
import { supabase } from "../supabase";
import { faltaNoBanco, gravarLocal, lerLocal, listar, modoDados, novoId, salvar } from "./repo";
import { getActiveWorkspaceId, setActiveWorkspaceId } from "../workspace";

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
  const [ws, membros, perfis, notas] = await Promise.all([
    supabase.from("workspaces").select("id, nome, created_at").order("created_at"),
    supabase.from("workspace_members").select("workspace_id, role"),
    listar("empresa_perfis"),
    listar("empresa_notas"),
  ]);
  if (ws.error) throw ws.error;
  const papel = Object.fromEntries((membros.data ?? []).map((m) => [m.workspace_id, m.role]));
  const perfil = Object.fromEntries(perfis.map((p) => [p.workspace_id, p]));
  const nota = Object.fromEntries(notas.map((n) => [n.workspace_id, n.texto]));
  const doBanco = (ws.data ?? []).map((w) => ({ ...w, papel: papel[w.id] ?? "member" }));
  const locais = modo === "local" ? lerLocal("empresas").map((e) => ({ ...e, papel: "owner", local: true })) : [];
  return [...doBanco, ...locais].map((e, i) => ({
    ...e,
    cor: perfil[e.id]?.cor ?? CORES[i % (CORES.length - 1)].id,
    segmento: perfil[e.id]?.segmento ?? "",
    observacoes: nota[e.id] ?? "",
  }));
}

export async function criarEmpresa({ nome, segmento = "", cor = "indigo" }) {
  if ((await modoDados()) === "local") {
    const id = `local-${novoId()}`;
    gravarLocal("empresas", [...lerLocal("empresas"), { id, nome, created_at: new Date().toISOString() }]);
    await salvar("empresa_perfis", { workspace_id: id, cor, segmento }, { chave: "workspace_id" });
    return id;
  }
  const { data, error } = await supabase.rpc("criar_empresa", { p_nome: nome, p_segmento: segmento, p_cor: cor });
  if (error) throw error;
  return data;
}

export async function salvarEmpresa({ id, nome, segmento = "", cor, observacoes = "" }) {
  if (ehLocal(id)) {
    gravarLocal("empresas", lerLocal("empresas").map((e) => (e.id === id ? { ...e, nome } : e)));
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
  gravarLocal("empresas", lerLocal("empresas").filter((e) => e.id !== id));
  for (const t of ["tarefas", "reunioes", "mapas_mentais"]) gravarLocal(t, lerLocal(t).filter((l) => l.workspace_id !== id));
  for (const t of ["empresa_perfis", "empresa_notas"]) gravarLocal(t, lerLocal(t).filter((p) => p.workspace_id !== id));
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

/* ─── Rascunhos do navegador → banco ───────────────────────────────── */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RASCUNHOS = ["tarefas", "reunioes", "mapas_mentais", "empresas", "empresa_perfis", "empresa_notas"];

let importando = null;

/**
 * Enquanto as tabelas não existiam, tudo foi salvo só neste navegador. Quando
 * o banco passa a ter as tabelas, isto leva os rascunhos para lá (uma vez) e
 * limpa o navegador. Pode ser chamada de novo sem duplicar: tarefas, reuniões
 * e mapas mantêm o mesmo id, e as empresas criadas ficam anotadas.
 * @returns {Promise<number>} quantos itens foram levados (0 = nada a fazer)
 */
export function importarRascunhos() {
  if (!importando) importando = levarRascunhos().finally(() => { importando = null; });
  return importando;
}

async function levarRascunhos() {
  if ((await modoDados()) !== "banco") return 0;
  const local = Object.fromEntries(RASCUNHOS.map((t) => [t, lerLocal(t)]));
  const total = local.tarefas.length + local.reunioes.length + local.mapas_mentais.length + local.empresas.length;
  if (!total && !local.empresa_perfis.length && !local.empresa_notas.length) return 0;
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return 0;

  const erro = (r) => { if (r.error) throw r.error; return r; };
  // O mesmo item pode ter ficado em mais de um navegador ou endereço: vale o mais novo.
  // Na primeira ida ao banco a linha guarda a hora em que foi editada no navegador.
  const enviar = async (tabela, linhas) => {
    if (!linhas.length) return;
    const ja = erro(await supabase.from(tabela).select("id, updated_at").in("id", linhas.map((l) => l.id))).data ?? [];
    const noBanco = Object.fromEntries(ja.map((l) => [l.id, Date.parse(l.updated_at)]));
    const novas = linhas.filter((l) => !(l.id in noBanco) || Date.parse(l.updated_at) > noBanco[l.id]);
    if (novas.length) erro(await supabase.from(tabela).upsert(novas, { onConflict: "id" }));
  };
  const quando = (l) => l.updated_at || l.created_at || new Date().toISOString();

  // 1. Empresas de rascunho viram empresas de verdade (guardando de → para)
  const para = JSON.parse(localStorage.getItem("evs:importadas") || "{}");
  for (const e of local.empresas) {
    if (para[e.id]) continue;
    const p = local.empresa_perfis.find((x) => x.workspace_id === e.id);
    const r = erro(await supabase.rpc("criar_empresa", { p_nome: e.nome, p_segmento: p?.segmento ?? "", p_cor: p?.cor ?? "indigo" }));
    para[e.id] = r.data;
    localStorage.setItem("evs:importadas", JSON.stringify(para));
  }
  const real = (id) => para[id] ?? id;
  const doBanco = (l) => UUID.test(real(l.workspace_id));

  // 2. Cor, segmento e anotações das empresas
  const perfis = local.empresa_perfis.filter((p) => doBanco(p) && !para[p.workspace_id]) // as recém-criadas já nasceram com perfil
    .map((p) => ({ workspace_id: real(p.workspace_id), cor: p.cor ?? "indigo", segmento: p.segmento ?? "" }));
  if (perfis.length) erro(await supabase.from("empresa_perfis").upsert(perfis, { onConflict: "workspace_id" }));
  const notas = local.empresa_notas.filter((n) => doBanco(n) && n.texto)
    .map((n) => ({ workspace_id: real(n.workspace_id), texto: n.texto }));
  if (notas.length) erro(await supabase.from("empresa_notas").upsert(notas, { onConflict: "workspace_id" }));

  // 3. Tarefas, reuniões e mapas, com o mesmo id (todas as linhas com as mesmas chaves, como o banco exige)
  const tarefas = local.tarefas.filter((t) => UUID.test(t.id) && doBanco(t) && (t.titulo || "").trim()).map((t) => ({
    id: t.id, workspace_id: real(t.workspace_id), titulo: t.titulo.trim().slice(0, 300), descricao: t.descricao ?? "",
    status: t.status ?? "fazer", prazo: t.prazo || null, responsavel: t.responsavel ?? "",
    visivel_cliente: t.visivel_cliente ?? true, ordem: Number(t.ordem) || 0, concluida_em: t.concluida_em ?? null, updated_at: quando(t),
  }));
  await enviar("tarefas", tarefas);
  const reunioes = local.reunioes.filter((r) => UUID.test(r.id) && doBanco(r) && (r.titulo || "").trim() && r.inicio).map((r) => ({
    id: r.id, workspace_id: real(r.workspace_id), titulo: r.titulo.trim().slice(0, 300), inicio: r.inicio,
    duracao_min: Number(r.duracao_min) || 45, local: r.local ?? "", pauta: r.pauta ?? "", visivel_cliente: r.visivel_cliente ?? true, updated_at: quando(r),
  }));
  await enviar("reunioes", reunioes);
  const mapas = local.mapas_mentais.filter((m) => UUID.test(m.id) && (!m.workspace_id || doBanco(m))).map((m) => ({
    id: m.id, workspace_id: m.workspace_id ? real(m.workspace_id) : null, titulo: m.titulo || "Sem título", doc: m.doc ?? {},
    resumo: m.resumo ?? "", favorito: !!m.favorito, visivel_cliente: !!m.visivel_cliente, updated_at: quando(m),
  }));
  await enviar("mapas_mentais", mapas);

  // 4. Tudo no banco: guarda uma cópia de segurança e limpa os rascunhos
  localStorage.setItem("evs:copia-dos-rascunhos", JSON.stringify({ quando: new Date().toISOString(), ...local }));
  for (const t of RASCUNHOS) localStorage.removeItem(`evs:${t}`);
  const ativa = getActiveWorkspaceId();
  if (ativa && para[ativa]) setActiveWorkspaceId(para[ativa]);
  return total || perfis.length + notas.length;
}
