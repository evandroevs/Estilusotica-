/**
 * Empresa ativa (workspace) — a que as telas de métricas mostram.
 *
 * O id fica no localStorage e viaja nas requests do Supabase no header
 * `x-workspace-id` (ver lib/supabase.js, que injeta o header a cada request).
 * O backend valida se o usuário é membro da empresa pedida — mandar um id
 * qualquer não dá acesso a nada. Sem nada salvo, o backend cai na primeira
 * empresa do usuário.
 *
 * Trocar de empresa NÃO recarrega mais a página: o header é lido na hora de
 * cada request e o cache das telas de métricas é descartado aqui, para que
 * nenhum dado da empresa anterior sobreviva à troca. As consultas da agência
 * (chave começando em "ag") valem para todas as empresas e ficam.
 */
import { queryClient } from "./queryClient";

const KEY = "loja-ativa";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ouvintes = new Set();

function ler() {
  try {
    return localStorage.getItem(KEY) || null;
  } catch {
    return null; // localStorage bloqueado (modo privado, iframe)
  }
}

let ativa = ler();

export function getActiveWorkspaceId() {
  return ativa;
}

/** Só ids de verdade vão no header (empresas de rascunho local não existem no banco). */
export function getWorkspaceHeader() {
  return ativa && UUID.test(ativa) ? ativa : null;
}

export function setActiveWorkspaceId(id) {
  const novo = id || null;
  if (novo === ativa) return;
  ativa = novo;
  try {
    if (novo) localStorage.setItem(KEY, novo);
    else localStorage.removeItem(KEY);
  } catch {
    /* sem localStorage a escolha vale só até fechar a aba */
  }
  queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "ag" });
  ouvintes.forEach((f) => f());
}

export function onActiveWorkspaceChange(fn) {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}

/** Compatibilidade com o seletor antigo. */
export function switchWorkspace(id) {
  setActiveWorkspaceId(id);
}
