# Site, HiAdv e Meu Processo: separação, funções e plano (30/11/2026)

Decisões do Felipe nesta data:
- O cliente pode enviar documentos pelo Meu Processo.
- O documento enviado vai para a pasta do cliente (nome completo) no Google Drive do escritório a que ele pertence.
- O controle das pastas e da conferência é da equipe do ADM de cada escritório.
- A visão do escritório (o que vai para o cliente) fica dentro do HiAdv. Nada de segundo app.
- O processo de cada cliente precisa ser consultável na íntegra e clicável dentro do HiAdv. Hoje a tela é só ilustrativa.

## 1. As três partes

| Parte | Quem usa | Endereço | Acesso | O que NÃO faz |
|---|---|---|---|---|
| **Site** | Quem ainda não é cliente do HiAdv | hiadv.com.br | Público | Não mostra dado de nenhum escritório |
| **HiAdv** (multiescritório) | Fundadores, ADM, equipe e parceiro de cada escritório | hiadv.com.br/#/… (app) | Login. RLS por `escritorio_id`; papéis em `permissoes.ts` | Um escritório nunca vê outro |
| **Meu Processo** | Cliente final de um escritório | /mp/{token} (hoje `/acompanhar/$token`) | Link pessoal com token (64 hex), validade e registro de acesso | Não mostra anotação interna, publicação não revisada nem dado de outro cliente |

Fluxo de dados entre elas:
```
DJEN / integrações ──> HiAdv (processo, publicações, prazos, tarefas)
                        │  equipe revisa na caixa "Para o cliente"
                        ▼
                     Meu Processo (só itens publicados) ──> cliente
                        ▲  envio de documento (foto/PDF)
                        │
             HiAdv: conferir → aceitar/recusar → Drive do escritório / pasta do cliente
```

## 2. Inventário de telas e situação real (código em 30/11)

Situações possíveis: **Real** (lê e grava no banco), **Parcial** (lê, mas falta parte) e **Ilustrativa** (mostra, mas não funciona de verdade).

### Site
| Área clicável | Situação | Correção |
|---|---|---|
| Entrar, Testar 14 dias, planos, adesão (`/aderir`) | Real | Trocar preços (139,00 / 184,50 / 438,90) e lista do Pleno |
| Prévia interativa de telas | Ilustrativa por natureza (demonstração) | Manter marcada como exemplo fictício |
| Calculadora de prazo (prévia nova) | Real no aparelho, mesma regra do app | Levar para o site oficial |

### HiAdv
| Tela | Situação | Falta |
|---|---|---|
| Seu dia, Tarefas, Agenda, Atendimentos, Clientes (lista e ficha) | Real | — |
| Publicações | Parcial | Captura do DJEN parada desde 20/11 (ponte Oracle + v14) |
| **Processo** (`DetalheProcesso.tsx`, 95 linhas) | **Ilustrativa** | É só uma janela com número, cliente, casos ligados e publicações filtradas. Não tem movimentações, partes, documentos, prazos nem histórico. Ver §3 |
| Ficha do caso | Real | Ligar com o processo completo |
| Financeiro, Relatórios, Horas | Real | Boleto/Pix (Asaas) e assinatura só guardam a chave |
| Integrações | Parcial | Escavador/JUDIT, IA e Drive sem teste ao vivo |
| Caixa "Para o cliente" = **Suporte ao cliente** (`/suporte`) | Real: rascunhos automáticos, editar, descartar, publicar em lote, publicadas, conversas, nova atualização | Faltam regras do ADM (publicar rotina sem revisão), resumo quinzenal e push |
| Pedidos de documento ao cliente | Não existe | Ver §5 |

### Meu Processo
| Área | Situação | Falta |
|---|---|---|
| Fase do caso e compromissos | Real, mas mínima (`portal.ts`: área, fase, desde, compromissos) | Régua de etapas, explicação, próximo passo |
| Novidades publicadas e conversa | Real (`src/mp`) | — |
| Agenda com 2 alarmes (.ics) e Como chegar | Real (30/11) | Mapa embutido com Street View depende da chave Google |
| Envio de documentos, push | Não existem | Ver §5 e §6 |

## 3. Processo na íntegra no HiAdv (rota própria `/processos/$id`)
A janela atual dá lugar a uma página inteira, com abas:
1. **Capa:** número (copiar), classe, assunto, órgão/vara, tribunal, partes e advogados, valor da causa, data de distribuição, fase automática, OABs do escritório, situação da captura ("DJEN ok às 14h07" / "falhou").
2. **Andamentos:** todas as movimentações (`movimentacoes`) e publicações em uma linha do tempo, com busca, filtros (publicações, decisões, perícia, audiência) e leitura do texto completo. Cada item tem as ações **Criar prazo**, **Criar tarefa**, **Enviar ao cliente** e **Marcar como lido**.
3. **Prazos e tarefas:** os ligados ao processo, com conferência e prazo fatal.
4. **Documentos:** pasta do cliente no Drive (lista e abrir), documentos recebidos pelo Meu Processo e pedidos em aberto.
5. **Cliente vê:** exatamente o que o cliente enxerga hoje, com o que foi publicado, quando e por quem.
6. **Histórico:** registro de auditoria de quem fez o quê.

Permissões: segue `permissoes.ts` (equipe só vê se o ADM liberou; parceiro só o compartilhado). Toda leitura passa por RPC com RLS.

## 4. Caixa "Para o cliente" (dentro do HiAdv)
- Cada novidade (publicação, movimentação, compromisso, pedido de documento) gera um item já traduzido por **modelos fixos** por tipo de evento (sem IA).
- Ações: Publicar, Editar e publicar, Só interno, Publicar todos.
- Regras do ADM: avisos imediatos (perícia, audiência, documento), rotina sem revisão (opcional), resumo quinzenal automático e mostrar ou não os honorários. Sentenças e decisões exigem advogado.
- Ao publicar, o item vai para o Meu Processo e dispara o aviso push (§6).

## 5. Documentos do cliente → Drive do escritório
1. **Pedido:** a equipe cria o pedido no processo, de forma livre ou a partir de uma exigência (INSS ou juízo), com nome do documento, prazo, foto de exemplo e observação.
2. **Envio pelo cliente:** câmera do app com várias páginas (junta tudo em PDF), recorte automático, aviso de foto escura ou tremida e envio que retoma se a internet cair. Também aceita arquivo da galeria ou PDF.
3. **Entrada:** o arquivo vai para um bucket privado do Supabase, separado por `escritorio_id/cliente_id`, criptografado e sem link público. Ninguém fora da equipe daquele escritório acessa.
4. **Conferência (equipe do ADM):** Aceitar, ou Recusar com motivo. Quando há recusa, o cliente é avisado na hora e o pedido reabre.
5. **Drive:** ao aceitar, o HiAdv salva na pasta do cliente no Drive do escritório:
   - Cada cliente tem um campo `drive_pasta_id`. O ADM escolhe a pasta existente (com o nome completo) pelo seletor do Google ou manda o HiAdv criá-la com o nome completo.
   - Nome do arquivo: `aaaa_mm_dd - Documento - Nome do Cliente.pdf`.
   - Usa a conexão Google do escritório (escopo `drive.file`, só o que o HiAdv criou ou o ADM escolheu).
   - Depois de salvo no Drive, a cópia do bucket é apagada em até 30 dias (minimização, LGPD).
6. **Lembretes ao cliente:** até enviar, ou até o prazo vencer, por exemplo 3 dias antes e no dia.

Pendências para esta parte:
- Projeto Google Cloud do HiAdv: tela de consentimento OAuth.
- Termos e Privacidade: incluir o recebimento de dados de saúde enviados pelo cliente.

## 6. Avisos e alarmes no celular do cliente
- **Push (Web Push com chaves VAPID):** o Meu Processo pede permissão. Funciona no Android; no iPhone, só com o app instalado na tela inicial (iOS 16.4+), e o app ensina como. Disparos: item publicado, documento pedido ou recusado, e perícia/audiência na véspera e 3 horas antes.
- **Agenda com dois alarmes:** o botão "Pôr na agenda" gera o evento com alerta 1 dia antes e 3 horas antes. Toca mesmo offline e mesmo sem permissão de push. Android e iPhone.
- **Despertador do Relógio:** impossível por app web; só com app nativo (fora do escopo agora).
- **Sem push:** a equipe continua com o link pronto do WhatsApp.

## 7. Conversa e atendente automático
- Mensagens cliente ↔ equipe (texto e foto), com horário de atendimento.
- O atendente responde na hora só com dados do próprio caso: fase, próximo compromisso, o que levar e documentos pendentes. Fora disso, passa para a equipe. Sem opinião jurídica e sem promessa de resultado. No Sênior com chave de IA do escritório, a redação fica mais natural, dentro dos mesmos limites.

## 8. Ordem de construção (lotes pequenos, banco de teste primeiro)
1. Processo na íntegra (`/processos/$id`) com capa, andamentos e ações.
2. Caixa "Para o cliente" e modelos de tradução, com Meu Processo mostrando os itens publicados.
3. Push e agenda com dois alarmes.
4. Pedidos de documento, envio por câmera, conferência e Drive.
5. Novo Meu Processo (início, linha do tempo, documentos) no visual da proposta.
6. Conversa e atendente automático.
7. Site oficial atualizado só com o que estiver pronto.

Cada lote tem migration, RLS, testes (vitest + e2e) e registro em PROGRESS.md.
