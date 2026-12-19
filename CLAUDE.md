# HiAdv: instruções do projeto

Software jurídico (React + Vite, PWA, Supabase). Interface em pt-BR; código e nomes técnicos podem seguir o padrão já usado no repositório. Explicar decisões em linguagem simples.

## Posicionamento
- **Público-alvo:** jovens advogados, autônomos e pequenos escritórios, com demanda baixa a moderada.
- **Foco principal (núcleo):** captura de intimações e publicações, controle de prazos, fluxo simples de casos e tarefas, financeiro básico e acompanhamento do cliente (Meu Processo).
- O que não serve ao núcleo não ganha prioridade nem espaço na tela.

## Papéis e acesso
- **Fundador** (`code` / `acesso_code`): Deividy e Felipe. Administração do HiAdv (Central, adesões, manuais internos).
- **ADM** (`master`): gestor do escritório; só vê e mexe no próprio escritório.
- **Equipe** (`colaborador`): só o que o ADM liberou.
- **Parceiro**: acesso restrito ao que foi compartilhado com ele.
- Toda query, tabela, RPC e edge function respeita RLS isolada por `escritorio_id`. Nada cruza escritórios.

## Regras inegociáveis
1. **LGPD e sigilo.** Laudos, exames e dados de saúde são sensíveis. Minimizar dados, registrar auditoria, usar apenas seeds/dados fictícios em desenvolvimento e testes. Segredos só em variáveis de ambiente, nunca no repositório. Nunca pedir nem aceitar a chave `service_role` do Supabase.
2. **Ética OAB.** O sistema e a IA organizam, avisam e preparam rascunhos; parecer e decisão jurídica são do advogado. Sem promessa de resultado e sem captação indevida.
3. **A IA nunca gera código executável.** Só regras declarativas, validadas por schema antes do uso.
4. **Ações externas ou irreversíveis** (mensagem ao cliente, apagar dados, mudar fase do caso, status final) exigem confirmação explícita, simulação quando houver e registro em log.
5. **Não prometer o que não existe.** Nada de "em breve", "quando for lançado" ou recurso futuro em telas, site, planos e manuais.

## Recursos congelados
O código continua no repositório, mas fica fora do app (menu, barra, Mais, busca Ctrl+K, Configurações, manuais, rotas e listeners). As chaves ficam em `src/lib/recursos.ts`:
- **Recrutamento/RH** (`RECURSO_RECRUTAMENTO = false`): Recrutamento, Convites, Vaga pública, Resposta do candidato.
- **Chamadas de voz e vídeo** (`RECURSO_CHAMADAS = false`): iniciar chamada, gravação, compartilhar tela, aviso de chamada recebida, ChamadaGlobal.

Chat de texto, áudio e grupos continuam; controle de horas continua. Para reativar: mudar a chave para `true`, rodar a suíte e tirar o `test.skip` "congelado" dos e2e correspondentes (eles já usam a própria chave).

## Infraestrutura
- Cloudflare só como DNS até o sistema estabilizar (sem proxy, Workers ou regras extras).
- Publicação: nunca apagar o `CNAME`.
- Mudança de banco: primeiro no projeto de teste com dados fictícios; produção só com autorização dos gestores.

## Regras de engenharia
- Nunca alterar mais de 3 arquivos por tarefa sem antes apresentar um plano curto e pedir confirmação.
- Trabalhar em lotes pequenos (3 a 5 correções), rodando `npx tsc -p . --noEmit` e `npx vitest run` a cada lote.
- Antes de encerrar: `npm run build`, typecheck (`npx tsc -p . --noEmit`), `npm run lint` e os testes (`npx vitest run` e `npx playwright test`, que reaproveita o `dist`: buildar antes). Corrigir 100% dos erros.
- Nada é concluído sem teste. Manter `docs/PROGRESS.md` atualizado.

## Regras de design
- Interface limpa, direta e mobile-first (375px), sem rolagem lateral.
- Paleta do site felipelanhi.com.br (12/2026, substituiu a Pixel · Sprint · Check): fundo Névoa `#F4F7FC` com cartões brancos (no escuro, azul-noite `#0A1730` com cartões `#12254A`), barra lateral, topo e barra inferior em Marinho `#0B1B33` (no escuro, `#07122B`, `--sprint`), ações primárias em Azul Real `#1D4ED8` (`--accent`; no escuro `#2F5FD6`) e Azul Claro `#6F9BFF` (`--check`) só em destaques (ícone do item ativo do menu, aba da pasta, selos), com texto `--check-ink` `#0A1730` sobre ele. Os nomes `--pixel`, `--sprint` e `--check` ficaram da paleta anterior. O tema claro é o padrão. Texto corrido em Marinho `#0B1B33`, alerta em Vermelho Prazo `#C8243A`, aviso em Âmbar `#9A5B00` e "feito" em verde `#0B7A4B`. Contraste mínimo WCAG AA.
- Cantos discretos (12/2026, "tirar a cara de IA"): botões, campos e filtros com `--r-sm` (6px), cartões `--r` (8px), diálogos `--r-lg` (12px), selos 4px. Pílula (`--r-pill`) só em contadores, avatares, interruptores e barras de progresso. Sem ícone dentro de quadrado colorido e sem faixa colorida num lado só do cartão. Conferir com `npx impeccable detect src` (github.com/pbakaus/impeccable).
- Proibido: gradientes chamativos, sombras pesadas (no máximo `--shadow-pop`), excesso de bordas e cards dentro de cards.
- Sem textos longos explicativos nas telas: microcopy curta e humana (ex.: "Nenhum prazo vencendo hoje. Tudo em dia.").
- Datas, prazos, valores e contadores com números tabulares (`font-variant-numeric: tabular-nums`; classe utilitária `.num`).
- Mudanças visuais começam pelos tokens e componentes de `src/design/` e só depois vão aos casos pontuais.
- Chatbot com envio automático (aprovado por Felipe em 01/12/2026): no WhatsApp, só o roteiro do chatbot de primeiro atendimento é enviado sem confirmação; todo o resto continua exigindo confirmação e log.
