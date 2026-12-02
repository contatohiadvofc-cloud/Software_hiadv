-- HiAdv 43 (01/12/2026): o modo completo dos agentes passa a reconhecer a IA própria ligada em Integrações (escritorio_conectores).
-- Antes só olhava a tabela antiga (escritorio_integracoes), e a Redatora recusava ligar mesmo com a IA conectada.
do $$
declare def text;
begin
  def := pg_get_functiondef('public.agente_configurar(text, boolean, text[], uuid, jsonb)'::regprocedure);
  def := replace(def,
    'select 1 from public.escritorio_integracoes where escritorio_id = v_esc and servico in (''claude'', ''ia_openai'', ''ia_gemini'', ''ia_compat'') and ativo and segredo_id is not null)',
    'select 1 from public.escritorio_integracoes where escritorio_id = v_esc and servico in (''claude'', ''ia_openai'', ''ia_gemini'', ''ia_compat'') and ativo and segredo_id is not null
       union all select 1 from public.escritorio_conectores where escritorio_id = v_esc and conector like ''ia\_%'' and ativo and segredo_id is not null)');
  if position('escritorio_conectores' in def) = 0 then raise exception 'agente_configurar: trecho não encontrado'; end if;
  execute def;
end $$;

-- Leitura das peças pela equipe (com a regra de linha do escritório); a fila da Redatora fica só no servidor.
grant select on public.minutas to authenticated;
revoke all on public.redatora_fila, public.hiadv_ambiente from anon, authenticated;

-- Agentes que ainda não executam nada sozinhos saem da lista e não podem ser ligados (sem função só de aparência).
update public.agentes_catalogo set descricao = 'Quando o caso chega à etapa escolhida com dados e checklist completos, escreve o rascunho a partir do modelo e das teses da Biblioteca. Vai para revisão em Peças; o protocolo só sai depois da sua aprovação.' where agente = 'redatora';
update public.escritorio_agentes set ativo = false where agente in ('organizadora', 'verbas', 'leitora', 'cnis', 'quesitos', 'laudo', 'conferente', 'intimacoes') and ativo;
do $$
declare def text;
begin
  def := pg_get_functiondef('public.hiadv_agente_permitido(text, text)'::regprocedure);
  def := replace(def, 'when c.agente in (''organizadora'', ''verbas'') then', 'when c.agente in (''organizadora'', ''verbas'', ''leitora'', ''cnis'', ''quesitos'', ''laudo'', ''conferente'', ''intimacoes'') then');
  execute def;
  def := pg_get_functiondef('public.agentes_listar()'::regprocedure);
  def := replace(def, 'where c.areas is null or exists (', 'where c.agente not in (''organizadora'', ''verbas'', ''leitora'', ''cnis'', ''quesitos'', ''laudo'', ''conferente'', ''intimacoes'') and (c.areas is null or exists (');
  def := replace(def, 'a.area = any (c.areas))', 'a.area = any (c.areas)))');
  execute def;
end $$;
