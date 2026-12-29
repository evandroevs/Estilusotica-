/** Janela de criar/editar tarefa. As regras ficam em lib/plataforma/tarefas.js. */
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { novoId } from "../../lib/plataforma/repo";
import { agoraMs, comEtapa, ETAPAS } from "../../lib/plataforma/tarefas";
import { useRemoverTarefa, useSalvarTarefa, useTarefas } from "../../hooks/usePlataforma";
import { Folha, Interruptor, SeletorEmpresa } from "./ui";

export function FolhaTarefa({ tarefa, empresas, onFechar }) {
  const salvar = useSalvarTarefa();
  const remover = useRemoverTarefa();
  const { linhas } = useTarefas();
  const [t, setT] = useState(() => ({ ...tarefa, workspace_id: tarefa.workspace_id || empresas[0]?.id || "" }));
  const m = (x) => setT((y) => ({ ...y, ...x }));
  const nova = !tarefa.id;
  const leitura = empresas.find((e) => e.id === t.workspace_id)?.papel === "cliente";
  const pessoas = [...new Set(linhas.map((x) => x.responsavel).filter(Boolean))];

  function enviar(e) {
    e.preventDefault();
    const titulo = t.titulo.trim();
    if (!titulo || !t.workspace_id) return;
    salvar.mutate({ ...comEtapa(t, t.status), id: t.id || novoId(), titulo, prazo: t.prazo || null, ordem: t.ordem || agoraMs() });
    onFechar();
  }

  return (
    <Folha titulo={nova ? "Nova tarefa" : leitura ? "Tarefa" : "Editar tarefa"} onFechar={onFechar}
      rodape={leitura ? <button type="button" className="b b-soft ml-auto" onClick={onFechar}>Fechar</button> : <>
        {!nova && <button type="button" className="b b-danger" onClick={() => { if (window.confirm("Apagar esta tarefa?")) { remover.mutate(t.id); onFechar(); } }}><Trash2 size={14} />Apagar</button>}
        <button type="button" className="b b-soft ml-auto" onClick={onFechar}>Cancelar</button>
        <button type="submit" form="form-tarefa" className="b b-primary" disabled={!t.titulo.trim() || !t.workspace_id}>Salvar</button>
      </>}>
      <form id="form-tarefa" onSubmit={enviar} className="grid grid-cols-2 gap-x-3 gap-y-4">
        <fieldset disabled={leitura} className="contents">
          <label className="col-span-2">
            <span className="field-label">O que precisa ser feito</span>
            <input data-foco className="field" style={{ height: 42, fontSize: 15 }} value={t.titulo} onChange={(e) => m({ titulo: e.target.value })} placeholder="Ex.: Subir os anúncios de janeiro" required />
          </label>
          <label>
            <span className="field-label">Empresa</span>
            <SeletorEmpresa empresas={empresas} valor={t.workspace_id} onChange={(workspace_id) => m({ workspace_id })} />
          </label>
          <label>
            <span className="field-label">Etapa</span>
            <select className="field" value={t.status} onChange={(e) => m({ status: e.target.value })}>
              {ETAPAS.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </select>
          </label>
          <label>
            <span className="field-label">Prazo</span>
            <input type="date" className="field" value={t.prazo ?? ""} onChange={(e) => m({ prazo: e.target.value })} />
          </label>
          <label>
            <span className="field-label">Responsável</span>
            <input className="field" list="pessoas" value={t.responsavel ?? ""} onChange={(e) => m({ responsavel: e.target.value })} placeholder="Quem faz" />
            <datalist id="pessoas">{pessoas.map((p) => <option key={p} value={p} />)}</datalist>
          </label>
          <label className="col-span-2">
            <span className="field-label">Detalhes</span>
            <textarea className="field" rows={3} value={t.descricao ?? ""} onChange={(e) => m({ descricao: e.target.value })} placeholder="Links, combinados, o que falta" />
          </label>
          {!leitura && (
            <div className="col-span-2 rounded-xl px-3.5 py-3" style={{ background: "var(--fill)" }}>
              <Interruptor ligado={t.visivel_cliente} onChange={(visivel_cliente) => m({ visivel_cliente })}
                rotulo="Mostrar para o cliente" descricao="Desligado, a tarefa fica só para a agência." />
            </div>
          )}
        </fieldset>
      </form>
    </Folha>
  );
}
