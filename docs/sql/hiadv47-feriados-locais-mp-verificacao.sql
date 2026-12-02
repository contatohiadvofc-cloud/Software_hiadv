-- HiAdv 47 (02/12/2026)
-- 1) Feriados da comarca: o escritório cadastra feriados estaduais, municipais e suspensões do fórum, e eles entram na contagem de prazo.
-- 2) Meu Processo: no primeiro acesso de cada aparelho, o cliente confirma os 3 primeiros dígitos do CPF.
--    O aparelho recebe uma chave própria (só o hash fica no banco). Link encaminhado não abre em outro aparelho sem o CPF.
--    O app passa a enviar p_token = "<token>.<chave>"; mp_cliente confere as duas partes, então todas as funções do app herdam a regra.

begin;

-- ---------------------------------------------------------------- 1) Feriados da comarca
create table if not exists public.escritorio_feriados (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  dia date not null,
  nome text not null check (length(nome) between 2 and 120),
  criado_por text, criado_em timestamptz not null default now(),
  unique (escritorio_id, dia)
);
alter table public.escritorio_feriados enable row level security;
drop policy if exists escritorio_feriados_ler on public.escritorio_feriados;
create policy escritorio_feriados_ler on public.escritorio_feriados for select to authenticated
  using (escritorio_id = public.meu_escritorio() and public.is_equipe());

create or replace function public.dia_util(p_dia date, p_justica text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select extract(isodow from p_dia) < 6
     and not exists (select 1 from public.feriados f where f.dia = p_dia
                      and (f.abrangencia in ('nacional','suspensao') or (f.abrangencia = 'federal' and p_justica = 'federal')
                           or (f.abrangencia = 'estadual' and p_justica = 'estadual')))
     and not exists (select 1 from public.escritorio_feriados e where e.dia = p_dia and e.escritorio_id = public.meu_escritorio());
$$;

create or replace function public.hiadv_prazo(p_inicio date, p_dias integer, p_contagem text default 'uteis', p_justica text default 'federal', p_disponibilizacao boolean default false)
returns json language plpgsql stable security definer set search_path to 'public' as $function$
declare pub date := p_inicio; fim date; just text := case when p_justica in ('federal', 'estadual', 'trabalho') then p_justica else 'federal' end;
begin
  if not public.is_equipe() then raise exception 'Somente a equipe.'; end if;
  if p_inicio is null or p_dias is null or p_dias < 1 or p_dias > 365 then raise exception 'Informe a data e de 1 a 365 dias.'; end if;
  if p_disponibilizacao then pub := public.hiadv_dias_uteis(p_inicio, 1, just); end if;
  if coalesce(p_contagem, 'uteis') = 'corridos' then
    fim := pub + p_dias;
    while not public.dia_util(fim, just) loop fim := fim + 1; end loop;
  else
    fim := public.hiadv_dias_uteis(pub, p_dias, just);
  end if;
  return json_build_object('ok', true, 'publicacao', pub, 'fim', fim,
    'cobertura_ate', (select max(dia) from public.feriados),
    'pulados', coalesce((select json_agg(json_build_object('dia', x.dia, 'nome', x.nome) order by x.dia) from (
        select f.dia, f.nome from public.feriados f where f.dia > pub and f.dia <= fim and extract(isodow from f.dia) < 6
           and (f.abrangencia in ('nacional', 'suspensao') or f.abrangencia = just)
        union all
        select e.dia, e.nome || ' (comarca)' from public.escritorio_feriados e
         where e.escritorio_id = public.meu_escritorio() and e.dia > pub and e.dia <= fim and extract(isodow from e.dia) < 6) x), '[]'::json));
end $function$;

create or replace function public.hiadv_feriados_locais()
returns json language sql stable security definer set search_path to 'public' as $$
  select coalesce(json_agg(json_build_object('id', id, 'dia', dia, 'nome', nome) order by dia), '[]'::json)
    from public.escritorio_feriados where escritorio_id = public.meu_escritorio() and public.is_equipe() and dia >= current_date - 30
$$;
grant execute on function public.hiadv_feriados_locais() to authenticated;

create or replace function public.hiadv_feriado_local_salvar(p_dia date, p_nome text)
returns json language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.hiadv_sou_gestor() then return json_build_object('ok', false, 'erro', 'Só o Gestor cadastra feriados da comarca.'); end if;
  if p_dia is null or p_dia < current_date - 30 or p_dia > current_date + 800 then return json_build_object('ok', false, 'erro', 'Escolha uma data entre o mês passado e os próximos 2 anos.'); end if;
  if length(btrim(coalesce(p_nome, ''))) < 2 then return json_build_object('ok', false, 'erro', 'Dê um nome ao feriado (ex.: Aniversário de Capinzal).'); end if;
  insert into public.escritorio_feriados (escritorio_id, dia, nome, criado_por)
  values (public.meu_escritorio(), p_dia, left(btrim(p_nome), 120), lower(auth.jwt() ->> 'email'))
  on conflict (escritorio_id, dia) do update set nome = excluded.nome;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (lower(auth.jwt() ->> 'email'), 'prazo', 'cadastrou feriado da comarca', to_char(p_dia, 'DD/MM/YYYY') || ' ' || left(btrim(p_nome), 80), public.meu_escritorio());
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_feriado_local_salvar(date, text) to authenticated;

create or replace function public.hiadv_feriado_local_remover(p_id uuid)
returns json language plpgsql security definer set search_path to 'public' as $$
declare f public.escritorio_feriados;
begin
  if not public.hiadv_sou_gestor() then return json_build_object('ok', false, 'erro', 'Só o Gestor remove feriados da comarca.'); end if;
  delete from public.escritorio_feriados where id = p_id and escritorio_id = public.meu_escritorio() returning * into f;
  if f.id is null then return json_build_object('ok', false, 'erro', 'Feriado não encontrado.'); end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (lower(auth.jwt() ->> 'email'), 'prazo', 'removeu feriado da comarca', to_char(f.dia, 'DD/MM/YYYY') || ' ' || f.nome, f.escritorio_id);
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_feriado_local_remover(uuid) to authenticated;

-- ---------------------------------------------------------------- 2) Meu Processo: confirmação do CPF por aparelho
create table if not exists public.portal_aparelhos (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.portal_links(id) on delete cascade,
  chave_hash text not null unique,
  criado_em timestamptz not null default now(), ultimo_uso timestamptz
);
create table if not exists public.portal_tentativas (
  id bigserial primary key,
  link_id uuid not null references public.portal_links(id) on delete cascade,
  em timestamptz not null default now()
);
create index if not exists portal_tentativas_link on public.portal_tentativas (link_id, em);
alter table public.portal_aparelhos enable row level security;
alter table public.portal_tentativas enable row level security;
revoke all on public.portal_aparelhos, public.portal_tentativas from anon, authenticated;

-- Link + aparelho. Cliente sem CPF cadastrado não tem o que conferir: o link sozinho continua valendo.
create or replace function public.mp_link(p_token text)
returns public.portal_links language plpgsql security definer set search_path to 'public' as $$
declare l public.portal_links; t text := split_part(coalesce(p_token, ''), '.', 1);
begin
  if t !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into l from public.portal_links where token_hash = encode(sha256(convert_to(t, 'UTF8')), 'hex');
  if l.id is null or l.revogado_em is not null or l.expira_em < now() then return null; end if;
  return l;
end $$;
revoke all on function public.mp_link(text) from public, anon, authenticated;

create or replace function public.mp_precisa_cpf(l public.portal_links)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select length(regexp_replace(coalesce(c.cpf, ''), '\D', '', 'g')) = 11 from public.clientes c where c.id = l.cliente_id
$$;
revoke all on function public.mp_precisa_cpf(public.portal_links) from public, anon, authenticated;

create or replace function public.mp_cliente(p_token text)
returns public.portal_links language plpgsql security definer set search_path to 'public' as $$
declare l public.portal_links; v_ap text := split_part(coalesce(p_token, ''), '.', 2);
begin
  l := public.mp_link(p_token);
  if l.id is null then return null; end if;
  if coalesce(public.mp_precisa_cpf(l), false) then
    if v_ap !~ '^[0-9a-f]{48}$' then return null; end if;
    update public.portal_aparelhos set ultimo_uso = now() where link_id = l.id and chave_hash = encode(sha256(convert_to(v_ap, 'UTF8')), 'hex');
    if not found then return null; end if;
  end if;
  return l;
end $$;
grant execute on function public.mp_cliente(text) to hiadv_exec;

-- O que o app deve mostrar: link inválido, pedir o CPF ou abrir.
create or replace function public.mp_situacao(p_token text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare l public.portal_links;
begin
  l := public.mp_link(p_token);
  if l.id is null then return json_build_object('estado', 'invalido'); end if;
  if (public.mp_cliente(p_token)).id is not null then return json_build_object('estado', 'ok'); end if;
  return json_build_object('estado', 'verificar', 'escritorio', (select nome from public.escritorios where id = l.escritorio_id));
end $$;
grant execute on function public.mp_situacao(text) to anon, authenticated;

create or replace function public.mp_verificar(p_token text, p_cpf3 text)
returns json language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare l public.portal_links; v_cpf text; v_erros int; v_chave text;
begin
  l := public.mp_link(p_token);
  if l.id is null then return json_build_object('ok', false, 'erro', 'Este link não está mais valendo. Peça um novo ao escritório.'); end if;
  select count(*) into v_erros from public.portal_tentativas where link_id = l.id and em > now() - interval '1 hour';
  if v_erros >= 5 then return json_build_object('ok', false, 'erro', 'Muitas tentativas. Espere 1 hora ou fale com o escritório.'); end if;
  select regexp_replace(coalesce(cpf, ''), '\D', '', 'g') into v_cpf from public.clientes where id = l.cliente_id;
  if coalesce(p_cpf3, '') !~ '^\d{3}$' or left(v_cpf, 3) <> p_cpf3 then
    insert into public.portal_tentativas (link_id) values (l.id);
    return json_build_object('ok', false, 'erro', 'Os números não conferem. Confira os 3 primeiros dígitos do seu CPF.', 'restam', greatest(0, 4 - v_erros));
  end if;
  v_chave := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.portal_aparelhos (link_id, chave_hash) values (l.id, encode(sha256(convert_to(v_chave, 'UTF8')), 'hex'));
  delete from public.portal_tentativas where link_id = l.id;
  return json_build_object('ok', true, 'aparelho', v_chave);
end $$;
grant execute on function public.mp_verificar(text, text) to anon, authenticated;

-- A página antiga de acompanhamento passa pela mesma conferência.
do $$
declare def text;
begin
  def := pg_get_functiondef('public.hiadv_portal(text)'::regprocedure);
  def := replace(def, '  if p_token is null or p_token !~ ''^[0-9a-f]{64}$'' then return json_build_object(''ok'', false); end if;
  select * into l from public.portal_links where token_hash = encode(sha256(convert_to(p_token, ''UTF8'')), ''hex'');
  if l.id is null or l.revogado_em is not null or l.expira_em < now() then return json_build_object(''ok'', false); end if;',
  '  l := public.mp_cliente(p_token);
  if l.id is null then return json_build_object(''ok'', false); end if;');
  if position('mp_cliente' in def) = 0 then raise exception 'hiadv_portal: trecho não encontrado'; end if;
  execute def;
end $$;

commit;
