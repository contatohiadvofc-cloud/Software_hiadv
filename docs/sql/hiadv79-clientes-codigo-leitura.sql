-- hiadv79: a equipe volta a ler o código da pasta do cliente (clientes.codigo).
--
-- Na produção, a tabela clientes tem permissão POR COLUNA para o papel authenticated,
-- e "codigo" (criado no hiadv28) ficou de fora. A ficha do cliente pedia essa coluna e
-- o banco respondia "permission denied for table clientes" (42501) para qualquer cliente.
-- O app já lê sem a coluna quando recebe 42501 (PR 48); este script devolve o código à ficha.
--
-- Só libera a LEITURA de uma coluna sem dado sensível. As linhas continuam protegidas
-- pelas regras do banco (RLS por escritório). Rodar primeiro no teste, depois na produção.

grant select (codigo) on public.clientes to authenticated;

-- Conferência: deve voltar "true".
select has_column_privilege('authenticated', 'public.clientes', 'codigo', 'SELECT') as equipe_le_codigo;
