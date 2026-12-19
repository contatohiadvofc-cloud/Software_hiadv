-- Verificações do hiadv86 (rodam depois do teste e do script, como usuário "authenticated").
create or replace function pg_temp.como(p_email text) returns void language sql as $$ select set_config('teste.jwt', json_build_object('email', p_email)::text, false) $$;
create or replace function pg_temp.checar(ok boolean, msg text) returns void language plpgsql as $$ begin if not ok then raise exception 'FALHOU: %', msg; end if; end $$;

set role authenticated;
select pg_temp.como('ana@silvaprado.exemplo.br');

-- cadastro
select pg_temp.checar((public.perito_salvar('{"nome":"Perito Fictício Um","crm":"00001","crm_uf":"sc","especialidades":["ortopedia","pericia_medica"]}') ->> 'ok')::boolean, 'cadastra perito');
select pg_temp.checar((public.perito_salvar('{"nome":"Perito Fictício Dois","crm":"1","crm_uf":"SC","especialidades":["clinica_medica"]}') ->> 'ok') = 'false', 'CRM repetido é recusado');
select pg_temp.checar((public.perito_salvar('{"nome":"Perito Fictício Dois","especialidades":["inventada"]}') ->> 'ok') = 'false', 'especialidade desconhecida é recusada');
select pg_temp.checar((public.perito_salvar('{"nome":"Perito Fictício Dois","crm":"2","crm_uf":"SC","especialidades":["medicina_trabalho"]}') ->> 'ok')::boolean, 'cadastra o segundo');
select pg_temp.checar(jsonb_array_length(public.peritos_lista()) = 2, 'lista os dois');
select pg_temp.checar((select count(*) from public.peritos) = 2, 'RLS: a ana vê os dois');

-- perícia: perito, CIDs, preparo
select pg_temp.checar((public.pericia_perito_salvar('aaaaaaaa-4444-0000-0000-000000000001',
  jsonb_build_object('perito_id', (select id from public.peritos where crm = '1'), 'vara', '1ª Vara Federal de Joaçaba', 'justica', 'federal', 'cids', '["s82.1","M75"]'::jsonb)) ->> 'ok')::boolean, 'salva perito e CIDs');
select pg_temp.checar((public.pericia_perito_salvar('aaaaaaaa-4444-0000-0000-000000000001', '{"cids":["XX"]}') ->> 'ok') = 'false', 'CID inválido é recusado');
select pg_temp.checar(public.pericia_ficha('aaaaaaaa-4444-0000-0000-000000000001') -> 'cids' = '["M75", "S82.1"]'::jsonb, 'CIDs em maiúsculas');
select pg_temp.checar(public.pericia_ficha('aaaaaaaa-4444-0000-0000-000000000002') -> 'cids_sugeridos' = '["M75", "S82.1"]'::jsonb, 'sugere os CIDs da outra perícia do caso');
select pg_temp.checar((public.pericia_preparo_salvar('aaaaaaaa-4444-0000-0000-000000000001', '{"quesitos":true,"cat":false,"lixo":"x"}') ->> 'ok')::boolean, 'salva o preparo');
select pg_temp.checar(public.pericia_ficha('aaaaaaaa-4444-0000-0000-000000000001') -> 'preparo' = '{"cat": false, "quesitos": true}'::jsonb, 'preparo guarda só as chaves conhecidas');

-- tarefas com dias úteis e sem duplicar
select pg_temp.checar((public.pericia_tarefa_criar('aaaaaaaa-4444-0000-0000-000000000001', 'quesitos', date '2026-12-01', 15) ->> 'prazo') = '2026-12-22', '15 dias úteis');
select pg_temp.checar((public.pericia_tarefa_criar('aaaaaaaa-4444-0000-0000-000000000001', 'quesitos', date '2026-12-01', 15) ->> 'ja')::boolean, 'não duplica');
select pg_temp.checar((select caso_id from public.tarefas where chave like 'pericia:%quesitos') = 'aaaaaaaa-3333-0000-0000-000000000001', 'tarefa ligada ao caso');
select pg_temp.checar(jsonb_array_length(public.pericia_ficha('aaaaaaaa-4444-0000-0000-000000000001') -> 'tarefas') = 1, 'ficha mostra a tarefa');

-- preparo marcado sozinho: tarefa concluída e documentos do caso (sem a tabela do hiadv53, nada quebra)
select pg_temp.checar(public.pericia_ficha('aaaaaaaa-4444-0000-0000-000000000001') -> 'preparo_auto' = '{}'::jsonb, 'sem tarefa feita e sem anexos: nada marcado');
reset role;
update public.tarefas set status = 'feita' where chave like 'pericia:aaaaaaaa-4444-0000-0000-000000000001:quesitos';
create table public.caso_anexos (id uuid primary key default gen_random_uuid(), escritorio_id uuid, caso_id uuid, nome text, categoria text default 'outro', criado_em timestamptz default now(), removido_em timestamptz);
insert into public.caso_anexos (escritorio_id, caso_id, nome, categoria, removido_em) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-3333-0000-0000-000000000001', 'Ressonância do joelho.pdf', 'outro', null),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-3333-0000-0000-000000000001', 'Documento 3.pdf', 'atestado', null),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-3333-0000-0000-000000000001', 'CAT 2025.pdf', 'outro', now()),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-3333-0000-0000-000000000001', 'Certidão.pdf', 'outro', null),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'aaaaaaaa-3333-0000-0000-000000000001', 'Receita de outro escritório.pdf', 'outro', null);
set role authenticated;
select pg_temp.checar(public.pericia_ficha('aaaaaaaa-4444-0000-0000-000000000001') -> 'preparo_auto'
  = '{"quesitos": "Tarefa concluída", "exames": "Ressonância do joelho.pdf", "laudos": "Documento 3.pdf"}'::jsonb,
  'marca quesitos pela tarefa e documentos pelo tipo ou nome; ignora removido, sem tipo e de outro escritório');
select pg_temp.checar(public.pericia_ficha('aaaaaaaa-4444-0000-0000-000000000001') -> 'preparo' = '{"cat": false, "quesitos": true}'::jsonb, 'marcação automática não grava no preparo');
select pg_temp.checar((public.pericia_tarefa_criar('aaaaaaaa-4444-0000-0000-000000000001', 'apagar_tudo', current_date, 15) ->> 'ok') = 'false', 'tipo desconhecido é recusado');

-- laudo
select pg_temp.checar((public.pericia_laudo_avaliar('aaaaaaaa-4444-0000-0000-000000000001', jsonb_build_object('conclusao', 'desfavoravel', 'entregue_em', current_date - 5, 'intimado_em', current_date - 2,
  'respostas', '{"respondeu_quesitos":false,"examinou_membro":true,"conclusao_coerente":false}'::jsonb)) ->> 'ok')::boolean, 'avalia o laudo');
select pg_temp.checar((select impugnacao_resultado from public.pericias where id = 'aaaaaaaa-4444-0000-0000-000000000001') = 'pendente', 'desfavorável fica com impugnação pendente');
select pg_temp.checar((public.pericia_laudo_avaliar('aaaaaaaa-4444-0000-0000-000000000001', jsonb_build_object('conclusao', 'favoravel', 'entregue_em', current_date - 30)) ->> 'ok') = 'false', 'laudo antes da perícia é recusado');
select pg_temp.checar((public.pericia_impugnacao_salvar('aaaaaaaa-4444-0000-0000-000000000001', 'acolhida') ->> 'ok')::boolean, 'resultado da impugnação');
select pg_temp.checar((public.pericia_perito_salvar('aaaaaaaa-4444-0000-0000-000000000003', jsonb_build_object('perito_id', (select id from public.peritos where crm = '1'))) ->> 'ok')::boolean, 'mesmo perito em outro caso');
select pg_temp.checar(jsonb_array_length(public.pericias_de_peritos()) = 2, 'painel: duas perícias com perito');

-- escopo e isolamento
select pg_temp.como('bia@silvaprado.exemplo.br');
select pg_temp.checar(jsonb_array_length(public.pericias_de_peritos()) = 0, 'só os meus: a bia não vê as da ana');
select pg_temp.como('leo@silvaprado.exemplo.br');
select pg_temp.checar((public.perito_salvar('{"nome":"Sem Permissão"}') ->> 'ok') = 'false', 'sem permissão não cadastra');
select pg_temp.checar((public.pericia_tarefa_criar('aaaaaaaa-4444-0000-0000-000000000001', 'assistente', current_date, 15) ->> 'ok') = 'false', 'sem permissão não cria tarefa');
select pg_temp.como('rui@rochalima.exemplo.br');
select pg_temp.checar(jsonb_array_length(public.peritos_lista()) = 0, 'outro escritório não vê os peritos');
select pg_temp.checar((select count(*) from public.peritos) = 0, 'RLS: outro escritório não lê a tabela');
select pg_temp.checar((public.pericia_ficha('aaaaaaaa-4444-0000-0000-000000000001') ->> 'ok') = 'false', 'outro escritório não abre a perícia');
select pg_temp.checar((public.pericia_perito_salvar('bbbbbbbb-4444-0000-0000-000000000001', jsonb_build_object('perito_id', (select id from public.peritos limit 1))) ->> 'ok')::boolean, 'sem perito alheio: salva vazio');
reset role;
select pg_temp.checar((select perito_id from public.pericias where id = 'bbbbbbbb-4444-0000-0000-000000000001') is null, 'não liga perito de outro escritório');
do $$ begin
  set local role anon;
  begin perform public.peritos_lista(); raise exception 'anon executou'; exception when insufficient_privilege then null; end;
end $$;
