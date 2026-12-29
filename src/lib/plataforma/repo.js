/**
 * Guarda e lê os dados da agência (tarefas, reuniões, mapas mentais, perfis
 * das empresas).
 *
 * Dois modos, escolhidos sozinhos:
 *   "banco" — as tabelas da migration 0014 existem: tudo vai para o Supabase,
 *             com RLS por empresa.
 *   "local" — as tabelas ainda não foram criadas: os dados ficam só neste
 *             navegador (rascunho), para a plataforma já poder ser usada e
 *             avaliada. TEMPORÁRIO: sai quando a 0014 estiver aplicada.
 */
import { supabase } from "../supabase";

const PREFIXO = "evs:";
const SEM_TABELA = /Could not find the (table|function)|does not exist/i;

export function faltaNoBanco(error) {
  return !!error && (["PGRST205", "PGRST202", "42P01", "42883"].includes(error.code) || SEM_TABELA.test(error.message || ""));
}

let modoPromise = null;
/** @returns {Promise<"banco"|"local">} */
export function modoDados() {
  if (!modoPromise) {
    modoPromise = (async () => {
      const { error } = await supabase.from("tarefas").select("id").limit(1);
      if (!error) return "banco";
      if (faltaNoBanco(error)) return "local";
      throw error;
    })().catch((e) => {
      modoPromise = null;
      throw e;
    });
  }
  return modoPromise;
}

export function novoId() {
  return crypto.randomUUID();
}

export function lerLocal(tabela) {
  try {
    const v = JSON.parse(localStorage.getItem(PREFIXO + tabela) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
export function gravarLocal(tabela, linhas) {
  localStorage.setItem(PREFIXO + tabela, JSON.stringify(linhas));
}

function falhar(error) {
  const e = new Error(error.message || "Erro ao falar com o banco");
  e.code = error.code;
  throw e;
}

export async function listar(tabela, { colunas = "*" } = {}) {
  if ((await modoDados()) === "local") {
    const linhas = lerLocal(tabela);
    if (colunas === "*") return linhas;
    const cols = colunas.split(",").map((c) => c.trim());
    return linhas.map((l) => Object.fromEntries(cols.map((c) => [c, l[c]])));
  }
  const { data, error } = await supabase.from(tabela).select(colunas);
  if (error) falhar(error);
  return data ?? [];
}

export async function obter(tabela, id, { chave = "id" } = {}) {
  if ((await modoDados()) === "local") return lerLocal(tabela).find((l) => l[chave] === id) ?? null;
  const { data, error } = await supabase.from(tabela).select("*").eq(chave, id).maybeSingle();
  if (error) falhar(error);
  return data ?? null;
}

/** Cria ou atualiza. Devolve a linha gravada. */
export async function salvar(tabela, linha, { chave = "id" } = {}) {
  const agora = new Date().toISOString();
  if ((await modoDados()) === "local") {
    const linhas = lerLocal(tabela);
    const i = linhas.findIndex((l) => l[chave] === linha[chave]);
    const nova = i >= 0 ? { ...linhas[i], ...linha, updated_at: agora } : { created_at: agora, ...linha, updated_at: agora };
    if (i >= 0) linhas[i] = nova;
    else linhas.push(nova);
    gravarLocal(tabela, linhas);
    return nova;
  }
  const { data, error } = await supabase.from(tabela).upsert(linha, { onConflict: chave }).select().single();
  if (error) falhar(error);
  return data;
}

/** Muda só alguns campos de uma linha que já existe. */
export async function atualizar(tabela, id, patch, { chave = "id" } = {}) {
  if ((await modoDados()) === "local") {
    gravarLocal(tabela, lerLocal(tabela).map((l) => (l[chave] === id ? { ...l, ...patch, updated_at: new Date().toISOString() } : l)));
    return;
  }
  const { error } = await supabase.from(tabela).update(patch).eq(chave, id);
  if (error) falhar(error);
}

export async function remover(tabela, id, { chave = "id" } = {}) {
  if ((await modoDados()) === "local") {
    gravarLocal(tabela, lerLocal(tabela).filter((l) => l[chave] !== id));
    return;
  }
  const { error } = await supabase.from(tabela).delete().eq(chave, id);
  if (error) falhar(error);
}
