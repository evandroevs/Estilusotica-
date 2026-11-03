/**
 * google-ads-supermetrics-sync — Google Ads no dashboard sem passar pela API do Google.
 *
 * A integração oficial (google-ads-sync) depende de acesso à Google Ads API,
 * que exige uma solicitação no Google Cloud. O Supermetrics já tem as duas
 * contas conectadas, então esta function pergunta a ele e grava direto no
 * `google_ads_cache` — sem navegador, sem export manual, sem aprovação.
 *
 * Chamada de dois jeitos:
 *   • Cron (header x-cron-secret == CRON_SECRET) — é o modo normal, diário.
 *   • À mão, com JWT de usuário, para forçar uma atualização na hora.
 *
 * Body (JSON, opcional):
 *   { dias: 14 }                           // janela padrão
 *   { date_start: "...", date_stop: "..." } // intervalo específico
 *
 * A janela é de 14 dias de propósito: conversão no Google é retroativa, o
 * número de ontem ainda muda depois. Reenviar é inofensivo — a chave única
 * (loja, data, conta, campanha) faz upsert.
 *
 * Secrets: SUPERMETRICS_API_KEY, CRON_SECRET.
 */
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { resolveTenant, CORS_HEADERS, jsonResponse } from "../_shared/tenant.ts";

const SUPERMETRICS_URL = "https://api.supermetrics.com/enterprise/v2/query/data/json";
const DS_ID = "AW";                // Google Ads
const REPORT_TYPE = "Campaign";    // uma linha por campanha por dia
const JANELA_PADRAO = 14;

/** Ordem exata pedida ao Supermetrics — a resposta vem alinhada a ela. */
const CAMPOS = [
  "Date", "CampaignID", "Campaignname",
  "Impressions", "Clicks", "Cost", "Conversions", "ConversionValue",
] as const;

interface LinhaSM {
  date: string;
  campaign_id: string;
  campaign_name: string;
  impressions: number;
  clicks: number;
  cost: number;
  conversions: number;
  conversion_value: number;
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

function dataISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Consulta uma conta no Supermetrics e devolve as linhas já normalizadas. */
async function buscarConta(
  apiKey: string,
  accountId: string,
  start: string,
  end: string,
): Promise<LinhaSM[]> {
  const payload = {
    ds_id: DS_ID,
    ds_accounts: accountId,
    start_date: start,
    end_date: end,
    fields: CAMPOS.join(","),
    settings: { report_type: REPORT_TYPE },
    max_rows: 10000,
  };

  // Chave no header, não na query string: URL vai parar em log de servidor.
  const resp = await fetch(SUPERMETRICS_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const corpo = await resp.json().catch(() => ({}));
  if (!resp.ok || corpo?.error) {
    const msg = corpo?.error?.message ?? corpo?.error ?? `HTTP ${resp.status}`;
    throw new Error(`Supermetrics recusou a conta ${accountId}: ${msg}`);
  }

  // O endpoint /json devolve { data: [[...]] }. A primeira linha pode ser o
  // cabeçalho — detectamos pelo conteúdo em vez de confiar em no_headers.
  const bruto: unknown[][] = corpo?.data ?? [];
  const linhas = bruto.filter((r) => Array.isArray(r) && r.length >= CAMPOS.length);
  const semCabecalho = linhas.filter((r) => /^\d{4}-\d{2}-\d{2}/.test(String(r[0])));

  return semCabecalho.map((r) => ({
    date:             String(r[0]).slice(0, 10),
    campaign_id:      String(r[1]).trim(),
    campaign_name:    String(r[2] ?? "(sem nome)"),
    impressions:      Math.round(num(r[3])),
    clicks:           Math.round(num(r[4])),
    cost:             Number(num(r[5]).toFixed(2)),
    conversions:      num(r[6]),
    // A conta Select não devolve valor de conversão; o histórico sempre usou
    // o número de conversões no lugar, e manter isso evita um degrau no gráfico.
    conversion_value: num(r[7]) || num(r[6]),
  })).filter((l) => l.date && l.campaign_id);
}

/** Workspaces já vinculados a uma conta do Google (o vínculo vem do histórico). */
async function workspacesDaConta(db: SupabaseClient, accountId: string): Promise<string[]> {
  const { data, error } = await db
    .from("google_ads_cache")
    .select("workspace_id")
    .eq("account_id", accountId);
  if (error) throw new Error(error.message);
  return [...new Set((data ?? []).map((r) => r.workspace_id as string))];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  try {
    const apiKey = Deno.env.get("SUPERMETRICS_API_KEY");
    if (!apiKey) {
      return jsonResponse({ error: "Secret SUPERMETRICS_API_KEY não configurado." }, 500);
    }

    let body: { dias?: number; date_start?: string; date_stop?: string } = {};
    try { body = await req.json(); } catch { /* body vazio = janela padrão */ }

    const hoje = new Date();
    const fim = body.date_stop ?? dataISO(hoje);
    const inicio = body.date_start ?? dataISO(
      new Date(hoje.getTime() - (body.dias ?? JANELA_PADRAO) * 86400_000),
    );

    const cronSecret = Deno.env.get("CRON_SECRET");
    const ehCron = Boolean(cronSecret) && req.headers.get("x-cron-secret") === cronSecret;

    // Cron roda sem usuário; chamada manual exige JWT e só mexe na loja ativa.
    const db = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    if (!ehCron) await resolveTenant(req);

    // Contas a sincronizar: as que já existem no cache. Conta nova entra
    // sozinha assim que tiver a primeira linha gravada (ver google-ads-webhook).
    const { data: contas, error: contasErr } = await db
      .from("google_ads_cache")
      .select("account_id");
    if (contasErr) throw new Error(contasErr.message);

    const accountIds = [...new Set((contas ?? []).map((c) => c.account_id as string))];
    if (!accountIds.length) {
      return jsonResponse({ error: "Nenhuma conta do Google no cache para sincronizar." }, 409);
    }

    const resultados: unknown[] = [];

    for (const accountId of accountIds) {
      try {
        const linhas = await buscarConta(apiKey, accountId, inicio, fim);
        const workspaces = await workspacesDaConta(db, accountId);

        if (!linhas.length || !workspaces.length) {
          resultados.push({ account_id: accountId, linhas: 0, nota: "sem dados no período" });
          continue;
        }

        const registros = workspaces.flatMap((workspace_id) =>
          linhas.map((l) => ({ workspace_id, account_id: accountId, ...l, synced_at: new Date().toISOString() }))
        );

        const { error: upErr } = await db
          .from("google_ads_cache")
          .upsert(registros, { onConflict: "workspace_id,date,account_id,campaign_id" });
        if (upErr) throw new Error(upErr.message);

        resultados.push({
          account_id: accountId,
          lojas: workspaces.length,
          dias: new Set(linhas.map((l) => l.date)).size,
          linhas: registros.length,
        });
      } catch (err) {
        // Uma conta com problema não pode impedir a outra de atualizar.
        resultados.push({ account_id: accountId, erro: (err as Error).message });
      }
    }

    const falhas = resultados.filter((r) => (r as { erro?: string }).erro);
    return jsonResponse(
      { ok: falhas.length === 0, periodo: { de: inicio, ate: fim }, resultados },
      falhas.length && falhas.length === resultados.length ? 502 : 200,
    );
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 500;
    return jsonResponse({ error: (err as Error).message ?? String(err) }, status);
  }
});
