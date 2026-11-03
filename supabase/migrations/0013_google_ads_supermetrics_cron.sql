-- ── Google Ads diário via Supermetrics ───────────────────────────────────
--
-- A integração oficial (google-ads-sync, migration 0009) depende de acesso à
-- Google Ads API, que exige solicitação no Google Cloud. O Supermetrics já tem
-- as duas contas conectadas, então este cron usa ele enquanto isso.
--
-- As duas podem conviver: ambas escrevem no mesmo `google_ads_cache` com a
-- mesma chave única, então quem rodar por último simplesmente sobrescreve com
-- o mesmo número. Quando a API oficial entrar, basta remover este agendamento:
--   select cron.unschedule('google-ads-supermetrics-diario');
--
-- Pré-requisitos (uma vez, no SQL Editor):
--   select vault.create_secret('<publishable key do projeto>', 'edge_anon_key');
--   select vault.create_secret('<segredo aleatório>', 'google_cron_secret');
-- O mesmo valor de google_cron_secret precisa ir para os Secrets das Edge
-- Functions como CRON_SECRET, senão a function recusa a chamada do cron.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 06:40 BRT (09:40 UTC) — depois que o Google fecha os números do dia anterior
-- e antes de a loja abrir, para a dashboard já estar certa quando alguém olhar.
select cron.unschedule('google-ads-supermetrics-diario')
  where exists (select 1 from cron.job where jobname = 'google-ads-supermetrics-diario');

select cron.schedule(
  'google-ads-supermetrics-diario',
  '40 9 * * *',
  $$
  select net.http_post(
    url     := 'https://zkdeczpqvybswawrxaxk.supabase.co/functions/v1/google-ads-supermetrics-sync',
    headers := jsonb_build_object(
      'Content-Type',   'application/json',
      'Authorization',  'Bearer ' || s.anon_key,
      'x-cron-secret',  s.cron_secret
    ),
    body    := jsonb_build_object('dias', 14)
  )
  from (
    select
      (select decrypted_secret from vault.decrypted_secrets where name = 'edge_anon_key')      as anon_key,
      (select decrypted_secret from vault.decrypted_secrets where name = 'google_cron_secret') as cron_secret
  ) s
  where s.anon_key is not null and s.cron_secret is not null;
  $$
);

comment on extension pg_cron is
  'Agendamentos do projeto. google-ads-supermetrics-diario: puxa 14 dias do Google Ads via Supermetrics todo dia às 06:40 BRT.';
