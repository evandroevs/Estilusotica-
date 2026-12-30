/**
 * Dados da agência para as telas: empresas, tarefas, reuniões e mapas.
 * Todas as chaves começam em "ag": elas valem para todas as empresas e não
 * são descartadas quando a empresa ativa muda (ver lib/workspace.js).
 */
import { useMemo, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "../context/ToastContext";
import { getActiveWorkspaceId, onActiveWorkspaceChange, setActiveWorkspaceId } from "../lib/workspace";
import { atualizar, listar, modoDados, obter, remover, salvar } from "../lib/plataforma/repo";
import {
  conexoesEmpresa, criarEmpresa, diarioEmpresa, ehLocal, listarEmpresas, removerEmpresaLocal, salvarEmpresa, totaisEmpresa,
} from "../lib/plataforma/empresas";

export function useModoDados() {
  return useQuery({ queryKey: ["ag", "modo"], queryFn: modoDados, staleTime: Infinity }).data ?? null;
}

export function useEmpresaAtivaId() {
  return useSyncExternalStore(onActiveWorkspaceChange, getActiveWorkspaceId, () => null);
}

export function useEmpresas() {
  const q = useQuery({ queryKey: ["ag", "empresas"], queryFn: listarEmpresas, staleTime: 60_000, refetchOnWindowFocus: true });
  const salva = useEmpresaAtivaId();
  return useMemo(() => {
    const empresas = q.data ?? [];
    const porId = Object.fromEntries(empresas.map((e) => [e.id, e]));
    const doBanco = empresas.filter((e) => !e.local);
    // Empresa ativa = a escolhida; sem escolha válida, a primeira do banco (mesmo critério do backend).
    const ativa = (salva && porId[salva] && !porId[salva].local ? porId[salva] : null) ?? doBanco[0] ?? null;
    // Quem só tem o papel "cliente" enxerga a própria empresa e não gerencia nada.
    const soCliente = empresas.length > 0 && empresas.every((e) => e.papel === "cliente");
    return { ...q, empresas, porId, ativa, soCliente, carregando: q.isLoading };
  }, [q, salva]);
}

export function useAbrirEmpresa() {
  return (id) => {
    if (!ehLocal(id)) setActiveWorkspaceId(id);
  };
}

export function useGerenciarEmpresas() {
  const qc = useQueryClient();
  const { addToast } = useToast();
  const depois = () => qc.invalidateQueries({ queryKey: ["ag", "empresas"] });
  const erro = (e) => addToast(e?.message || "Não deu para salvar a empresa.", "error");
  return {
    criar: useMutation({ mutationFn: criarEmpresa, onSuccess: depois, onError: erro }),
    salvar: useMutation({ mutationFn: salvarEmpresa, onSuccess: depois, onError: erro }),
    removerLocal: useMutation({
      mutationFn: removerEmpresaLocal,
      onSuccess: () => qc.invalidateQueries({ queryKey: ["ag"] }),
      onError: erro,
    }),
  };
}

/* ─── Coleções (tarefas, reuniões, mapas) ─────────────────────────── */

function useColecao(tabela, opcoes) {
  // Outro navegador pode ter mudado algo: ao voltar para a aba, a lista se atualiza.
  const q = useQuery({ queryKey: ["ag", tabela], queryFn: () => listar(tabela, opcoes), staleTime: 20_000, refetchOnWindowFocus: true });
  return { ...q, linhas: q.data ?? [] };
}

function useSalvar(tabela) {
  const qc = useQueryClient();
  const { addToast } = useToast();
  const chave = ["ag", tabela];
  return useMutation({
    mutationFn: (linha) => salvar(tabela, linha),
    // Otimista: a tela muda na hora (arrastar cartão não pode esperar a rede).
    onMutate: async (linha) => {
      await qc.cancelQueries({ queryKey: chave });
      const antes = qc.getQueryData(chave);
      qc.setQueryData(chave, (l = []) =>
        l.some((x) => x.id === linha.id) ? l.map((x) => (x.id === linha.id ? { ...x, ...linha } : x)) : [...l, linha]);
      return { antes };
    },
    onError: (e, _linha, ctx) => {
      qc.setQueryData(chave, ctx?.antes);
      addToast(e?.message || "Não deu para salvar. Tente de novo.", "error");
    },
    onSettled: () => qc.invalidateQueries({ queryKey: chave }),
  });
}

function useRemover(tabela) {
  const qc = useQueryClient();
  const { addToast } = useToast();
  const chave = ["ag", tabela];
  return useMutation({
    mutationFn: (id) => remover(tabela, id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: chave });
      const antes = qc.getQueryData(chave);
      qc.setQueryData(chave, (l = []) => l.filter((x) => x.id !== id));
      return { antes };
    },
    onError: (e, _id, ctx) => {
      qc.setQueryData(chave, ctx?.antes);
      addToast(e?.message || "Não deu para apagar. Tente de novo.", "error");
    },
    onSettled: () => qc.invalidateQueries({ queryKey: chave }),
  });
}

export const useTarefas = () => useColecao("tarefas");
export const useSalvarTarefa = () => useSalvar("tarefas");
export const useRemoverTarefa = () => useRemover("tarefas");

export const useReunioes = () => useColecao("reunioes");
export const useSalvarReuniao = () => useSalvar("reunioes");
export const useRemoverReuniao = () => useRemover("reunioes");

// A lista de mapas não carrega o desenho (pesado); o editor busca o mapa inteiro.
const COLUNAS_MAPA = "id,workspace_id,titulo,favorito,visivel_cliente,resumo,created_at,updated_at";
export const useMapas = () => useColecao("mapas_mentais", { colunas: COLUNAS_MAPA });
export const useRemoverMapa = () => useRemover("mapas_mentais");
export function useMapa(id) {
  return useQuery({ queryKey: ["ag", "mapa", id], queryFn: () => obter("mapas_mentais", id), enabled: !!id, staleTime: Infinity, gcTime: 0 });
}
/** Muda campos soltos (favorito, título…) direto na lista, sem abrir o mapa. */
export function useAtualizarMapa() {
  const qc = useQueryClient();
  const chave = ["ag", "mapas_mentais"];
  return useMutation({
    mutationFn: ({ id, ...patch }) => atualizar("mapas_mentais", id, patch),
    onMutate: async ({ id, ...patch }) => {
      await qc.cancelQueries({ queryKey: chave });
      const antes = qc.getQueryData(chave);
      qc.setQueryData(chave, (l = []) => l.map((x) => (x.id === id ? { ...x, ...patch } : x)));
      return { antes };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(chave, ctx?.antes),
    onSettled: () => qc.invalidateQueries({ queryKey: chave }),
  });
}
export function useSalvarMapa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (linha) => salvar("mapas_mentais", linha),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ag", "mapas_mentais"] }),
  });
}

/* ─── Números de cada empresa ─────────────────────────────────────── */

export function useTotaisEmpresa(id, inicio, fim) {
  return useQuery({
    queryKey: ["ag", "totais", id, inicio, fim],
    queryFn: () => totaisEmpresa(id, inicio, fim),
    enabled: !!id && !ehLocal(id),
    retry: false,
  });
}
export function useDiarioEmpresa(id, inicio, fim) {
  return useQuery({
    queryKey: ["ag", "diario", id, inicio, fim],
    queryFn: () => diarioEmpresa(id, inicio, fim),
    enabled: !!id && !ehLocal(id),
    retry: false,
  });
}
export function useConexoesEmpresa(id) {
  return useQuery({
    queryKey: ["ag", "conexoes", id],
    queryFn: () => conexoesEmpresa(id),
    enabled: !!id && !ehLocal(id),
    retry: false,
    staleTime: 60_000,
  });
}
