/** Janela de criar/editar reunião. As regras ficam em lib/plataforma/reunioes.js. */
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { juntar, partes } from "../../lib/plataforma/datas";
import { novoId } from "../../lib/plataforma/repo";
import { useRemoverReuniao, useSalvarReuniao } from "../../hooks/usePlataforma";
import { Folha, Interruptor, SeletorEmpresa } from "./ui";

export function FolhaReuniao({ reuniao, empresas, onFechar }) {
  const salvar = useSalvarReuniao();
  const remover = useRemoverReuniao();
  const p = partes(reuniao.inicio);
  const [r, setR] = useState(() => ({ ...reuniao, workspace_id: reuniao.workspace_id || empresas[0]?.id || "", data: p.data, hora: p.hora }));
  const m = (x) => setR((y) => ({ ...y, ...x }));
  const nova = !reuniao.id;
  const leitura = empresas.find((e) => e.id === r.workspace_id)?.papel === "cliente";

  function enviar(e) {
    e.preventDefault();
    const titulo = r.titulo.trim();
    if (!titulo || !r.workspace_id || !r.data) return;
    const { data, hora, ...resto } = r;
    salvar.mutate({ ...resto, id: r.id || novoId(), titulo, inicio: juntar(data, hora), duracao_min: Number(r.duracao_min) || 45 });
    onFechar();
  }

  return (
    <Folha titulo={nova ? "Nova reunião" : leitura ? "Reunião" : "Editar reunião"} onFechar={onFechar}
      rodape={leitura ? <button type="button" className="b b-soft ml-auto" onClick={onFechar}>Fechar</button> : <>
        {!nova && <button type="button" className="b b-danger" onClick={() => { if (window.confirm("Apagar esta reunião?")) { remover.mutate(r.id); onFechar(); } }}><Trash2 size={14} />Apagar</button>}
        <button type="button" className="b b-soft ml-auto" onClick={onFechar}>Cancelar</button>
        <button type="submit" form="form-reuniao" className="b b-primary" disabled={!r.titulo.trim() || !r.workspace_id}>Salvar</button>
      </>}>
      <form id="form-reuniao" onSubmit={enviar} className="grid grid-cols-6 gap-x-3 gap-y-4">
        <fieldset disabled={leitura} className="contents">
          <label className="col-span-6">
            <span className="field-label">Assunto</span>
            <input data-foco className="field" style={{ height: 42, fontSize: 15 }} value={r.titulo} onChange={(e) => m({ titulo: e.target.value })} placeholder="Ex.: Resultado do mês" required />
          </label>
          <label className="col-span-6">
            <span className="field-label">Empresa</span>
            <SeletorEmpresa empresas={empresas} valor={r.workspace_id} onChange={(workspace_id) => m({ workspace_id })} />
          </label>
          <label className="col-span-3 sm:col-span-2">
            <span className="field-label">Dia</span>
            <input type="date" className="field" value={r.data} onChange={(e) => m({ data: e.target.value })} required />
          </label>
          <label className="col-span-3 sm:col-span-2">
            <span className="field-label">Horário</span>
            <input type="time" className="field" value={r.hora} onChange={(e) => m({ hora: e.target.value })} required />
          </label>
          <label className="col-span-6 sm:col-span-2">
            <span className="field-label">Duração</span>
            <select className="field" value={r.duracao_min} onChange={(e) => m({ duracao_min: e.target.value })}>
              {[15, 30, 45, 60, 90, 120].map((d) => <option key={d} value={d}>{d < 60 ? `${d} min` : d === 60 ? "1 hora" : d === 90 ? "1 h 30" : "2 horas"}</option>)}
            </select>
          </label>
          <label className="col-span-6">
            <span className="field-label">Link da chamada ou local</span>
            <input className="field" value={r.local ?? ""} onChange={(e) => m({ local: e.target.value })} placeholder="https://meet.google.com/… ou endereço" />
          </label>
          <label className="col-span-6">
            <span className="field-label">Pauta</span>
            <textarea className="field" rows={3} value={r.pauta ?? ""} onChange={(e) => m({ pauta: e.target.value })} placeholder="O que vamos tratar" />
          </label>
          {!leitura && (
            <div className="col-span-6 rounded-xl px-3.5 py-3" style={{ background: "var(--fill)" }}>
              <Interruptor ligado={r.visivel_cliente} onChange={(visivel_cliente) => m({ visivel_cliente })}
                rotulo="Mostrar para o cliente" descricao="Desligado, a reunião aparece só para a agência." />
            </div>
          )}
        </fieldset>
      </form>
    </Folha>
  );
}
