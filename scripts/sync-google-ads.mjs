#!/usr/bin/env node
/**
 * sync-google-ads.mjs — puxa o Google Ads do Supermetrics e manda para a plataforma.
 *
 * Existe porque a Google Ads API continua barrada (o acesso agora depende de
 * uma solicitação no Google Cloud que só o dono da conta pode fazer) e porque
 * o deploy da Edge Function equivalente depende de permissões que nem sempre
 * estão disponíveis. Isto roda em qualquer lugar que tenha Node e rede —
 * inclusive numa rotina agendada na nuvem.
 *
 * Uso:
 *   SUPERMETRICS_API_KEY=... GOOGLE_ADS_WEBHOOK_SECRET=... node scripts/sync-google-ads.mjs [dias]
 *
 * Nenhum segredo mora neste arquivo: o repositório é público.
 *
 * A janela padrão é de 14 dias, não só ontem — conversão no Google é
 * retroativa, e o número de ontem ainda muda depois. Reenviar é inofensivo:
 * a chave (loja, data, conta, campanha) faz upsert do lado da plataforma.
 */

const SUPERMETRICS = "https://api.supermetrics.com/v2/query/data/json";
const WEBHOOK = "https://zkdeczpqvybswawrxaxk.supabase.co/functions/v1/google-ads-webhook";
const DS_USER = process.env.SUPERMETRICS_DS_USER ?? "evsestrategias@gmail.com";

const CONTAS = [
  { id: "5549722788", nome: "Estilus Ótica" },
  { id: "9361533015", nome: "Estilus Select" },
];

// Ordem pedida à API — a resposta vem alinhada a ela.
const CAMPOS = [
  "Date", "CampaignID", "Campaignname",
  "Impressions", "Clicks", "Cost", "Conversions", "ConversionValue",
];

const API_KEY = process.env.SUPERMETRICS_API_KEY;
const WEBHOOK_SECRET = process.env.GOOGLE_ADS_WEBHOOK_SECRET;
const DIAS = Number(process.argv[2] ?? 14);

if (!API_KEY || !WEBHOOK_SECRET) {
  console.error("Faltam SUPERMETRICS_API_KEY e/ou GOOGLE_ADS_WEBHOOK_SECRET no ambiente.");
  process.exit(1);
}

const iso = (d) => d.toISOString().slice(0, 10);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

const hoje = new Date();
const fim = iso(hoje);
const inicio = iso(new Date(hoje.getTime() - DIAS * 86400_000));

/** Linhas diárias por campanha de uma conta. */
async function buscar(accountId) {
  const consulta = {
    ds_id: "AW",
    ds_accounts: accountId,
    ds_user: DS_USER,
    date_range_type: "custom",
    start_date: inicio,
    end_date: fim,
    fields: CAMPOS.join(","),
    max_rows: 10000,
  };

  // Chave no header, não no `json=`: a URL inteira acaba em log de servidor.
  const url = `${SUPERMETRICS}?json=${encodeURIComponent(JSON.stringify(consulta))}`;
  const resp = await fetch(url, { headers: { Authorization: `Bearer ${API_KEY}` } });
  const corpo = await resp.json().catch(() => ({}));

  if (!resp.ok || corpo?.error) {
    const e = corpo?.error;
    throw new Error(`Supermetrics: ${e?.description ?? e?.message ?? `HTTP ${resp.status}`}`);
  }

  // Vem { data: [[cabeçalho], [linha], ...] }. Em vez de assumir que a
  // primeira linha é cabeçalho, ficamos só com as que começam por uma data.
  return (corpo.data ?? [])
    .filter((r) => Array.isArray(r) && /^\d{4}-\d{2}-\d{2}/.test(String(r[0])))
    .map((r) => ({
      date: String(r[0]).slice(0, 10),
      campaign_id: String(r[1]).trim(),
      campaign_name: String(r[2] ?? "(sem nome)"),
      impressions: Math.round(num(r[3])),
      clicks: Math.round(num(r[4])),
      cost: Number(num(r[5]).toFixed(2)),
      conversions: num(r[6]),
      // A conta Select não devolve valor de conversão; o histórico sempre usou
      // o número de conversões no lugar, e manter isso evita degrau no gráfico.
      conversion_value: num(r[7]) || num(r[6]),
    }))
    .filter((l) => l.campaign_id);
}

async function enviar(accountId, rows) {
  const resp = await fetch(WEBHOOK, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-webhook-secret": WEBHOOK_SECRET },
    body: JSON.stringify({ account_id: accountId, rows }),
  });
  const corpo = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(`Plataforma: ${corpo?.error ?? `HTTP ${resp.status}`}`);
  return corpo;
}

let falhas = 0;

for (const conta of CONTAS) {
  try {
    const rows = await buscar(conta.id);
    if (!rows.length) {
      console.log(`${conta.nome}: nenhuma linha no período — nada a fazer.`);
      continue;
    }
    const r = await enviar(conta.id, rows);
    const dias = new Set(rows.map((l) => l.date)).size;
    console.log(`${conta.nome}: ${dias} dias, ${r.linhas} linhas em ${r.lojas} loja(s) (${r.periodo.de} → ${r.periodo.ate})`);
  } catch (err) {
    // Uma conta com problema não pode impedir a outra de atualizar.
    falhas++;
    console.error(`${conta.nome}: FALHOU — ${err.message}`);
  }
}

// Sai com erro se tudo falhou, para a rotina sinalizar em vez de passar batido.
if (falhas === CONTAS.length) process.exit(1);
