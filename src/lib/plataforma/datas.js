/** Datas em horário LOCAL (evita o off-by-one do toISOString em UTC). */
const p2 = (n) => String(n).padStart(2, "0");

export function iso(d) {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}
export function deISO(s) {
  const [a, m, d] = s.split("-").map(Number);
  return new Date(a, m - 1, d);
}
export const hoje = () => iso(new Date());
export function somarDias(s, n) {
  const d = deISO(s);
  d.setDate(d.getDate() + n);
  return iso(d);
}
export const daqui = (n) => somarDias(hoje(), n);
export function inicioDoMes(s = hoje()) {
  const d = deISO(s);
  return iso(new Date(d.getFullYear(), d.getMonth(), 1));
}

const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MES_LONGO = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export function diaMes(s) {
  const d = deISO(s);
  return `${d.getDate()} ${MES[d.getMonth()]}`;
}
/** "Hoje", "Amanhã", "Ontem", "sexta" (próximos 6 dias) ou "12 jan". */
export function dataCurta(s) {
  if (!s) return "Sem data";
  const h = hoje();
  if (s === h) return "Hoje";
  if (s === somarDias(h, 1)) return "Amanhã";
  if (s === somarDias(h, -1)) return "Ontem";
  if (s > h && s <= somarDias(h, 6)) return SEMANA[deISO(s).getDay()];
  const d = deISO(s);
  const ano = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : "";
  return `${d.getDate()} ${MES[d.getMonth()]}${ano}`;
}
export function dataLonga(s = hoje()) {
  const d = deISO(s);
  return `${SEMANA[d.getDay()]}, ${d.getDate()} de ${MES_LONGO[d.getMonth()]}`;
}
export function mesAno(d) {
  const m = MES_LONGO[d.getMonth()];
  return `${m[0].toUpperCase()}${m.slice(1)} de ${d.getFullYear()}`;
}
/** Data e hora locais de um timestamp ISO. */
export function partes(ts) {
  const d = new Date(ts);
  return { data: iso(d), hora: `${p2(d.getHours())}:${p2(d.getMinutes())}` };
}
export function juntar(data, hora) {
  const [h, m] = (hora || "09:00").split(":").map(Number);
  const d = deISO(data);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}
export function haQuanto(ts) {
  if (!ts) return "";
  const min = Math.round((Date.now() - new Date(ts).getTime()) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  if (d < 30) return `há ${d} ${d === 1 ? "dia" : "dias"}`;
  return dataCurta(iso(new Date(ts)));
}

export const reais = (n, casas = 0) =>
  (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: casas, maximumFractionDigits: casas });
export const inteiro = (n) => Math.round(Number(n) || 0).toLocaleString("pt-BR");
