/**
 * Guarda e lê os dados da agência (tarefas, reuniões, mapas mentais, perfis
 * das empresas e empresas de rascunho).
 *
 * Três modos, escolhidos sozinhos:
 *   "banco" — as tabelas da migration 0014 existem: tudo vai para elas, com
 *             RLS por empresa.
 *   "conta" — as tabelas ainda não existem, mas há usuário logado: cada item
 *             vira uma linha da tabela `config` (que já existe), com a chave
 *             "evs:<tabela>:<id>" e o item inteiro em `valor`. Fica salvo na
 *             conta e aparece em qualquer navegador. PROVISÓRIO: quando a
 *             0014 for aplicada, lib/plataforma/rascunhos.js leva tudo para
 *             as tabelas.
 *   "local" — sem tabelas e sem login: os dados ficam só neste navegador.
 */
import { supabase } from "../supabase";

const PREFIXO = "evs:";
// Espaço de nomes dentro de `config`. Em desenvolvimento dá para isolar os
// testes com VITE_KV_PREFIXO (ex.: "evs-teste") sem tocar nos dados reais.
const NS = import.meta.env?.VITE_KV_PREFIXO || "evs";
const SEM_TABELA = /Could not find the (table|function)|does not exist/i;

export function faltaNoBanco(error) {
  return !!error && (["PGRST205", "PGRST202", "42P01", "42883"].includes(error.code) || SEM_TABELA.test(error.message || ""));
}

function falhar(error) {
  const e = new Error(error.message || "Erro ao falar com o banco");
  e.code = error.code;
  throw e;
}

/* ─── Quem está logado ──────────────────────────────────────────────── */

let usuario; // undefined = ainda não sei · null = ninguém · string = id
supabase.auth.onAuthStateChange((_evento, sessao) => { usuario = sessao?.user?.id ?? null; });

export async function usuarioAtual() {
  // Sem usuário conhecido, confere a sessão de novo (é local, não vai à rede):
  // o aviso de login pode ainda não ter chegado aqui.
  if (!usuario) {
    const { data } = await supabase.auth.getSession();
    usuario = data.session?.user?.id ?? null;
  }
  return usuario;
}

/* ─── Modo ──────────────────────────────────────────────────────────── */

let modoMemo = null; // { uid, promessa } — o modo depende de quem está logado

/** @returns {Promise<"banco"|"conta"|"local">} */
export async function modoDados() {
  const uid = await usuarioAtual();
  if (!modoMemo || modoMemo.uid !== uid) {
    const promessa = descobrirModo(uid).catch((e) => {
      if (modoMemo?.promessa === promessa) modoMemo = null;
      throw e;
    });
    modoMemo = { uid, promessa };
  }
  return modoMemo.promessa;
}

async function descobrirModo(uid) {
  const { error } = await supabase.from("tarefas").select("id").limit(1);
  if (!error) return "banco";
  if (!faltaNoBanco(error)) throw error;
  if (!uid) return "local";
  const conta = await supabase.from("config").select("id").eq("user_id", uid).like("chave", `${NS}:%`).limit(1);
  return conta.error ? "local" : "conta";
}

export function novoId() {
  return crypto.randomUUID();
}

/* ─── Navegador (localStorage) ──────────────────────────────────────── */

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

/* ─── Conta (linhas da tabela config) ───────────────────────────────── */

const chaveNaConta = (tabela, id) => `${NS}:${tabela}:${id}`;

// Uma gravação de cada vez por item: duas gravações seguidas do mesmo item
// (o mapa salva a cada mudança) não podem se atropelar nem criar a linha duas vezes.
const filas = new Map();
function naFila(chave, tarefa) {
  const p = (filas.get(chave) ?? Promise.resolve()).catch(() => {}).then(tarefa);
  filas.set(chave, p);
  p.catch(() => {}).finally(() => { if (filas.get(chave) === p) filas.delete(chave); });
  return p;
}

async function exigirUsuario() {
  const uid = await usuarioAtual();
  if (!uid) falhar({ message: "A sessão terminou. Recarregue a página para continuar salvando." });
  return uid;
}

export async function listarNaConta(tabela) {
  const uid = await exigirUsuario();
  const { data, error } = await supabase.from("config").select("valor").eq("user_id", uid).like("chave", `${NS}:${tabela}:%`);
  if (error) falhar(error);
  return (data ?? []).map((l) => l.valor).filter((v) => v && typeof v === "object");
}

async function obterNaConta(tabela, id) {
  const uid = await exigirUsuario();
  const { data, error } = await supabase.from("config").select("valor").eq("user_id", uid).eq("chave", chaveNaConta(tabela, id)).maybeSingle();
  if (error) falhar(error);
  return data?.valor ?? null;
}

/**
 * Grava um item na conta. `montar(atual)` recebe o que está salvo (ou null) e
 * devolve o novo valor; devolver null deixa tudo como está.
 */
export function gravarNaConta(tabela, id, montar) {
  const chave = chaveNaConta(tabela, id);
  return naFila(chave, async () => {
    const uid = await exigirUsuario();
    const { data: linha, error: e1 } = await supabase.from("config").select("id, valor").eq("user_id", uid).eq("chave", chave).maybeSingle();
    if (e1) falhar(e1);
    const valor = montar(linha?.valor ?? null);
    if (valor == null) return null;
    if (linha) {
      const { error } = await supabase.from("config").update({ valor }).eq("id", linha.id);
      if (error) falhar(error);
      return valor;
    }
    const { error } = await supabase.from("config").insert({ chave, valor, user_id: uid });
    if (error) {
      if (error.code !== "23505") falhar(error);
      // Outro navegador criou o mesmo item neste instante: grava por cima.
      const { error: e2 } = await supabase.from("config").update({ valor }).eq("user_id", uid).eq("chave", chave);
      if (e2) falhar(e2);
    }
    return valor;
  });
}

function removerNaConta(tabela, id) {
  const chave = chaveNaConta(tabela, id);
  return naFila(chave, async () => {
    const uid = await exigirUsuario();
    const { error } = await supabase.from("config").delete().eq("user_id", uid).eq("chave", chave);
    if (error) falhar(error);
  });
}

/** Apaga da conta todos os itens de uma tabela (usado depois de levá-los para as tabelas de verdade). */
export async function limparNaConta(tabela) {
  const uid = await exigirUsuario();
  const { error } = await supabase.from("config").delete().eq("user_id", uid).like("chave", `${NS}:${tabela}:%`);
  if (error) falhar(error);
}

/* ─── Leitura e escrita (iguais nos três modos) ─────────────────────── */

function soColunas(linhas, colunas) {
  if (colunas === "*") return linhas;
  const cols = colunas.split(",").map((c) => c.trim());
  return linhas.map((l) => Object.fromEntries(cols.map((c) => [c, l[c]])));
}

export async function listar(tabela, { colunas = "*" } = {}) {
  const modo = await modoDados();
  if (modo === "conta") return soColunas(await listarNaConta(tabela), colunas);
  if (modo === "local") return soColunas(lerLocal(tabela), colunas);
  const { data, error } = await supabase.from(tabela).select(colunas);
  if (error) falhar(error);
  return data ?? [];
}

export async function obter(tabela, id, { chave = "id" } = {}) {
  const modo = await modoDados();
  if (modo === "conta") return obterNaConta(tabela, id);
  if (modo === "local") return lerLocal(tabela).find((l) => l[chave] === id) ?? null;
  const { data, error } = await supabase.from(tabela).select("*").eq(chave, id).maybeSingle();
  if (error) falhar(error);
  return data ?? null;
}

/** Cria ou atualiza. Devolve a linha gravada. */
export async function salvar(tabela, linha, { chave = "id" } = {}) {
  const agora = new Date().toISOString();
  const juntar = (atual) => (atual ? { ...atual, ...linha, updated_at: agora } : { created_at: agora, ...linha, updated_at: agora });
  const modo = await modoDados();
  if (modo === "conta") return gravarNaConta(tabela, linha[chave], juntar);
  if (modo === "local") {
    const linhas = lerLocal(tabela);
    const i = linhas.findIndex((l) => l[chave] === linha[chave]);
    const nova = juntar(i >= 0 ? linhas[i] : null);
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
  const agora = new Date().toISOString();
  const modo = await modoDados();
  if (modo === "conta") {
    await gravarNaConta(tabela, id, (atual) => (atual ? { ...atual, ...patch, updated_at: agora } : null));
    return;
  }
  if (modo === "local") {
    gravarLocal(tabela, lerLocal(tabela).map((l) => (l[chave] === id ? { ...l, ...patch, updated_at: agora } : l)));
    return;
  }
  const { error } = await supabase.from(tabela).update(patch).eq(chave, id);
  if (error) falhar(error);
}

export async function remover(tabela, id, { chave = "id" } = {}) {
  const modo = await modoDados();
  if (modo === "conta") return removerNaConta(tabela, id);
  if (modo === "local") {
    gravarLocal(tabela, lerLocal(tabela).filter((l) => l[chave] !== id));
    return;
  }
  const { error } = await supabase.from(tabela).delete().eq(chave, id);
  if (error) falhar(error);
}
