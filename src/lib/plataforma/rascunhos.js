/**
 * Leva os dados para o melhor lugar disponível (ver os modos em repo.js):
 *
 *   modo "conta" — o que estava salvo só neste navegador sobe para a conta.
 *   modo "banco" — o que estava no navegador e na conta vai para as tabelas
 *                  de verdade (quando a migration 0014 existir).
 *
 * Em todos os casos o mesmo item pode ter ficado em mais de um lugar: vale a
 * versão mais nova. O navegador só é limpo depois que tudo foi gravado, e
 * fica uma cópia de segurança em `evs:copia-dos-rascunhos`.
 */
import { supabase } from "../supabase";
import { getActiveWorkspaceId, setActiveWorkspaceId } from "../workspace";
import { gravarNaConta, lerLocal, limparNaConta, listarNaConta, modoDados, usuarioAtual } from "./repo";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TABELAS = ["tarefas", "reunioes", "mapas_mentais", "empresas", "empresa_perfis", "empresa_notas"];
const idDe = (tabela, linha) => (tabela === "empresa_perfis" || tabela === "empresa_notas" ? linha.workspace_id : linha.id);
const quando = (linha) => Date.parse(linha?.updated_at || linha?.created_at || "") || 0;

function lerNavegador() {
  return Object.fromEntries(TABELAS.map((t) => [t, lerLocal(t)]));
}
function limparNavegador(copia) {
  localStorage.setItem("evs:copia-dos-rascunhos", JSON.stringify({ quando: new Date().toISOString(), ...copia }));
  for (const t of TABELAS) localStorage.removeItem(`evs:${t}`);
}
const contar = (dados) => TABELAS.reduce((s, t) => s + dados[t].length, 0);

/** Há algo salvo só neste navegador? (resposta na hora, sem ir à rede) */
export const temRascunhosNoNavegador = () => contar(lerNavegador()) > 0;

let andando = null;

/** @returns {Promise<number>} quantos itens foram levados (0 = nada a fazer) */
export function importarRascunhos() {
  if (!andando) andando = levar().finally(() => { andando = null; });
  return andando;
}

async function levar() {
  if (!(await usuarioAtual())) return 0;
  const modo = await modoDados();
  if (modo === "conta") return subirParaConta();
  if (modo === "banco") return levarParaTabelas();
  return 0;
}

/* ─── Navegador → conta ─────────────────────────────────────────────── */

async function subirParaConta() {
  const local = lerNavegador();
  if (!contar(local)) return 0;
  // Tudo ao mesmo tempo (cada item tem a sua fila). Se algo falhar, nada é
  // limpo do navegador e a próxima abertura tenta de novo.
  const porTabela = await Promise.all(TABELAS.map(async (t) => {
    if (!local[t].length) return 0;
    const naConta = Object.fromEntries((await listarNaConta(t)).map((l) => [idDe(t, l), l]));
    const feitos = await Promise.all(local[t].map(async (linha) => {
      const id = idDe(t, linha);
      if (!id) return 0;
      if (naConta[id] && quando(naConta[id]) >= quando(linha)) return 0; // a conta já tem igual ou mais novo
      return (await gravarNaConta(t, id, (atual) => (atual && quando(atual) >= quando(linha) ? null : linha))) ? 1 : 0;
    }));
    return feitos.reduce((a, b) => a + b, 0);
  }));
  limparNavegador(local);
  return porTabela.reduce((a, b) => a + b, 0);
}

/* ─── Navegador + conta → tabelas ───────────────────────────────────── */

async function levarParaTabelas() {
  const local = lerNavegador();
  const conta = Object.fromEntries(await Promise.all(TABELAS.map(async (t) => [t, await listarNaConta(t).catch(() => [])])));
  if (!contar(local) && !contar(conta)) return 0;

  // Junta as duas origens: por item, vale o mais novo
  const fonte = Object.fromEntries(TABELAS.map((t) => {
    const porId = new Map();
    for (const linha of [...conta[t], ...local[t]]) {
      const id = idDe(t, linha);
      if (id && (!porId.has(id) || quando(linha) > quando(porId.get(id)))) porId.set(id, linha);
    }
    return [t, [...porId.values()]];
  }));

  const erro = (r) => { if (r.error) throw r.error; return r; };
  const carimbo = (l) => l.updated_at || l.created_at || new Date().toISOString();
  // Na primeira ida a linha guarda a hora em que foi editada; depois disso um
  // rascunho só substitui a linha da tabela se for mais novo que ela.
  const enviar = async (tabela, linhas) => {
    if (!linhas.length) return;
    const ja = erro(await supabase.from(tabela).select("id, updated_at").in("id", linhas.map((l) => l.id))).data ?? [];
    const naTabela = Object.fromEntries(ja.map((l) => [l.id, Date.parse(l.updated_at)]));
    const novas = linhas.filter((l) => !(l.id in naTabela) || Date.parse(l.updated_at) > naTabela[l.id]);
    if (novas.length) erro(await supabase.from(tabela).upsert(novas, { onConflict: "id" }));
  };

  // 1. Empresas de rascunho viram empresas de verdade. O "de → para" fica
  //    anotado no navegador e na conta, para nenhuma ser criada duas vezes.
  const para = JSON.parse(localStorage.getItem("evs:importadas") || "{}");
  for (const m of await listarNaConta("importadas").catch(() => [])) if (m?.id && m.para) para[m.id] = m.para;
  for (const e of fonte.empresas) {
    if (para[e.id]) continue;
    const p = fonte.empresa_perfis.find((x) => x.workspace_id === e.id);
    const r = erro(await supabase.rpc("criar_empresa", { p_nome: e.nome, p_segmento: p?.segmento ?? "", p_cor: p?.cor ?? "indigo" }));
    para[e.id] = r.data;
    localStorage.setItem("evs:importadas", JSON.stringify(para));
    await gravarNaConta("importadas", e.id, () => ({ id: e.id, para: r.data })).catch(() => {});
  }
  const real = (id) => para[id] ?? id;
  const daTabela = (l) => UUID.test(real(l.workspace_id));

  // 2. Cor, segmento e anotações das empresas
  const perfis = fonte.empresa_perfis.filter((p) => daTabela(p) && !para[p.workspace_id]) // as recém-criadas já nasceram com perfil
    .map((p) => ({ workspace_id: real(p.workspace_id), cor: p.cor ?? "indigo", segmento: p.segmento ?? "" }));
  if (perfis.length) erro(await supabase.from("empresa_perfis").upsert(perfis, { onConflict: "workspace_id" }));
  const notas = fonte.empresa_notas.filter((n) => daTabela(n) && n.texto)
    .map((n) => ({ workspace_id: real(n.workspace_id), texto: n.texto }));
  if (notas.length) erro(await supabase.from("empresa_notas").upsert(notas, { onConflict: "workspace_id" }));

  // 3. Tarefas, reuniões e mapas, com o mesmo id (todas as linhas com as mesmas chaves, como o banco exige)
  await enviar("tarefas", fonte.tarefas.filter((t) => UUID.test(t.id) && daTabela(t) && (t.titulo || "").trim()).map((t) => ({
    id: t.id, workspace_id: real(t.workspace_id), titulo: t.titulo.trim().slice(0, 300), descricao: t.descricao ?? "",
    status: t.status ?? "fazer", prazo: t.prazo || null, responsavel: t.responsavel ?? "",
    visivel_cliente: t.visivel_cliente ?? true, ordem: Number(t.ordem) || 0, concluida_em: t.concluida_em ?? null, updated_at: carimbo(t),
  })));
  await enviar("reunioes", fonte.reunioes.filter((r) => UUID.test(r.id) && daTabela(r) && (r.titulo || "").trim() && r.inicio).map((r) => ({
    id: r.id, workspace_id: real(r.workspace_id), titulo: r.titulo.trim().slice(0, 300), inicio: r.inicio,
    duracao_min: Number(r.duracao_min) || 45, local: r.local ?? "", pauta: r.pauta ?? "", visivel_cliente: r.visivel_cliente ?? true, updated_at: carimbo(r),
  })));
  await enviar("mapas_mentais", fonte.mapas_mentais.filter((m) => UUID.test(m.id) && (!m.workspace_id || daTabela(m))).map((m) => ({
    id: m.id, workspace_id: m.workspace_id ? real(m.workspace_id) : null, titulo: m.titulo || "Sem título", doc: m.doc ?? {},
    resumo: m.resumo ?? "", favorito: !!m.favorito, visivel_cliente: !!m.visivel_cliente, updated_at: carimbo(m),
  })));

  // 4. Tudo nas tabelas: guarda uma cópia de segurança e limpa o navegador e a conta
  limparNavegador(fonte);
  for (const t of TABELAS) await limparNaConta(t);
  const ativa = getActiveWorkspaceId();
  if (ativa && para[ativa]) setActiveWorkspaceId(para[ativa]);
  return contar(fonte);
}
