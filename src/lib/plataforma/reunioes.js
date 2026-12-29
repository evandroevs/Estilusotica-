/** Reuniões: regras (sem interface). */
import { hoje, juntar } from "./datas";

export function reuniaoNova(empresaId, data = hoje(), hora = "10:00") {
  return { id: "", workspace_id: empresaId ?? "", titulo: "", inicio: juntar(data, hora), duracao_min: 45, local: "", pauta: "", visivel_cliente: true };
}

/** Reuniões que ainda não terminaram, da mais próxima para a mais distante. */
export function proximas(reunioes) {
  const agora = Date.now();
  return reunioes
    .filter((r) => new Date(r.inicio).getTime() + (r.duracao_min || 0) * 60000 >= agora)
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
}

export const ehLink = (s) => /^https?:\/\//i.test(s || "");
