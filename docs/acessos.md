# Hierarquia interna e controladoria de acessos (HiAdv)

Decisão do dono (27/11/2026). Código: `src/data/permissoes.ts` (modelo e funções puras), `src/lib/acessos.tsx` (uso no app),
`src/routes/EquipeAcessos.tsx` (tela), `docs/sql/hiadv26-acessos.sql` (trava no servidor).

## Os quatro níveis

| Nível | Quem | O que pode |
|---|---|---|
| **Fundador** | Papel `code` (Deividy) ou `acesso_code` ligado (Felipe, `felipe@lanhiadvogados.com.br`) | Tudo, em todos os escritórios: editar e liberar. Única forma de mexer em outro fundador. |
| **ADM do escritório** | Papel `master` | Tudo, mas só no próprio escritório. Gere a equipe em Configurações › Equipe e acessos. Não pode tirar o último ADM, nem mexer em fundador, nem dar papel de fundador. |
| **Equipe** | Papel `colaborador` | Só os módulos e ações que o ADM liberou. Padrão: negar (Seu dia, as próprias tarefas e Conversas). |
| **Parceiro** | Papel `parceiro` | Como a equipe, com teto menor: só os próprios registros, nunca exclui nem exporta, nunca vê Financeiro, Relatórios, Horas, Atendimentos, Publicações, Configurações, Integrações, IA nem Exportar. |

## Módulos × ações

Ações: **ver, criar, editar, excluir/arquivar, exportar**. Escopo: **todos do escritório** ou **só os meus/atribuídos**.

Módulos: Seu dia · Atendimentos/Leads · Clientes · Casos/Quadro · Tarefas · Agenda · Publicações/Prazos · Conversas · Chamadas ·
Documentos/Biblioteca · Financeiro/Honorários · Relatórios · Horas · Configurações do escritório · Equipe e acessos (só ADM) ·
Integrações · IA/Sara · Exportar dados · Meu Processo/portal. Os marcados como **sensíveis** (clientes, casos, documentos, financeiro,
relatórios, configurações, equipe, integrações, exportar) nunca vêm ligados num convite sem escolha e aparecem com aviso na tela.

Perfis prontos (presets): **Advogado(a)**, **Estagiário(a)**, **Atendimento/Comercial**, **Financeiro**, **Somente leitura** e
**Personalizado**. Mexer em qualquer interruptor transforma o perfil em Personalizado automaticamente.

## Como o fundador usa

1. Central HiAdv › abrir o escritório › aba **Acessos**: a mesma tela do ADM, para qualquer escritório. Tudo vai para a auditoria
   com o escritório certo.
2. Também pode trocar de escritório pelo seletor e usar Configurações › Equipe e acessos.

## Como o ADM usa

Configurações › **Equipe e acessos**:
- **Convidar pessoa**: nome, e-mail, papel e perfil. A pessoa entra pela primeira vez com a senha mestra da equipe e cria a senha pessoal (fluxo que já existia).
- **Editar acesso**: muda papel e perfil, ou liga/desliga cada ação por módulo e escolhe o escopo.
- **Desativar**: pede confirmação, não apaga nada (tarefas, conversas, auditoria ficam), corta o login e tem **Desfazer** no aviso. **Reativar** devolve o acesso.

No modo demonstração (`?demo`), o bloco **Ver como** troca o papel de teste (Fundador, ADM, Equipe, Parceiro) para conferir cada visão.

## O que o app faz com isso

- Rotas: tela sem liberação mostra "Sem acesso a esta área. Peça ao administrador do escritório." (`AppShell`), Central e Adesões só fundador.
- Menu lateral, barra inferior, "Mais" e busca Ctrl+K passam por `itensPermitidos` (via `useNavegacao`) e escondem o que não foi liberado.
- Botões: Financeiro (Novo contrato, Nova entrada), Atendimentos (Novo atendimento), Mais (Novo caso) seguem `pode(..., 'criar')`.
- Enquanto o SQL não estiver aplicado (`hiadv_minhas_permissoes` não existe), a equipe continua com o acesso de antes (`MATRIZ_LEGADO`).

## Comparação com as referências (só material público)

| Referência | Como faz (público) | No HiAdv |
|---|---|---|
| **ClickUp** | Papéis fixos Owner, Admin, Member, Limited member e Guest; admins gerem usuários, times, permissões e integrações; Limited member e Guest só veem o que foi compartilhado com eles e podem excluir o que criaram; papéis personalizados e edição das permissões padrão só nos planos Business Plus e acima. | ADOTAR papéis fixos + personalização por pessoa já no plano básico (Fundador ≈ Owner, ADM ≈ Admin, Equipe ≈ Member, Parceiro ≈ Guest/Limited). ADAPTAR "só o que foi compartilhado" como escopo "só os meus/atribuídos". |
| **Projuris ADV** | Visibilidade por equipes: o usuário marcado como "Restrito a Equipes" só vê os processos ligados à equipe dele; o artigo recomenda testar com um usuário restrito e revisar acessos quando alguém muda de carteira ou sai. | ADAPTAR como escopo "só os meus/atribuídos" por módulo (sem exigir criar "equipes"). ADOTAR o "Ver como" para testar a visão restrita e o desativar rápido quando alguém sai. |
| **Google Workspace** | Separa suspender (bloqueia o acesso, mantém os dados) de excluir; papéis de administrador separados dos usuários comuns. Páginas oficiais bloqueiam leitura automática; usamos a página de suporte indicada na busca. | ADOTAR "desativar sem apagar histórico" como padrão. EVITAR exclusão de membro pela tela (LGPD: o histórico do caso precisa de autoria). |
| **ADVBOX** | O material público fala de gestão da equipe e produtividade (Taskscore, kanban, controladoria), sem descrever perfis de acesso. | Não deu para comparar permissões; mantemos só a ideia geral de o gestor ver tudo e a equipe ver o próprio trabalho. |
| **Astrea (Aurum)** | A página pública de gestão de equipe trata de agenda do time, delegação e alertas; não descreve níveis de acesso. | Idem: sem base pública para comparar. |
| **Legal One (Thomson Reuters)** | O white paper público trata de segurança e LGPD de forma geral, sem detalhar perfis por módulo. | Idem. |

Decisões próprias (não copiadas): matriz módulo × ação com escopo, presets jurídicos (Estagiário, Atendimento, Financeiro), teto
fixo do parceiro, padrão negar com aviso de "dados sensíveis" em cada preset, trava do último ADM e "Desfazer" no desativar.

### Fontes consultadas (27/11/2026)
- ClickUp, Intro to user roles: https://help.clickup.com/hc/en-us/articles/6310033667223-User-Roles
- ClickUp, Default user role permissions: https://help.clickup.com/hc/en-us/articles/26603207201431-Default-user-role-permissions
- ClickUp, Custom Permissions: https://help.clickup.com/hc/en-us/articles/6309195687959-Custom-Permissions
- Projuris, Meu ProJuris: como cadastrar uma equipe e restringir acessos: https://www.projuris.com.br/blog/meu-projuris-como-cadastrar-uma-equipe-e-restringir-acessos/
- Google Workspace, Delete or remove a user / Suspend a user (suporte oficial): https://support.google.com/a/answer/33314 e https://knowledge.workspace.google.com/admin/users/suspend-a-user-temporarily (leitura automática bloqueada pelo site; conteúdo resumido a partir dos títulos e do conhecimento público do produto, conferir antes de citar)
- ADVBOX, Recursos: https://advbox.com.br/recursos
- Aurum Astrea, Gestão de equipe: https://www.aurum.com.br/astrea/gestao-de-equipe/
- Thomson Reuters, Segurança e eficiência com Legal One (PDF): https://www.thomsonreuters.com.br/content/dam/openweb/documents/pdf/Brazil/white-paper/seguranca-e-eficiencia-de-qualquer-lugar-com-legal-one.pdf

## Riscos e pendências

- **Escopo "só os meus" é aplicado na tela, não nas listas do servidor.** `hiadv_escopo(modulo)` já existe para as RPCs filtrarem; falta usá-lo dentro de `casos_quadro`, `hiadv_clientes_buscar`, `tarefas`, etc.
- **Guardas por porteiro**: 32 RPCs sensíveis ganham `hiadv_exigir` sem reescrever o corpo. Se um SQL futuro fizer `create or replace` de uma delas, a guarda some: rode `select public.hiadv_aplicar_guardas();` de novo e confira com `select * from public.hiadv26_conferir();`.
- RPCs que hoje só aceitam gestor (ex.: financeiro) continuam recusando o colaborador mesmo liberado, até o corpo delas trocar a checagem de `papel = 'master'` por `hiadv_pode(...)`.
- Desativar corta novos logins e a renovação da sessão (`auth.users.banned_until`); uma sessão já aberta dura até o token vencer (cerca de 1 h). `is_equipe()` e `meu_escritorio()` passam a exigir `ativo`, mas outras funções que checam `papel = 'master'` direto ainda não.
- Os presets existem em dois lugares (TS e SQL `hiadv_preset_matriz`): mudou um, mude o outro.
- Configurações, Integrações e Exportar continuam só do ADM na tela de Configurações, mesmo se liberados na matriz (a rota /integracoes respeita a matriz).
- Recrutamento e Indique o HiAdv seguem abertos para todos (fora da matriz por ora).
