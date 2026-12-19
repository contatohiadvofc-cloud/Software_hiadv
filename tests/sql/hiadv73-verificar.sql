-- Verificações do hiadv73 (rodar depois de hiadv73-teste.sql e do próprio hiadv73). Qualquer falha para o script.
\set ON_ERROR_STOP on
create or replace function pg_temp.conferir(c boolean, o_que text) returns void language plpgsql as $$
begin if c is not true then raise exception 'FALHOU: %', o_que; end if; raise notice 'ok: %', o_que; end $$;
create temp table chaves (quem text, chave text, hash text);
grant all on chaves to authenticated, service_role;

-- O app (authenticated) cria as chaves como ADM.
set role authenticated;
select set_config('teste.jwt', '{"email":"bia@silvaprado.exemplo.br"}', false);
select pg_temp.conferir((public.api_chave_criar('Make', array['casos:ler']) ->> 'ok')::boolean = false, 'equipe sem papel de ADM não cria chave');
select set_config('teste.jwt', '{"email":"leo@junior.exemplo.br"}', false);
select pg_temp.conferir((public.api_chave_criar('Make', array['casos:ler']) ->> 'erro') like '%Sênior%', 'Júnior sem a API não cria chave');
select set_config('teste.jwt', '{"email":"ana@silvaprado.exemplo.br"}', false);
select pg_temp.conferir((public.api_chave_criar('X', array['tudo:ler']) ->> 'erro') = 'Escopo desconhecido.', 'escopo inventado é recusado');
insert into chaves select 'a_leitura', r ->> 'chave', null from (select public.api_chave_criar('Planilha', array['casos:ler','clientes:ler','prazos:ler','publicacoes:ler','agenda:ler','tarefas:ler','financeiro:ler']) r) x;
insert into chaves select 'a_tudo', r ->> 'chave', null from (select public.api_chave_criar('n8n', array['casos:ler','clientes:ler','tarefas:escrever','dados_sensiveis'], 30) r) x;
select set_config('teste.jwt', '{"email":"rui@rochalima.exemplo.br"}', false);
insert into chaves select 'b', r ->> 'chave', null from (select public.api_chave_criar('Outro', array['casos:ler','prazos:ler','tarefas:escrever']) r) x;
select pg_temp.conferir((select bool_and(chave like 'hiadv_live_%' and length(chave) = 59) from chaves), 'chaves no formato hiadv_live_ + 48 hex');
select pg_temp.conferir(jsonb_array_length(public.api_chaves_listar()) = 1, 'ADM do B só vê a própria chave');
select pg_temp.conferir(public.api_chaves_listar()::text not like '%' || (select chave from chaves where quem = 'b') || '%', 'a lista não mostra a chave');
do $$ begin perform * from public.api_chaves; raise exception 'FALHOU: authenticated leu api_chaves'; exception when insufficient_privilege then raise notice 'ok: app não lê a tabela de chaves'; end $$;
do $$ begin perform public.api_ler('x', 'casos'); raise exception 'FALHOU: authenticated chamou api_ler'; exception when insufficient_privilege then raise notice 'ok: app não chama api_ler'; end $$;
reset role;

update chaves set hash = encode(sha256(convert_to(chave, 'UTF8')), 'hex');
select pg_temp.conferir((select count(*) from public.api_chaves where hash in (select hash from chaves)) = 3, 'banco guarda só o hash, igual ao do servidor');

-- O servidor (service_role) lê e escreve com a chave.
set role service_role;
select pg_temp.conferir((public.api_ler('0000', 'casos') ->> 'status')::int = 401, 'chave errada: 401');
select pg_temp.conferir((select jsonb_array_length(public.api_ler(hash, 'casos') -> 'dados') from chaves where quem = 'a_leitura') = 1, 'A lista só o próprio caso');
select pg_temp.conferir((select public.api_ler(hash, 'casos') ->> 'dados' from chaves where quem = 'a_leitura') not like '%Horas extras%', 'A não vê caso do B');
select pg_temp.conferir((select (public.api_ler(hash, 'caso', '{"id":"bbbbbbbb-3333-0000-0000-000000000002"}') ->> 'status')::int from chaves where quem = 'a_leitura') = 404, 'A pedindo o caso do B pelo id: 404');
select pg_temp.conferir((select (public.api_ler(hash, 'caso', '{"id":"aaaaaaaa-3333-0000-0000-000000000001"}') -> 'dados' -> 'campos') from chaves where quem = 'a_leitura') = 'null'::jsonb, 'sem dados_sensiveis: campos da ficha não vêm');
select pg_temp.conferir((select (public.api_ler(hash, 'caso', '{"id":"aaaaaaaa-3333-0000-0000-000000000001"}') -> 'dados' -> 'campos' ->> 'cid') from chaves where quem = 'a_tudo') = 'S82', 'com dados_sensiveis: campos da ficha vêm');
select pg_temp.conferir((select public.api_ler(hash, 'clientes') -> 'dados' -> 0 ->> 'cpf' from chaves where quem = 'a_leitura') = '***.456.***-**', 'CPF mascarado sem dados_sensiveis');
select pg_temp.conferir((select public.api_ler(hash, 'clientes') -> 'dados' -> 0 ->> 'cpf' from chaves where quem = 'a_tudo') = '123.456.789-09', 'CPF completo com dados_sensiveis');
select pg_temp.conferir((select public.api_ler(hash, 'prazos') -> 'dados' -> 0 ->> 'titulo' from chaves where quem = 'a_leitura') = 'Manifestar sobre o laudo', 'prazos do próprio escritório');
select pg_temp.conferir((select jsonb_array_length(public.api_ler(hash, 'prazos') -> 'dados') from chaves where quem = 'b') = 1, 'B só vê o próprio prazo');
select pg_temp.conferir((select jsonb_array_length(public.api_ler(hash, 'publicacoes') -> 'dados') from chaves where quem = 'a_leitura') = 1, 'publicações do A');
select pg_temp.conferir((select jsonb_array_length(public.api_ler(hash, 'publicacoes') -> 'dados') from chaves where quem = 'b') is null or (select (public.api_ler(hash, 'publicacoes') ->> 'status')::int from chaves where quem = 'b') = 403, 'B sem escopo de publicações: 403');
select pg_temp.conferir((select public.api_ler(hash, 'publicacoes') ->> 'escopo' from chaves where quem = 'b') = 'publicacoes:ler', '403 diz o escopo que falta');
select pg_temp.conferir((select jsonb_array_length(public.api_ler(hash, 'agenda') -> 'dados') from chaves where quem = 'a_leitura') = 1, 'agenda com a perícia');
select pg_temp.conferir((select jsonb_array_length(public.api_ler(hash, 'lancamentos') -> 'dados') from chaves where quem = 'a_leitura') = 1, 'lançamentos do financeiro');
select pg_temp.conferir((select (public.api_ler(hash, 'agenda', '{"de":"18/12/2026"}') ->> 'status')::int from chaves where quem = 'a_leitura') = 400, 'data fora do formato: 400');
select pg_temp.conferir((select (public.api_escrever(hash, 'tarefa_criar', '{"titulo":"x"}') ->> 'status')::int from chaves where quem = 'a_leitura') = 403, 'escrever sem tarefas:escrever: 403');

-- Escrita
select pg_temp.conferir((select (public.api_escrever(hash, 'tarefa_criar', '{"titulo":"Juntar quesitos","caso_id":"bbbbbbbb-3333-0000-0000-000000000002"}') ->> 'status')::int from chaves where quem = 'a_tudo') = 404, 'A não cria tarefa no caso do B');
select pg_temp.conferir((select (public.api_escrever(hash, 'tarefa_criar', '{"titulo":"Juntar quesitos","cliente_id":"bbbbbbbb-1111-0000-0000-000000000002"}') ->> 'status')::int from chaves where quem = 'a_tudo') = 404, 'A não cria tarefa para cliente do B');
select pg_temp.conferir((select (public.api_escrever(hash, 'tarefa_criar', '{"titulo":"Juntar quesitos","responsavel":"rui@rochalima.exemplo.br"}') ->> 'status')::int from chaves where quem = 'a_tudo') = 400, 'responsável de outro escritório é recusado');
select pg_temp.conferir((select (public.api_escrever(hash, 'tarefa_criar', '{"titulo":"Juntar quesitos","caso_id":"nao-e-uuid"}') ->> 'status')::int from chaves where quem = 'a_tudo') = 400, 'id inválido: 400');
select pg_temp.conferir((select (public.api_escrever(hash, 'tarefa_criar', '{"titulo":"Juntar quesitos","prazo":"2026-12-30","prazo_fatal":"2026-12-20"}') ->> 'status')::int from chaves where quem = 'a_tudo') in (400), 'prazo interno depois do fatal: 400');
select pg_temp.conferir((select (public.api_escrever(hash, 'tarefa_criar', jsonb_build_object('titulo', 'Juntar quesitos', 'caso_id', 'aaaaaaaa-3333-0000-0000-000000000001', 'prazo_fatal', (current_date + 10)::text, 'responsavel', 'bia@silvaprado.exemplo.br')) ->> 'status')::int from chaves where quem = 'a_tudo') = 201, 'A cria tarefa no próprio caso');
reset role;
select pg_temp.conferir((select count(*) from public.tarefas where titulo = 'Juntar quesitos' and origem = 'equipe' and criado_por like 'api:hiadv_live_%' and escritorio_id = 'aaaaaaaa-0000-0000-0000-000000000001' and caso_id = 'aaaaaaaa-3333-0000-0000-000000000001' and cliente_id = 'aaaaaaaa-1111-0000-0000-000000000001' and prazo = prazo_fatal) = 1, 'tarefa entra como equipe, criada por api:<prefixo>, caso, cliente e prazo interno');
select pg_temp.conferir((select count(*) from public.tarefas where titulo = 'Juntar quesitos') = 1, 'nenhuma tarefa recusada entrou');
select pg_temp.conferir(exists (select 1 from public.casos_historico where caso_id = 'aaaaaaaa-3333-0000-0000-000000000001' and evento = 'tarefa'), 'linha do tempo registra a tarefa');
set role service_role;
select pg_temp.conferir((select (public.api_escrever(hash, 'caso_anotar', '{"caso_id":"aaaaaaaa-3333-0000-0000-000000000001","texto":"Cliente enviou o CAT."}') ->> 'status')::int from chaves where quem = 'a_tudo') = 201, 'anota no caso');
reset role;
select pg_temp.conferir(exists (select 1 from public.casos_historico where evento = 'anotacao' and detalhe = 'Cliente enviou o CAT.'), 'anotação na linha do tempo');
select pg_temp.conferir((select count(*) from public.auditoria where tipo = 'api' and quem like 'api:hiadv_live_%') = 2, 'auditoria das duas escritas');
select pg_temp.conferir((select count(*) from public.api_registro where status = 403) >= 2 and (select count(*) from public.api_registro where status = 201) = 2, 'registro guarda as recusas e as escritas');
select pg_temp.conferir(not exists (select 1 from public.api_registro r join public.api_chaves c on c.id = r.chave_id where c.escritorio_id <> r.escritorio_id), 'registro sempre no escritório da chave');

-- Revogação e validade
set role authenticated;
select set_config('teste.jwt', '{"email":"rui@rochalima.exemplo.br"}', false);
select pg_temp.conferir((public.api_chave_revogar((select id from public.api_chaves_listar() x, jsonb_to_recordset(x) as r(id uuid) limit 1)) ->> 'ok')::boolean, 'ADM revoga a chave');
reset role;
set role service_role;
select pg_temp.conferir((select (public.api_ler(hash, 'casos') ->> 'status')::int from chaves where quem = 'b') = 401, 'chave revogada: 401');
reset role;
update public.api_chaves set expira_em = now() - interval '1 second' where nome = 'n8n';
set role service_role;
select pg_temp.conferir((select (public.api_ler(hash, 'casos') ->> 'status')::int from chaves where quem = 'a_tudo') = 401, 'chave vencida: 401');
reset role;

-- Plano: escritório A deixa de ter a API
update public.escritorio_assinatura set plano = 'pro' where escritorio_id = 'aaaaaaaa-0000-0000-0000-000000000001';
set role service_role;
select pg_temp.conferir((select (public.api_ler(hash, 'casos') ->> 'status')::int from chaves where quem = 'a_leitura') = 403, 'plano sem API: 403');
reset role;
update public.escritorio_assinatura set plano = 'senior' where escritorio_id = 'aaaaaaaa-0000-0000-0000-000000000001';

-- Limite de 60 por minuto
delete from public.api_uso;
set role service_role;
create temp table limite as select (public.api_ler((select hash from chaves where quem = 'a_leitura'), 'casos') ->> 'status')::int s from generate_series(1, 61);
select pg_temp.conferir((select count(*) from limite where s = 429) = 1 and (select count(*) from limite where s = 200) = 60, 'a 61ª chamada no minuto recebe 429');
reset role;

select * from public.hiadv73_conferir();
select pg_temp.conferir(not exists (select 1 from public.hiadv73_conferir() where situacao <> 'ok'), 'hiadv73_conferir tudo ok');
