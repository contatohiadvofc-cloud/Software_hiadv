-- hiadv25: comunidades de verdade (editar nome/descrição/ícone, fixar, silenciar, sair, arquivar, ver membros).
-- Roda no projeto de teste primeiro. Não mexe nas funções comunidade_lista/comunidade_salvar já existentes:
-- o app junta o que vem delas com o que vem de comunidade_extras (se esta faltar, o app segue funcionando como antes).
-- Pré-requisitos já existentes: public.comunidades, public.comunidade_participo, public.hiadv_sou_code, public.is_equipe, public.equipe, public.auditar.

-- 1) Colunas novas -------------------------------------------------------------------------------
alter table public.comunidades add column if not exists icone text check (icone is null or length(icone) <= 8);
alter table public.comunidades add column if not exists cor text check (cor is null or cor ~ '^#[0-9a-fA-F]{6}$');
alter table public.comunidades add column if not exists oficial boolean not null default false;
alter table public.comunidades add column if not exists arquivada_em timestamptz;

-- comunidades oficiais do núcleo HiAdv (Novidades, Mestres/Gestores e as por área)
update public.comunidades set oficial = true
 where nome ilike 'Novidades do HiAdv%' or nome ilike 'Avisos do HiAdv%'
    or nome ilike 'Mestres%' or nome ilike 'Gestores HiAdv%' or nome ilike 'Gestores Previdenci%' or nome ilike 'Gestores Trabalhistas%';

-- 2) Preferências pessoais (cada pessoa, a sua) ---------------------------------------------------
create table if not exists public.comunidade_prefs (
  comunidade_id uuid not null references public.comunidades(id) on delete cascade,
  email text not null,
  fixada_em timestamptz,
  silenciada_ate text,          -- null = ligada; 'sempre' ou data ISO
  oculta_em timestamptz,        -- "sair"/tirar da minha lista (volta se eu pedir de novo)
  primary key (comunidade_id, email)
);
alter table public.comunidade_prefs enable row level security;
revoke all on public.comunidade_prefs from anon, authenticated;

-- 3) Dados extras de cada comunidade para quem está vendo ---------------------------------------
-- pode_editar: Coder ou Gestor Master (nome, descrição, ícone).
-- pode_remover: Coder sempre; Master só em comunidade que NÃO é oficial do núcleo HiAdv.
create or replace function public.comunidade_extras()
returns json language plpgsql stable security definer set search_path = public as $$
declare eu text := lower(auth.jwt() ->> 'email'); code boolean := public.hiadv_sou_code();
        master boolean := exists (select 1 from public.equipe e where lower(e.email) = lower(auth.jwt() ->> 'email') and e.papel = 'master');
begin
  if not public.is_equipe() then return '[]'::json; end if;
  return coalesce((
    select json_agg(json_build_object(
      'id', c.id, 'icone', c.icone, 'cor', c.cor, 'oficial', c.oficial, 'arquivada_em', c.arquivada_em,
      'fixada_em', p.fixada_em, 'silenciada_ate', p.silenciada_ate, 'oculta_em', p.oculta_em,
      'pode_editar', (code or (master and not c.oficial)), 'pode_remover', (code or (master and not c.oficial)),
      'membros', (select count(*) from public.equipe e where (not c.so_masters or e.papel in ('master', 'code'))
                   and (c.areas is null or exists (select 1 from public.escritorio_areas a where a.escritorio_id = e.escritorio_id and a.ativa and a.area = any (c.areas))))))
    from public.comunidades c
    left join public.comunidade_prefs p on p.comunidade_id = c.id and p.email = eu
    where public.comunidade_participo(c.id)), '[]'::json);
end $$;

-- 4) Editar nome, descrição e ícone ----------------------------------------------------------------
create or replace function public.comunidade_editar(p_id uuid, p_nome text, p_descricao text, p_icone text, p_cor text)
returns json language plpgsql security definer set search_path = public as $$
declare eu text := lower(auth.jwt() ->> 'email'); c public.comunidades;
begin
  if not (public.hiadv_sou_code() or exists (select 1 from public.equipe e where lower(e.email) = eu and e.papel = 'master')) then
    return json_build_object('ok', false, 'erro', 'Só Gestores Master e a moderação do HiAdv editam comunidades.'); end if;
  select * into c from public.comunidades where id = p_id;
  if c.id is null or not public.comunidade_participo(p_id) then return json_build_object('ok', false, 'erro', 'Comunidade não encontrada.'); end if;
  if c.oficial and not public.hiadv_sou_code() then return json_build_object('ok', false, 'erro', 'Comunidades oficiais do HiAdv só a moderação do HiAdv edita.'); end if;
  if length(btrim(coalesce(p_nome, ''))) not between 2 and 60 then return json_build_object('ok', false, 'erro', 'O nome precisa ter entre 2 e 60 caracteres.'); end if;
  if length(coalesce(p_descricao, '')) > 200 then return json_build_object('ok', false, 'erro', 'A descrição pode ter até 200 caracteres.'); end if;
  if p_cor is not null and p_cor <> '' and p_cor !~ '^#[0-9a-fA-F]{6}$' then return json_build_object('ok', false, 'erro', 'Cor inválida.'); end if;
  update public.comunidades set nome = btrim(p_nome), descricao = nullif(btrim(coalesce(p_descricao, '')), ''),
         icone = nullif(btrim(coalesce(p_icone, '')), ''), cor = nullif(p_cor, '') where id = p_id;
  perform public.auditar('comunidade', 'comunidade editada: ' || btrim(p_nome), eu);
  return json_build_object('ok', true);
end $$;

-- 5) Preferências pessoais: fixar, silenciar e sair (tirar da minha lista) ------------------------
create or replace function public.comunidade_preferencia(p_id uuid, p_fixada boolean default null, p_silenciar text default null, p_ocultar boolean default null)
returns json language plpgsql security definer set search_path = public as $$
declare eu text := lower(auth.jwt() ->> 'email');
begin
  if not public.comunidade_participo(p_id) then return json_build_object('ok', false, 'erro', 'Comunidade não encontrada.'); end if;
  if p_silenciar is not null and p_silenciar not in ('nao', '8h', '1sem', 'sempre') then return json_build_object('ok', false, 'erro', 'Opção de silêncio inválida.'); end if;
  insert into public.comunidade_prefs (comunidade_id, email) values (p_id, eu) on conflict do nothing;
  update public.comunidade_prefs set
    fixada_em = case when p_fixada is null then fixada_em when p_fixada then coalesce(fixada_em, now()) else null end,
    silenciada_ate = case when p_silenciar is null then silenciada_ate when p_silenciar = 'nao' then null when p_silenciar = 'sempre' then 'sempre'
                          when p_silenciar = '8h' then (now() + interval '8 hours')::text else (now() + interval '7 days')::text end,
    oculta_em = case when p_ocultar is null then oculta_em when p_ocultar then now() else null end
  where comunidade_id = p_id and email = eu;
  return json_build_object('ok', true);
end $$;

-- 6) Arquivar / desarquivar para todos (Coder sempre; Master só se não for oficial) ---------------
create or replace function public.comunidade_arquivar(p_id uuid, p_arquivar boolean)
returns json language plpgsql security definer set search_path = public as $$
declare eu text := lower(auth.jwt() ->> 'email'); c public.comunidades;
begin
  select * into c from public.comunidades where id = p_id;
  if c.id is null then return json_build_object('ok', false, 'erro', 'Comunidade não encontrada.'); end if;
  if not (public.hiadv_sou_code() or (not c.oficial and exists (select 1 from public.equipe e where lower(e.email) = eu and e.papel = 'master'))) then
    return json_build_object('ok', false, 'erro', case when c.oficial then 'Comunidades oficiais do HiAdv só a moderação do HiAdv arquiva.' else 'Só Gestores Master e a moderação do HiAdv arquivam comunidades.' end); end if;
  update public.comunidades set arquivada_em = case when p_arquivar then now() else null end, ativa = not p_arquivar where id = p_id;
  perform public.auditar('comunidade', case when p_arquivar then 'comunidade arquivada: ' else 'comunidade restaurada: ' end || c.nome, eu);
  return json_build_object('ok', true);
end $$;

-- 7) Membros (nome e escritório para quem participa; e-mail só para a moderação) ----------------
create or replace function public.comunidade_membros(p_id uuid)
returns json language plpgsql stable security definer set search_path = public as $$
declare code boolean := public.hiadv_sou_code();
begin
  if not public.comunidade_participo(p_id) then return '[]'::json; end if;
  return coalesce((
    select json_agg(json_build_object('nome', coalesce(nullif(e.nome, ''), split_part(e.email, '@', 1)), 'escritorio', s.nome, 'papel', e.papel,
           'email', case when code then e.email else null end,
           'silenciado_ate', (select coalesce(z.ate::text, 'sempre') from public.comunidade_silenciados z where z.comunidade_id = c.id and z.email = e.email and (z.ate is null or z.ate > now())))
           order by s.nome, e.nome)
      from public.comunidades c, public.equipe e left join public.escritorios s on s.id = e.escritorio_id
     where c.id = p_id and (not c.so_masters or e.papel in ('master', 'code'))
       and (c.areas is null or e.papel = 'code' or exists (select 1 from public.escritorio_areas a where a.escritorio_id = e.escritorio_id and a.ativa and a.area = any (c.areas)))), '[]'::json);
end $$;

revoke all on function public.comunidade_extras(), public.comunidade_editar(uuid, text, text, text, text), public.comunidade_preferencia(uuid, boolean, text, boolean),
  public.comunidade_arquivar(uuid, boolean), public.comunidade_membros(uuid) from anon, public;
grant execute on function public.comunidade_extras(), public.comunidade_editar(uuid, text, text, text, text), public.comunidade_preferencia(uuid, boolean, text, boolean),
  public.comunidade_arquivar(uuid, boolean), public.comunidade_membros(uuid) to authenticated;
