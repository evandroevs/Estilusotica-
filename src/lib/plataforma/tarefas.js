/** Tarefas: etapas e regras (sem interface). */
import { hoje } from "./datas";

export const ETAPAS = [
  { id: "fazer",      nome: "A fazer",            cor: "#8E8E93" },
  { id: "andamento",  nome: "Em andamento",       cor: "#0A84FF" },
  { id: "aguardando", nome: "Aguardando cliente", cor: "#F2700F" },
  { id: "feito",      nome: "Concluído",          cor: "#30A46C" },
];
export const etapa = (id) => ETAPAS.find((e) => e.id === id) ?? ETAPAS[0];
export const atrasada = (t) => t.status !== "feito" && !!t.prazo && t.prazo < hoje();

export function tarefaNova(empresaId, status = "fazer") {
  return { id: "", workspace_id: empresaId ?? "", titulo: "", descricao: "", status, prazo: "", responsavel: "", visivel_cliente: true, ordem: 0, concluida_em: null };
}

/** Marca/desmarca como concluída mantendo a data de conclusão coerente. */
export function comEtapa(t, status) {
  return { ...t, status, concluida_em: status === "feito" ? (t.concluida_em ?? new Date().toISOString()) : null };
}

/** Hora atual em milissegundos (usada como posição inicial de uma tarefa nova no quadro). */
export const agoraMs = () => Date.now();

/** Posição de um cartão solto entre dois vizinhos do quadro (qualquer um pode faltar). */
export function ordemEntre(antes, depois) {
  if (antes == null && depois == null) return agoraMs();
  if (antes == null) return depois - 1000;
  if (depois == null) return antes + 1000;
  return (antes + depois) / 2;
}
