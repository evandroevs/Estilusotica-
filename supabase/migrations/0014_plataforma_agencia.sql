-- =============================================================
-- Plataforma da agência
-- =============================================================
-- A dash deixa de ser de uma empresa só e passa a ser a plataforma da
-- agência: várias empresas (workspaces), com tarefas, agenda e mapas
-- mentais, e a possibilidade de o cliente entrar com login próprio e ver
-- só a empresa dele.
--
-- O que entra:
--   1. papel "cliente" em workspace_members (só leitura do que é dele)
--   2. empresa_perfis (cor, segmento) e empresa_notas (anotações internas)
--   3. tarefas, reunioes, mapas_mentais
--   4. criar_empresa() — criar empresa nova sem passar por cadastro
--   5. convites — link de acesso do cliente
--   6. travas: quem é "cliente" não escreve em products / leads / CAPI
--
-- Tudo aditivo: nenhuma tabela ou coluna existente muda de significado.
-- Pode rodar mais de uma vez.
-- =============================================================

-- ── 1. Papel "cliente" ───────────────────────────────────────

alter table public.workspace_members
  drop constraint if exists workspace_members_role_check;
alter table public.workspace_members
  add constraint workspace_members_role_check
  check (role in ('owner', 'member', 'cliente'));

comment on column public.workspace_members.role is
  'owner/member = equipe da agência (lê e escreve). cliente = dono da empresa atendida (só lê o que foi marcado como visível).';

-- Papel do usuário logado numa empresa. SECURITY DEFINER para poder ser
-- usada em policies sem recursão de RLS (mesmo motivo de current_workspace_id).
create or replace function public.papel_na_empresa(p_ws uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
    from public.workspace_members
   where workspace_id = p_ws
     and user_id = auth.uid()
   limit 1
$$;

create or replace function public.eh_equipe(p_ws uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.papel_na_empresa(p_ws) in ('owner', 'member'), false)
$$;

create or replace function public.eh_membro(p_ws uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.papel_na_empresa(p_ws) is not null
$$;

grant execute on function public.papel_na_empresa(uuid) to authenticated;
grant execute on function public.eh_equipe(uuid)        to authenticated;
grant execute on function public.eh_membro(uuid)        to authenticated;

create or replace function public.tocar_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ── 2. Perfil e anotações da empresa ─────────────────────────

create table if not exists public.empresa_perfis (
  workspace_id uuid        primary key references public.workspaces (id) on delete cascade,
  cor          text        not null default 'indigo',
  segmento     text        not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
comment on table public.empresa_perfis is
  'Identidade visual da empresa na plataforma (cor e segmento). O cliente também lê.';

-- Separada do perfil de propósito: anotação interna da agência não pode
-- chegar ao cliente, e RLS é por linha, não por coluna.
create table if not exists public.empresa_notas (
  workspace_id uuid        primary key references public.workspaces (id) on delete cascade,
  texto        text        not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
comment on table public.empresa_notas is
  'Anotações internas da agência sobre a empresa. Só a equipe lê e escreve.';

alter table public.empresa_perfis enable row level security;
alter table public.empresa_notas  enable row level security;

drop policy if exists "empresa_perfis: membros leem"   on public.empresa_perfis;
drop policy if exists "empresa_perfis: equipe escreve" on public.empresa_perfis;
create policy "empresa_perfis: membros leem"
  on public.empresa_perfis for select
  to authenticated using (public.eh_membro(workspace_id));
create policy "empresa_perfis: equipe escreve"
  on public.empresa_perfis for all
  to authenticated
  using      (public.eh_equipe(workspace_id))
  with check (public.eh_equipe(workspace_id));

drop policy if exists "empresa_notas: so equipe" on public.empresa_notas;
create policy "empresa_notas: so equipe"
  on public.empresa_notas for all
  to authenticated
  using      (public.eh_equipe(workspace_id))
  with check (public.eh_equipe(workspace_id));

drop trigger if exists empresa_perfis_updated on public.empresa_perfis;
create trigger empresa_perfis_updated before update on public.empresa_perfis
  for each row execute function public.tocar_updated_at();
drop trigger if exists empresa_notas_updated on public.empresa_notas;
create trigger empresa_notas_updated before update on public.empresa_notas
  for each row execute function public.tocar_updated_at();

-- ── 3. Tarefas ───────────────────────────────────────────────

create table if not exists public.tarefas (
  id              uuid             primary key default gen_random_uuid(),
  workspace_id    uuid             not null references public.workspaces (id) on delete cascade,
  titulo          text             not null check (char_length(titulo) between 1 and 300),
  descricao       text             not null default '',
  status          text             not null default 'fazer'
                                   check (status in ('fazer', 'andamento', 'aguardando', 'feito')),
  prazo           date,
  responsavel     text             not null default '',
  visivel_cliente boolean          not null default true,
  ordem           double precision not null default 0,   -- posição dentro da coluna do quadro
  concluida_em    timestamptz,
  criada_por      uuid             default auth.uid() references auth.users (id) on delete set null,
  created_at      timestamptz      not null default now(),
  updated_at      timestamptz      not null default now()
);
comment on table public.tarefas is
  'Tarefas da agência por empresa (quadro e lista). visivel_cliente=false fica só para a equipe.';

create index if not exists tarefas_ws_idx on public.tarefas (workspace_id, status, ordem);

alter table public.tarefas enable row level security;

drop policy if exists "tarefas: leitura"        on public.tarefas;
drop policy if exists "tarefas: equipe escreve" on public.tarefas;
create policy "tarefas: leitura"
  on public.tarefas for select
  to authenticated
  using (public.eh_equipe(workspace_id) or (visivel_cliente and public.eh_membro(workspace_id)));
create policy "tarefas: equipe escreve"
  on public.tarefas for all
  to authenticated
  using      (public.eh_equipe(workspace_id))
  with check (public.eh_equipe(workspace_id));

drop trigger if exists tarefas_updated on public.tarefas;
create trigger tarefas_updated before update on public.tarefas
  for each row execute function public.tocar_updated_at();

-- ── 4. Reuniões ──────────────────────────────────────────────

create table if not exists public.reunioes (
  id              uuid        primary key default gen_random_uuid(),
  workspace_id    uuid        not null references public.workspaces (id) on delete cascade,
  titulo          text        not null check (char_length(titulo) between 1 and 300),
  inicio          timestamptz not null,
  duracao_min     integer     not null default 45 check (duracao_min between 5 and 1440),
  local           text        not null default '',   -- link da chamada ou endereço
  pauta           text        not null default '',
  visivel_cliente boolean     not null default true,
  criada_por      uuid        default auth.uid() references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
comment on table public.reunioes is
  'Agenda de reuniões da agência por empresa.';

create index if not exists reunioes_ws_idx on public.reunioes (workspace_id, inicio);

alter table public.reunioes enable row level security;

drop policy if exists "reunioes: leitura"        on public.reunioes;
drop policy if exists "reunioes: equipe escreve" on public.reunioes;
create policy "reunioes: leitura"
  on public.reunioes for select
  to authenticated
  using (public.eh_equipe(workspace_id) or (visivel_cliente and public.eh_membro(workspace_id)));
create policy "reunioes: equipe escreve"
  on public.reunioes for all
  to authenticated
  using      (public.eh_equipe(workspace_id))
  with check (public.eh_equipe(workspace_id));

drop trigger if exists reunioes_updated on public.reunioes;
create trigger reunioes_updated before update on public.reunioes
  for each row execute function public.tocar_updated_at();

-- ── 5. Mapas mentais ─────────────────────────────────────────
-- workspace_id nulo = mapa da agência, sem empresa: só quem criou enxerga.

create table if not exists public.mapas_mentais (
  id              uuid        primary key default gen_random_uuid(),
  workspace_id    uuid        references public.workspaces (id) on delete cascade,
  titulo          text        not null default 'Sem título',
  doc             jsonb       not null default '{}'::jsonb,   -- nós, notas e textos (ver src/lib/mapa/modelo.js)
  resumo          text        not null default '',            -- linha para a lista, sem precisar abrir o doc
  favorito        boolean     not null default false,
  visivel_cliente boolean     not null default false,
  criado_por      uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
comment on table public.mapas_mentais is
  'Quadros de mapa mental. O desenho inteiro fica em doc (jsonb).';

create index if not exists mapas_ws_idx on public.mapas_mentais (workspace_id, updated_at desc);

alter table public.mapas_mentais enable row level security;

drop policy if exists "mapas: leitura"  on public.mapas_mentais;
drop policy if exists "mapas: criar"    on public.mapas_mentais;
drop policy if exists "mapas: alterar"  on public.mapas_mentais;
drop policy if exists "mapas: apagar"   on public.mapas_mentais;
create policy "mapas: leitura"
  on public.mapas_mentais for select
  to authenticated
  using (
    (workspace_id is null and criado_por = auth.uid())
    or public.eh_equipe(workspace_id)
    or (visivel_cliente and public.eh_membro(workspace_id))
  );
create policy "mapas: criar"
  on public.mapas_mentais for insert
  to authenticated
  with check (criado_por = auth.uid() and (workspace_id is null or public.eh_equipe(workspace_id)));
create policy "mapas: alterar"
  on public.mapas_mentais for update
  to authenticated
  using      ((workspace_id is null and criado_por = auth.uid()) or public.eh_equipe(workspace_id))
  with check ((workspace_id is null and criado_por = auth.uid()) or public.eh_equipe(workspace_id));
create policy "mapas: apagar"
  on public.mapas_mentais for delete
  to authenticated
  using ((workspace_id is null and criado_por = auth.uid()) or public.eh_equipe(workspace_id));

drop trigger if exists mapas_updated on public.mapas_mentais;
create trigger mapas_updated before update on public.mapas_mentais
  for each row execute function public.tocar_updated_at();

-- ── 6. Criar empresa ─────────────────────────────────────────
-- Antes, empresa nova só nascia no cadastro de usuário (trigger) ou por SQL.

create or replace function public.criar_empresa(
  p_nome     text,
  p_segmento text default '',
  p_cor      text default 'indigo'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  ws   uuid;
  nome text := nullif(btrim(p_nome), '');
begin
  if auth.uid() is null then
    raise exception 'Faça login para criar uma empresa.' using errcode = '28000';
  end if;
  if nome is null then
    raise exception 'Informe o nome da empresa.' using errcode = '22023';
  end if;
  -- Só quem já é da equipe de alguma empresa cria outras (cliente convidado, não).
  if not exists (
    select 1 from public.workspace_members
     where user_id = auth.uid() and role in ('owner', 'member')
  ) then
    raise exception 'Seu acesso não permite criar empresas.' using errcode = '42501';
  end if;

  insert into public.workspaces (nome, owner_id)
  values (left(nome, 120), auth.uid())
  returning id into ws;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (ws, auth.uid(), 'owner');

  insert into public.empresa_perfis (workspace_id, cor, segmento)
  values (ws, coalesce(nullif(btrim(p_cor), ''), 'indigo'), coalesce(btrim(p_segmento), ''));

  return ws;
end;
$$;

revoke all on function public.criar_empresa(text, text, text) from public;
grant execute on function public.criar_empresa(text, text, text) to authenticated;

-- ── 7. Convites (link de acesso do cliente) ──────────────────

create table if not exists public.convites (
  token        uuid        primary key default gen_random_uuid(),
  workspace_id uuid        not null references public.workspaces (id) on delete cascade,
  papel        text        not null default 'cliente' check (papel in ('cliente', 'member')),
  criado_por   uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  criado_em    timestamptz not null default now(),
  expira_em    timestamptz not null default now() + interval '14 days',
  usado_por    uuid        references auth.users (id) on delete set null,
  usado_em     timestamptz
);
comment on table public.convites is
  'Convites de acesso a uma empresa. O token vai no link; vale uma vez e expira.';

alter table public.convites enable row level security;

drop policy if exists "convites: so equipe" on public.convites;
create policy "convites: so equipe"
  on public.convites for all
  to authenticated
  using      (public.eh_equipe(workspace_id))
  with check (public.eh_equipe(workspace_id) and criado_por = auth.uid());

-- Quem abre o link (ainda sem conta) precisa saber para qual empresa é o
-- convite e se ele ainda vale. Não devolve mais nada.
create or replace function public.ver_convite(p_token uuid)
returns table (empresa text, valido boolean)
language sql
stable
security definer
set search_path = public
as $$
  select w.nome, (c.usado_em is null and c.expira_em > now())
    from public.convites c
    join public.workspaces w on w.id = c.workspace_id
   where c.token = p_token
$$;

revoke all on function public.ver_convite(uuid) from public;
grant execute on function public.ver_convite(uuid) to anon, authenticated;

-- Para quem já tem conta: aceita o convite e entra na empresa.
create or replace function public.aceitar_convite(p_token uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  conv public.convites%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Faça login para aceitar o convite.' using errcode = '28000';
  end if;

  select * into conv
    from public.convites
   where token = p_token and usado_em is null and expira_em > now()
     for update;
  if not found then
    raise exception 'Convite inválido ou vencido.' using errcode = '22023';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (conv.workspace_id, auth.uid(), conv.papel)
  on conflict (workspace_id, user_id) do nothing;

  update public.convites set usado_por = auth.uid(), usado_em = now() where token = conv.token;
  return conv.workspace_id;
end;
$$;

revoke all on function public.aceitar_convite(uuid) from public;
grant execute on function public.aceitar_convite(uuid) to authenticated;

-- Cadastro: quem chega por convite entra direto na empresa convidada, sem
-- ganhar um workspace próprio vazio (que o faria parecer "dono" de uma
-- empresa em branco). Sem convite válido, tudo segue como antes.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  ws   uuid;
  tok  text := new.raw_user_meta_data ->> 'convite';
  conv public.convites%rowtype;
begin
  if tok ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into conv
      from public.convites
     where token = tok::uuid and usado_em is null and expira_em > now()
       for update;
    if found then
      insert into public.workspace_members (workspace_id, user_id, role)
      values (conv.workspace_id, new.id, conv.papel);
      update public.convites set usado_por = new.id, usado_em = now() where token = conv.token;
      return new;
    end if;
  end if;

  insert into public.workspaces (nome, owner_id)
  values (
    coalesce(nullif(new.raw_user_meta_data ->> 'workspace_name', ''), 'Meu Workspace'),
    new.id
  )
  returning id into ws;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (ws, new.id, 'owner');

  return new;
end;
$$;

-- ── 8. Travas para o papel "cliente" ─────────────────────────
-- As policies antigas dessas tabelas dão escrita a qualquer membro. Uma
-- policy RESTRICTIVE soma (AND) às existentes: a equipe continua igual e o
-- cliente passa a só ler. As tabelas são conferidas uma a uma porque nem
-- todo ambiente tem todas as migrations aplicadas.

do $$
declare
  t text;
begin
  foreach t in array array['products', 'leads', 'meta_capi_connections'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists "cliente nao insere" on public.%I', t);
      execute format('drop policy if exists "cliente nao altera" on public.%I', t);
      execute format('drop policy if exists "cliente nao apaga"  on public.%I', t);
      execute format(
        'create policy "cliente nao insere" on public.%I as restrictive for insert to authenticated with check (public.eh_equipe(workspace_id))', t);
      execute format(
        'create policy "cliente nao altera" on public.%I as restrictive for update to authenticated using (public.eh_equipe(workspace_id)) with check (public.eh_equipe(workspace_id))', t);
      execute format(
        'create policy "cliente nao apaga" on public.%I as restrictive for delete to authenticated using (public.eh_equipe(workspace_id))', t);
    end if;
  end loop;
end $$;

-- Renomear a empresa: antes só o dono (owner_id). Agora qualquer um da equipe.
drop policy if exists "workspaces: equipe update" on public.workspaces;
create policy "workspaces: equipe update"
  on public.workspaces for update
  to authenticated
  using      (public.eh_equipe(id))
  with check (public.eh_equipe(id));

-- PostgREST guarda o esquema em cache: avisa para recarregar já.
notify pgrst, 'reload schema';
