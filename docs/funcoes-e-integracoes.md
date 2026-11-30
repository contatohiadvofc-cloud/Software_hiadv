# Funções do HiAdv e integrações "traga sua própria conta" (30/11/2026)

Decisão do dono: cada função interna é testada; o que não funciona 100% sozinho vira **integração** que o escritório conecta com a própria chave/conta.

## Como esta verificação foi feita (limites honestos)

- **Lido:** `CLAUDE.md`, `docs/PROGRESS.md`, `src/routes/Integracoes.tsx`, `src/data/*`, `supabase/functions/{ia,transcrever,chamada-ice}`, `docs/funcoes/Consutar_processos-v13-index.ts` (cópia da função de captura publicada), `docs/sql/*` e `lanhi-sistema/supabase/*.sql`.
- **Não foi possível testar ao vivo:** o proxy desta sessão **recusou (HTTP 403, política)** as conexões a `vzjjzgbwaswpgrojqkhv.supabase.co` (projeto de TESTE) e a `comunicaapi.pje.jus.br` (DJEN). Por isso nenhuma linha abaixo diz "testado ao vivo hoje". Onde está "Funciona", a evidência é código publicado + testes automatizados + registro de uso no PROGRESS; onde não há essa evidência, o veredito é Parcial ou Não funciona.
- Para fechar a verificação ao vivo, rodar com rede liberada: `curl -X POST $URL/functions/v1/ia` (espera 401 "Entre no HiAdv"), `select * from hiadv31_conferir();` e, logado como ADM de teste, "Testar" em cada conector.

## Entrega 1 · Tabela de funções

| Função | O que existe / como funciona hoje | Dependência externa e segredo | Funciona no teste? (evidência) | Veredito | Recomendação |
|---|---|---|---|---|---|
| Seu dia | RPCs de tarefas/atenção, cálculo no aparelho (fuso SP) | Nenhuma | Testes unit/e2e (`seuDia`, `atencao`) | Funciona | Manter interno |
| Publicações/intimações (DJEN) | Função `Consutar_processos` (v13 em `docs/funcoes/`) consulta `comunicaapi.pje.jus.br` por OAB/processo e grava em `movimentacoes` (hash `djen:<id>`); tela lê `hiadv_publicacoes` | API pública CNJ, sem chave; agendamento com segredo próprio | Código publicado; não verificado ao vivo nesta sessão (proxy). Fonte pública sem SLA | Parcial | **Ambos:** manter DJEN incluso + conectores externos (5 implementados) |
| Andamentos (DataJud) | Mesma função; PROGRESS registra "fora do ar 229/229" e v13 com DataJud desligado | API pública CNJ (chave pública DataJud) | Bug conhecido | Não funciona | Desligar e cobrir via Escavador/JUDIT |
| Prazos (calculadora) | `hiadv_prazo` (CPC 219/220/224), feriados nacionais/federais | Nenhuma | Testes unit/e2e (`nucleo-prazo`) | Funciona (sem feriado estadual/municipal) | Manter interno |
| Tarefas | `tarefa_criar/atualizar`, prazo fatal, conferência | Nenhuma | Testes | Funciona | Manter interno |
| Agenda | Lista interna + link iCal (função `agenda`, token) assinado no Google | Nenhum segredo (token por pessoa) | Testes; função `agenda` não está no repositório | Funciona (só leitura no Google) | Manter; sincronização 2 vias = integração Google (OAuth) |
| Clientes / casos / quadro | RPCs com RLS por escritório, escopo `hiadv30` (aplicação pendente) | Nenhuma | Testes | Funciona | Manter interno |
| Documentos / modelos / gerar peça | Preenchimento de variáveis e .docx no aparelho (docx/docxtemplater) | Nenhuma | Testes | Funciona | Manter interno |
| Gerar peça com IA | Função `ia` (Claude, chave do escritório no Vault) | Anthropic; `integracao_chave_servidor` | Código publicado; não chamada ao vivo | Parcial (só Claude) | **Integrar:** conectores de IA (OpenAI, Gemini, compatível) |
| Financeiro | Contratos, parcelas, baixa, lembrete pronto no WhatsApp | Nenhuma | Testes | Funciona (sem boleto/Pix) | Interno + Asaas (só guarda chave hoje) |
| Horas | Cronômetro e lançamentos | Nenhuma | Testes | Funciona | Manter interno |
| Conversas (texto/áudio) | Realtime do Supabase | Nenhuma | Testes | Funciona | Manter interno |
| Transcrição de áudio | Função `transcrever` (Whisper compatível, padrão Groq) | `HIADV_TRANSCRICAO_CHAVE` **do HiAdv**, não do escritório | Depende do segredo cadastrado; não verificado | Parcial | **Integrar:** mover para chave do escritório (mesma camada) |
| Chamadas voz/vídeo | `chamada-ice` (TURN Cloudflare) | `CF_TURN_*` | Congelado (`RECURSO_CHAMADAS=false`) | Congelado | Fora do escopo |
| Sara / IA conversando | Sara do app antigo (lanhi-sistema) usa Claude; nova ação `conversar` em `conectores` | Chave do escritório | Implementado contra a doc; **não testado com conta real**; Sara ainda não chama `conectores` | Parcial | **Integrar** (feito na camada; falta ligar a Sara) |
| Meu Processo / portal | Link de 90 dias, resposta filtrada | Nenhuma | Testes | Funciona | Manter interno |
| Notificações | Notificação do navegador (local) + som; sem push do servidor | Nenhuma | Testes | Parcial (só com app aberto) | Interno (Web Push) |
| WhatsApp | Só links `wa.me` com texto pronto (pessoa envia) | Nenhuma | Testes | Funciona como link; sem API | **Integrar:** Meta Cloud API (oficial); Z-API/Evolution só com aviso de risco |
| Importação de clientes | Planilha/CSV conferida antes de gravar; levantamento via DJEN (v10) | DJEN | Testes | Funciona | Manter interno |
| Importação de publicações | **Novo:** CSV em Integrações → `conector_publicacoes_gravar` | Nenhuma | Unit com dados simulados | Parcial (servidor não aplicado) | Interno |
| Exportação | `hiadv_exportar` por tabela | Nenhuma | Testes | Funciona | Manter interno |
| Assinatura | ZapSign/Clicksign/D4Sign: **só guardam a chave**; nada é enviado | — | PROGRESS: envio pendente | Não funciona | **Integrar** (ZapSign primeiro) |
| E-mail | Nenhum envio/leitura; só `mailto:` | — | — | Não funciona | **Integrar** (entrada: e-mail de intimações, feito; saída: SMTP/Resend do escritório) |
| Google Drive | Seletor `drive.file` no Assistente de IA | Projeto Google Cloud (pendente) | Docs/GOOGLE-DRIVE.md | Parcial | Integrar (já é) |

## Entrega 2 · Pesquisa (fontes)

### Intimações: meios mais usados e forma real de integração

| Meio | Integração | Credencial | Custo | Viável? | Fonte |
|---|---|---|---|---|---|
| DJEN / Comunica PJe (CNJ) | API REST pública `GET comunicaapi.pje.jus.br/api/v1/comunicacao` (`numeroOab`, `ufOab`, `dataDisponibilizacaoInicio/Fim`, paginação) | Nenhuma | Gratuito, sem SLA, limita (429) | **Sim** (adaptador `djen_oab`) | Uso real na função `Consutar_processos` v13; [CNJ, Comunicações Processuais](https://www.cnj.jus.br/programas-e-acoes/processo-judicial-eletronico-pje/comunicacoes-processuais/) |
| Escavador | API v2 `https://api.escavador.com/api/v2`, `Authorization: Bearer`, `GET advogado/processos?oab_estado&oab_numero`, monitoramentos e callbacks (`novo_processo`, 11 tentativas); 500 req/min; custo no cabeçalho `Creditos-Utilizados`; diários oficiais ficam na v1 | Token do painel | Créditos pré-pagos ([preços](https://www.escavador.com/precos)) | **Sim** (`escavador`) | [Documentação v2](https://api.escavador.com/v2/docs/) |
| JUDIT | REST; cabeçalho `api-key`; pedidos assíncronos `POST /requests` (`search_type`: `lawsuit_cnj`, `oab`, `cpf`, `cnpj`, `name`) → status → `GET /responses`; módulo de tracking e webhook; esquema `communication` com comunicações do DJEN | api-key | Anual pós-pago de R$ 1 mil a 35 mil/mês ou pré-pago de R$ 5 mil a 100 mil (abril/2026) | **Sim** (`judit`), caro para escritório pequeno | [Quickstart](https://docs.judit.io/en/introduction/quickstart), [schema communication](https://docs.judit.io/en/schemas/communication), [planos](https://judit.io/planos-api/) |
| E-mail encaminhado (Legal Mail, push dos tribunais, recortes) | Regra de encaminhamento → provedor de entrada faz POST JSON | Endereço com token (gerado pelo HiAdv) | Grátis a baixo custo (provedor de entrada) | **Sim** (`email_intimacoes`) | Padrão do mercado (Legal Mail trabalha por e-mail); não há API pública do Legal Mail documentada que eu tenha encontrado |
| Webhook genérico (Make, Zapier, n8n, Codilo, Advise e outros) | POST JSON `{ itens: [...] }` | Endereço com token | Depende da ferramenta | **Sim** (`webhook_intimacoes`) | Codilo/Advise: não achei documentação pública da API nesta pesquisa: integrar por webhook ou e-mail |
| Exportação CSV (ADVBOX, Projuris, Astrea) | Planilha colada | — | Grátis | **Sim** (`csv_intimacoes`) | [Integrações ADVBOX](https://advbox.com.br/blog/integracoes-advbox/) |
| AASP Intimações | API exclusiva para associados, sem custo além da anuidade; integra via fornecedor de software | Não informado na página | Grátis para associado | Só com contrato/credencial da AASP | [Notícia AASP](https://www.aasp.org.br/noticias/api-intimacoes-aasp-promove-maior-agilidade-na-gestao-de-processos/) |

Escolhidos (6, mínimo pedido era 5): DJEN por OAB, Escavador, JUDIT, e-mail encaminhado, webhook genérico, CSV.

### IA (cada escritório integra a sua)

| Provedor | Endpoint | Autenticação | Teste sem gastar tokens |
|---|---|---|---|
| OpenAI | `POST https://api.openai.com/v1/chat/completions` | `Authorization: Bearer` | `GET /v1/models` |
| Anthropic (Claude) | `POST https://api.anthropic.com/v1/messages` | `x-api-key` + `anthropic-version` | `GET /v1/models` |
| Google Gemini | `POST .../v1beta/models/{modelo}:generateContent` | cabeçalho `x-goog-api-key` (fora da URL) | `GET /v1beta/models` |
| Groq / OpenRouter / outros compatíveis | `{base}/chat/completions` (ex.: `https://api.groq.com/openai/v1`, `https://openrouter.ai/api/v1`) | Bearer | `GET {base}/models` |

Endpoints de IA: documentação oficial de cada provedor (conhecimento de referência, não reconsultado nesta sessão; conferir modelo padrão antes de publicar).

- **Onde a chave fica:** Supabase Vault (`vault.create_secret`), referência em `escritorio_conectores.segredo_id`, tabela sem acesso para `anon`/`authenticated`; só a edge function lê, via `conector_credencial_servidor` (service_role). A tela recebe só os 4 últimos caracteres.
- **Limites:** uma IA própria ligada por vez; registro de uso em `hiadv_ia_registrar`; o limite mensal de gasto existe hoje só para a Claude (`hiadv_ia_preparar`). Estender aos novos provedores é pendência.
- **LGPD:** contexto da Sara montado com o login de quem pergunta (`conector_ia_contexto`), padrão negar (`contextoSeguro`: só título/prazo/tipo/status de tarefas da própria pessoa e contagem de publicações), sem CPF, endereço ou dados de saúde. O escritório é o controlador e contrata o provedor de IA (operador): orientar a ler os termos de retenção de dados de cada provedor.
- **Regra 3:** respostas passam por `limparRespostaIA` (remove blocos de código e `<script>`); o prompt proíbe código.

### Outras funções que valem o mesmo modelo
- **WhatsApp:** Meta Cloud API (oficial; token do Business, ID do número); Z-API e Evolution API (não oficiais, risco de bloqueio do número). Envio sempre com confirmação humana (regra 4).
- **Assinatura:** ZapSign, Clicksign, D4Sign (chave já guardada; falta o adaptador de envio + webhook de assinado).
- **E-mail de saída:** SMTP do escritório ou Resend/Postmark com o domínio do escritório.
- **Agenda:** Google Calendar (OAuth por pessoa) para duas vias; hoje é iCal só leitura.
- **Transcrição:** chave Whisper (Groq/OpenAI) do escritório em vez de segredo global.

## Entrega 3 · O que foi implementado

| Arquivo | O que é |
|---|---|
| `src/data/conectores.ts` | Catálogo declarativo: `conector`, `campos` (segredo x config, obrigatório, padrão), `teste`, `implementacao` (`nao_testado_conta_real` em todos os novos), `validarCampos`, `lerEstadoConector`, `situacao`. Saíram os itens "Em breve" (WhatsApp, Gmail, Meta Ads) por causa da regra 5. |
| `src/routes/Integracoes.tsx` | Tela reformulada: ADM/fundador (`ehAdm` de `permissoes.ts`) salva, testa, liga/desliga, busca agora, gera endereço (mostrado uma vez), importa CSV e desconecta (com confirmação; apaga do cofre). Colaborador só lê o catálogo. |
| `src/data/api.ts`, `apiSupabase.ts`, `apiDemo.ts` | Métodos `conectores`, `conectorSalvar`, `conectorAtivar`, `conectorRemover`, `conectorEndereco`, `conectorAcao`. |
| `docs/sql/hiadv31-conectores.sql` | Tabela `escritorio_conectores` (fechada), `publicacoes_sem_processo` (caixa para publicações sem processo), RPCs com auditoria, funções só-service_role, `hiadv31_conferir()`. **Não aplicado** em lugar nenhum. |
| `supabase/functions/conectores/{index,nucleo}.ts` | Edge function (testar, capturar, importar CSV, conversar, agendado com `HIADV_AGENDA_SEGREDO`, webhook/e-mail por token com hash SHA-256) e núcleo puro com 6 adaptadores de intimação e 4 de IA. **Não publicada.** |
| Testes | `tests/unit/conectores-nucleo.test.ts` (respostas simuladas, SSRF, padrão negar), `tests/unit/conectores.test.ts`, `tests/e2e/configuracoes.spec.ts` (+3 cenários), mock em `tests/e2e/mock.ts`. |

**Deduplicação:** `fonte:id` (ou `fonte:h<FNV do CNJ+data+texto>` quando a origem não tem id) → `unique(processo_id, hash)` em `movimentacoes` e `unique(escritorio_id, hash)` na caixa. Publicação com CNJ de processo do escritório entra em `movimentacoes` com nome "Publicação oficial: …", então aparece na tela Publicações atual sem mudar `hiadv_publicacoes`.

## O que exige conta/chave do dono
1. Aplicar `hiadv31-conectores.sql` no TESTE e rodar `select * from hiadv31_conferir();`.
2. Publicar a função `conectores` no TESTE e cadastrar o segredo `HIADV_AGENDA_SEGREDO` (+ cron chamando `{agendado:true}` com o cabeçalho `x-hiadv-agenda`).
3. Contas para provar cada adaptador: token Escavador (créditos), api-key JUDIT, chave OpenAI/Gemini/Groq, um provedor de e-mail de entrada. Só então mudar `implementacao` para `testado`.

## Pendências
- Sara (lanhi-sistema) e a função `ia` ainda usam só a Claude: ligar a ação `conversar`/`ia` da função `conectores` quando o escritório tiver IA própria ativa.
- Limite mensal de gasto para os novos provedores de IA.
- Tela para ligar as publicações da caixa `publicacoes_sem_processo` a um processo.
- Escavador: o normalizador usa o formato de processo com última movimentação; conferir os campos com uma resposta real. Diários oficiais por OAB ficam na API v1 (não implementado).
- JUDIT: o corpo exato de `POST /requests` (`search.search_type/search_key`) e a forma de `page_data` precisam de conferência com conta real.
- `supabase/functions/conectores/index.ts` não passou por `deno check` (Deno não está instalado aqui); o `nucleo.ts` passou no `tsc` estrito e nos testes.
