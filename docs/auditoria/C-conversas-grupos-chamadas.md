# Auditoria C - Conversas, grupos, comunidades, contatos, avisos e chamadas

Auditoria somente leitura. Nada em `src/` ou `tests/` foi alterado.

## Como foi testado
- App compilado com `npx vite build --outDir /tmp/audC-dist` e servido por servidor estático próprio (SPA).
- Modo demo sem a barra de prévia: `/login?demo&volta=/conversas` (e-mail `ana@silvaprado.exemplo.br`, senha `demo`).
- Playwright + Chromium com mídia falsa. Viewports: celular 390x844 (touch) e computador 1440x900. Screenshots em `/tmp/audC`.
- Chamada testada entre abas (BroadcastChannel) com 1 a 6 pessoas.

## Não verificado (limites do ambiente)
- Aviso de chamada recebida (Atender/Recusar): no demo `reuniaoMinhasAtivas` devolve `[]`, então só há leitura de código. [não verificado em aparelho real]
- WebRTC entre aparelhos reais, qualidade de áudio, eco, teclado virtual real, PiP real, gravação de tela real e compartilhar tela no celular. [não verificado em aparelho real]
- Notificações push e som de aviso em aparelho (só código de `src/lib/avisos.ts`).

## Resumo por gravidade
Bloqueante: 0 | Alta: 9 | Média: 24 | Baixa: 15 | Total: 48

---

## Itens

### C-001 - Chat abre no topo, não na última mensagem
- Tela: Conversas > abrir qualquer conversa (celular 390x844)
- Passo: abrir "Equipe Silva & Prado" ou "Júlia".
- Esperado: abre na mensagem mais recente (WhatsApp, ConversApp).
- Observado: scrollTop=0, scrollHeight=805, clientHeight=649. O usuário vê as mensagens mais antigas e precisa rolar.
- Gravidade: Alta
- Arquivo: `src/design/base.css:62` (`.cv-msgs{scroll-behavior:smooth}`) e `src/routes/Conversas.tsx` ~361-370 (`scrollIntoView` no `useEffect` de `q.isSuccess`).
- Sugestão: rolar sem animação na primeira carga (`behavior:'instant'` ou ajustar `scrollTop = scrollHeight`) e só animar para mensagens novas.

### C-002 - Compositor 7 px para fora da tela; a página rola
- Tela: chat aberto no celular
- Passo: abrir uma conversa e tentar rolar a página.
- Esperado: tela fixa, compositor sempre visível (WhatsApp).
- Observado: `.cv[data-aberta]` usa `calc(100dvh - 57px)` mas o cabeçalho real tem cerca de 64 px; scrollHeight da página 851 > 844.
- Gravidade: Média
- Arquivo: `src/shell/shell.css` ~934 e 1089-1100.
- Sugestão: usar variável CSS com a altura real do cabeçalho ou layout flex em coluna.

### C-003 - Sozinho na chamada, o quadro fica deslocado e cortado
- Tela: Chamada de voz/vídeo, estado inicial
- Passo: Chamada de vídeo e esperar sem ninguém entrar.
- Esperado: quadro centralizado e inteiro; texto "Esperando alguém entrar" legível (Google Meet).
- Observado: celular x=-179 w=374; computador x=-143 w=1296. Quadro cortado à esquerda e texto de espera cortado. É o estado inicial de toda chamada.
- Gravidade: Alta
- Arquivo: `src/shell/shell.css` 1112 (`.ch-espera`) e 1519-1520 (`.ch-grade`/`.ch-quadros`); `src/routes/Chamada.tsx`.
- Sugestão: centralizar com `margin:auto` e `min-width:0`, limitar largura ao contêiner.

### C-004 - Cabeçalho da chamada no celular quebra em várias linhas
- Tela: Chamada, celular
- Passo: entrar numa chamada na conversa "Equipe Silva & Prado".
- Esperado: título em uma linha com reticências e contador visível (Meet).
- Observado: título em 3 linhas ("Equipe / Silva & / Prado"), contador em 5, espremidos pelo chip de transcrição.
- Gravidade: Média
- Arquivo: `src/shell/shell.css` 1102-1105 (`.ch-topo`).
- Sugestão: `white-space:nowrap; text-overflow:ellipsis` no título e mover o chip para fora da linha.

### C-005 - Controles da chamada quebram em 2 linhas; "Sair" fica sozinho
- Tela: Chamada, celular
- Esperado: barra única com encerrar em destaque (Meet, WhatsApp).
- Observado: `flex-wrap:wrap`, botão Sair cai para a segunda linha.
- Gravidade: Média
- Arquivo: `src/shell/shell.css` 1577.
- Sugestão: botões só com ícone no celular e botão vermelho de encerrar sempre na mesma linha.

### C-006 - Rótulo do microfone está invertido
- Tela: Chamada
- Passo: olhar o botão de microfone com o mic ligado.
- Esperado: ícone/rótulo reflete o estado (microfone cortado = mudo) ou o rótulo da ação com ícone claro.
- Observado: mostra "Mudo" com o microfone ligado e "Falar" quando está mudo, o que confunde sobre o estado atual.
- Gravidade: Média
- Arquivo: `src/routes/Chamada.tsx` ~400-412.
- Sugestão: ícone de microfone riscado com aria-pressed e rótulo de estado ("Microfone ligado/desligado").

### C-007 - Avatar do próprio usuário mostra "V"
- Tela: Chamada, câmera desligada
- Observado: inicial "V" (de "Você") em vez da inicial do nome.
- Esperado: inicial ou foto do usuário (Meet).
- Gravidade: Baixa
- Arquivo: `src/routes/Chamada.tsx`.
- Sugestão: usar o nome real para a inicial e deixar "Você" como legenda.

### C-008 - Compartilhando tela com 6 pessoas, a faixa lateral corta quadros
- Tela: Chamada com tela compartilhada, computador
- Observado: a faixa tem scrollHeight 898 > 729; os últimos quadros (inclusive "Você") ficam fora, sem indicador de rolagem.
- Esperado: faixa rolável com indicador ou quadros menores (Meet).
- Gravidade: Média
- Arquivo: `src/shell/shell.css` 1548-1549 (`.ch-faixa`).
- Sugestão: reduzir altura dos quadros conforme a quantidade e mostrar "+N".

### C-009 - Microfone continua aberto ao sair do chat durante a gravação
- Tela: Chat > compositor > gravar áudio
- Passo: começar a gravar áudio e navegar para outra tela.
- Esperado: gravação cancelada e microfone liberado (WhatsApp).
- Observado: 1 track de áudio continua "live" depois de navegar; o limite de 5 min deixa de valer. Privacidade (LGPD).
- Gravidade: Alta
- Arquivo: `src/routes/Conversas.tsx` Compositor ~622-705 (sem cleanup no `useEffect`).
- Sugestão: no desmonte parar o MediaRecorder e todos os tracks e limpar o timer.

### C-010 - Busca sensível a acento
- Tela: lista de Equipe, Contatos, Comunidades
- Passo: buscar "julia" ou "previdenciario".
- Esperado: acha "Júlia" e "Previdenciário" (WhatsApp, ConversApp).
- Observado: nenhum resultado.
- Gravidade: Alta
- Arquivo: `src/routes/Conversas.tsx` ~100-104 e ~890-891 (`toLowerCase().includes`); `src/routes/ListaComunidades.tsx` (`casa()`).
- Sugestão: normalizar com `normalize('NFD').replace(/\p{Diacritic}/gu,'')` nos dois lados; criar função única de busca.

### C-011 - Texto digitado é perdido quando o envio falha
- Tela: chat de comunidade
- Passo: digitar um link bloqueado e enviar.
- Esperado: mensagem permanece no campo ou aparece como "não enviada, tentar de novo" (WhatsApp).
- Observado: o campo é limpo antes do envio; em erro só aparece toast.
- Gravidade: Alta
- Arquivo: `src/routes/Conversas.tsx` 634-641 (`enviarTexto`) e 375-383 (`mandar`).
- Sugestão: só limpar após sucesso, ou restaurar o texto no erro.

### C-012 - Apagar mensagem é imediato, sem confirmação, sem desfazer
- Tela: chat > menu da mensagem > Apagar
- Esperado: confirmação ou "Desfazer" e placeholder "Mensagem apagada" (WhatsApp).
- Observado: some na hora, sem rastro. Em escritório de advocacia a perda de registro é grave (regra 5 do CLAUDE.md: ação irreversível exige confirmação e log).
- Gravidade: Alta
- Arquivo: `src/routes/Conversas.tsx` ~411 e ~467.
- Sugestão: confirmar, usar exclusão lógica com placeholder e toast com Desfazer.

### C-013 - Menu da mensagem incompleto e sem Esc
- Tela: chat > menu da mensagem
- Esperado: Responder, Copiar, Encaminhar, Editar, Informações, Favoritar, Apagar; Esc fecha (WhatsApp).
- Observado: só Responder, Copiar, reações e Apagar; Esc não fecha o menu.
- Gravidade: Média
- Arquivo: `src/routes/Conversas.tsx` ~427-472.
- Sugestão: adicionar Encaminhar e Editar (com marca "editada"), tratar Esc.

### C-014 - Sem status de entrega/leitura
- Tela: chat
- Esperado: horário com ✓ / ✓✓ (WhatsApp).
- Observado: não há indicador de enviada, entregue ou lida.
- Gravidade: Média
- Arquivo: `src/routes/Conversas.tsx` Balao.
- Sugestão: mostrar estado de envio (enviando, enviada, erro) pelo menos.

### C-015 - Toque na citação não leva à mensagem original
- Tela: chat > resposta citada
- Esperado: rola até a mensagem e destaca (WhatsApp).
- Observado: nada acontece.
- Gravidade: Baixa
- Arquivo: `src/routes/Conversas.tsx` Balao.
- Sugestão: `scrollIntoView` com destaque temporário.

### C-016 - Sem divisor "N mensagens não lidas" nem botão "ir para o fim"
- Tela: chat
- Esperado: divisor na primeira não lida e botão flutuante com contagem (WhatsApp).
- Observado: ausentes.
- Gravidade: Média
- Arquivo: `src/routes/Conversas.tsx` Fio ~343-424.
- Sugestão: guardar último lido e renderizar divisor; botão quando longe do fim.

### C-017 - Toque longo na mensagem pode fechar o menu ao soltar
- Tela: chat, celular
- Passo: pressionar e segurar uma mensagem 450 ms e soltar.
- Esperado: menu fica aberto (WhatsApp).
- Observado (emulação de toque): o clique ao soltar dispara `setMenu(null)` do `.cv-fio` e fecha o menu; também dispara seleção de texto. [não verificado em aparelho real]
- Gravidade: Alta
- Arquivo: `src/routes/Conversas.tsx` 386 e 443-444.
- Sugestão: ignorar o clique logo após o toque longo (flag por ~300 ms), `user-select:none` e `-webkit-touch-callout:none` no balão, `preventDefault` no `contextmenu`.

### C-018 - Lista de conversas sem seleção, arquivar, filtros e abas
- Tela: Conversas (lista)
- Passo: segurar uma conversa; procurar filtros.
- Esperado: toque longo seleciona; arquivar, fixar, silenciar, apagar em lote; filtros "Não lidas"; abas Novos/Meus/Outros (ConversApp).
- Observado: toque longo abre a conversa; não há seleção, arquivar, apagar, filtros nem abas. Só Comunidades tem seleção.
- Gravidade: Alta
- Arquivo: `src/routes/Conversas.tsx` (lista da Equipe), `src/routes/ListaComunidades.tsx` (padrão a replicar).
- Sugestão: reaproveitar a seleção de Comunidades na lista da Equipe; chips de filtro.

### C-019 - Cabeçalho do chat trunca nome e status no celular
- Tela: chat, celular
- Observado: "Júlia ...", "Equipe Silva ..." e "visto há ..." truncados por 4 botões de 40 px.
- Gravidade: Média
- Arquivo: `src/routes/Conversas.tsx` cabeçalho do chat; `src/shell/shell.css`.
- Sugestão: mover ações secundárias para menu "⋮".

### C-020 - Alvos de toque menores que 44 px
- Medidos: reação 29x22; mensagem em campo 40x40; play 34x34 e velocidade 34x24 do áudio; botões do seg (8 horas/Sempre/sons) 36 px de altura; switches 44x24; fechar do painel 33x44 com × minúsculo; ações da barra de seleção 36 px; botão de redimensionar do mini 28x28; ações da mensagem 28x28 (e ocultas no celular); botão Enviar 40 px.
- Esperado: mínimo 44x44 (Material/Play Store: 48 dp).
- Gravidade: Média
- Arquivo: `src/shell/shell.css` (blocos `.cv-*`, `.ch-*`), `src/routes/Conversas.tsx`, `src/routes/PreferenciasConversa.tsx`.
- Sugestão: `min-height:44px; min-width:44px` ou área de toque por pseudo-elemento.

### C-021 - Painéis de grupo, comunidade e contato sem margem lateral
- Tela: dados do grupo, comunidade, ficha do contato (celular)
- Observado: textos e campos colados na borda; "42/500" e "Salvar" no limite.
- Gravidade: Média
- Arquivo: `src/routes/GrupoPainel.tsx` (`.gp` sem padding lateral), `ComunidadePainel.tsx`, `ContatoDialog.tsx`.
- Sugestão: padding lateral de 16 px.

### C-022 - Interruptores aparecem como caixa de seleção quadrada
- Tela: GrupoPainel, PreferenciasConversa
- Observado: `role=switch` renderizado como checkbox.
- Esperado: interruptor deslizante (WhatsApp, Android).
- Gravidade: Média
- Arquivo: `src/routes/GrupoPainel.tsx`, `src/routes/PreferenciasConversa.tsx`, CSS correspondente.
- Sugestão: estilizar `input[role=switch]` com `appearance:none` e trilho/botão.

### C-023 - Botão "Padrão" da cor do grupo cortado ("Padr")
- Tela: GrupoPainel
- Gravidade: Baixa
- Arquivo: `src/routes/GrupoPainel.tsx`.
- Sugestão: largura automática e `flex-shrink:0`.

### C-024 - Grupo sem foto, link de convite e mídia/documentos
- Tela: GrupoPainel
- Esperado: foto do grupo, link de convite, mídia/documentos compartilhados (WhatsApp).
- Observado: só emoji e cor.
- Gravidade: Média
- Arquivo: `src/routes/GrupoPainel.tsx`.
- Sugestão: planejar para pós-lançamento se não for crítico; ao menos aba Mídia e documentos.

### C-025 - Ficha do contato sem abas, etiquetas, notas, agendadas, arquivar, bloquear
- Tela: Contatos > ficha ("Sobre o contato")
- Esperado: abas Detalhes/Histórico, etiquetas com cor, notas internas, mensagens agendadas, Arquivar e Bloquear (ConversApp).
- Observado: nenhum desses recursos existe.
- Gravidade: Alta
- Arquivo: `src/routes/Conversas.tsx` `PainelContato` ~918-999; `src/routes/ContatoDialog.tsx`.
- Sugestão: no mínimo Detalhes/Histórico, Notas e Arquivar/Bloquear antes do lançamento; resto em fase seguinte.

### C-026 - Ficha: qualquer campo abre o mesmo formulário com foco no Nome; erros não são por campo
- Tela: ficha do contato
- Esperado: cada campo abre a própria edição (ConversApp); erro junto ao campo.
- Observado: formulário único com foco em Nome; validação genérica.
- Gravidade: Média
- Arquivo: `src/routes/ContatoDialog.tsx`, `Conversas.tsx` ~918-999.
- Sugestão: passar o campo tocado como foco inicial e mostrar erro por campo.

### C-027 - "Remover contato" sem desfazer e com alvo 130x24
- Tela: ficha do contato
- Gravidade: Média
- Arquivo: `src/routes/Conversas.tsx` ~918-999.
- Sugestão: confirmação, toast com Desfazer e botão de 44 px.

### C-028 - Não existe histórico global de chamadas
- Tela: Conversas / Chamadas
- Esperado: aba Chamadas com todas (WhatsApp, ConversApp).
- Observado: só o modal "Chamadas anteriores" dentro de cada conversa.
- Gravidade: Média
- Arquivo: `src/routes/Conversas.tsx` `HistoricoChamadas`.
- Sugestão: aba Chamadas na lista, com filtro de perdidas.

### C-029 - Histórico sem ícone de perdida/entrada/saída e sem "ligar de volta"
- Tela: Chamadas anteriores
- Gravidade: Média
- Arquivo: `src/routes/Conversas.tsx` `HistoricoChamadas`.
- Sugestão: ícones por tipo, cor vermelha para perdidas e botão de retorno.

### C-030 - Quem chama não vê "Chamando..." nem tempo limite
- Tela: Chamada
- Observado: entra direto na sala com "Esperando alguém entrar"; sem estado de toque e sem fim por não atendimento.
- Esperado: "Chamando..." e encerramento automático (WhatsApp).
- Gravidade: Média
- Arquivo: `src/routes/Chamada.tsx`, `src/lib/chamadaMotor.ts`.
- Sugestão: estado "chamando" com limite (ex.: 45 s, igual ao toque) e registro de perdida.

### C-031 - Chamada com 2 pessoas no celular: quadros pequenos com grande margem
- Tela: Chamada, celular
- Gravidade: Baixa
- Arquivo: `src/shell/shell.css` 1519-1520.
- Sugestão: dividir a altura em duas metades que ocupam toda a largura.

### C-032 - Gravar chamada usa `confirm()` nativo
- Tela: Chamada > Gravar
- Esperado: diálogo do app com aviso de consentimento (LGPD).
- Gravidade: Baixa
- Arquivo: `src/routes/Chamada.tsx`.
- Sugestão: modal próprio, com aviso a todos os participantes.

### C-033 - Compartilhar tela e Gravar não aparecem no celular
- Tela: Chamada, celular
- Esperado: Meet oferece compartilhar tela no Android. [não verificado em aparelho real]
- Gravidade: Média
- Arquivo: `src/shell/shell.css` (ocultação em mobile), `src/routes/Chamada.tsx`.
- Sugestão: confirmar se é decisão de produto; senão, menu "Mais".

### C-034 - Arquivo .exe é aceito no chat
- Tela: chat > anexar
- Observado: o `accept` não impede; só valida 25 MB e arquivo vazio.
- Esperado: bloquear executáveis e scripts (segurança; WhatsApp bloqueia).
- Gravidade: Média
- Arquivo: `src/routes/Conversas.tsx` Compositor ~613-755.
- Sugestão: lista de extensões bloqueadas (.exe .bat .cmd .js .vbs .scr .msi .apk) no cliente e no servidor.

### C-035 - Anexo é enviado direto, sem pré-visualização nem legenda
- Tela: chat > anexar
- Esperado: tela de prévia com legenda e botão enviar (WhatsApp).
- Observado: envia na hora; até 10 arquivos, o excedente é cortado em silêncio.
- Gravidade: Média
- Arquivo: `src/routes/Conversas.tsx` Compositor.
- Sugestão: bandeja de prévia com remover e legenda; avisar sobre o limite de 10.

### C-036 - Imagem abre em nova aba, sem visualizador
- Tela: chat > toque na imagem
- Esperado: visualizador interno com fechar e deslizar (WhatsApp).
- Observado: `target=_blank`; no PWA instalado sai do app.
- Gravidade: Média
- Arquivo: `src/routes/Conversas.tsx` AnexoView.
- Sugestão: lightbox interno.

### C-037 - Toasts de erro empilham e cobrem o chat
- Tela: chat, vários erros seguidos
- Gravidade: Baixa
- Arquivo: componente de toast global.
- Sugestão: limitar a 1-2 e agrupar iguais.

### C-038 - Mensagem de 25 MB não cita o arquivo
- Gravidade: Baixa
- Arquivo: `src/routes/Conversas.tsx` Compositor.
- Sugestão: "arquivo.pdf passa de 25 MB".

### C-039 - Gravação de áudio menor que 0,8 s é descartada em silêncio
- Gravidade: Baixa
- Arquivo: `src/routes/Conversas.tsx` Compositor.
- Sugestão: toast "Segure um pouco mais" ou aviso equivalente.

### C-040 - Áudio sem gesto de segurar para gravar
- Esperado: segurar o microfone e deslizar para cancelar (WhatsApp).
- Observado: toque inicia; depois 3 botões. Funciona (gravar, ouvir, velocidade), mas diferente do padrão.
- Gravidade: Baixa
- Arquivo: `src/routes/Conversas.tsx` Compositor.
- Sugestão: opcional; manter e deixar os botões com 44 px.

### C-041 - Comunidades em ordem alfabética, não por atividade
- Gravidade: Baixa
- Arquivo: `src/data/conversas.ts` ~436 (`listaComunidades`).
- Sugestão: ordenar por última mensagem, com fixadas no topo.

### C-042 - Dois botões "Sair" com significados diferentes
- Tela: Comunidades com seleção ativa
- Observado: "Sair" do logout no topo e "Sair" (da comunidade) na barra de seleção; risco de sair da conta sem querer, ou da comunidade.
- Gravidade: Média
- Arquivo: `src/routes/ListaComunidades.tsx`, `src/shell/` (barra global).
- Sugestão: renomear para "Sair da comunidade" e mover o logout para o menu de perfil.

### C-043 - Tab passa por cerca de 14 itens antes da lista de conversas
- Gravidade: Baixa
- Arquivo: `src/shell/`.
- Sugestão: link "Pular para o conteúdo".

### C-044 - Barra global do shell ocupa cerca de 65 px sobre o chat no celular
- Tela: chat, celular
- Observado: voltar, busca, tema e "Sair" (logout, 36 px) sempre visíveis acima do chat.
- Esperado: chat em tela cheia com cabeçalho próprio (WhatsApp).
- Gravidade: Média
- Arquivo: `src/shell/shell.css`, `src/shell/`.
- Sugestão: esconder a barra global quando houver conversa aberta no celular.

### C-045 - Na prévia (`/experimentar`) a barra empurra o compositor para fora da primeira tela
- Observado: compositor em y de cerca de 848-921.
- Gravidade: Baixa
- Arquivo: `src/shell/shell.css` (altura fixa que ignora a barra de prévia).
- Sugestão: descontar a altura da barra de prévia.

### C-046 - Chamada ampliada: `aria-modal=true` sem prender o foco
- Passo: ampliar a chamada e apertar Tab 8 vezes.
- Observado: o foco sai da chamada para a página de trás; Esc não faz nada.
- Gravidade: Baixa
- Arquivo: `src/routes/Chamada.tsx`.
- Sugestão: prender o foco ou remover `aria-modal`.

### C-047 - Botões do aviso de chamada recebida podem ter alvo pequeno
- Observado só no código: `.av-bts` com padding de 9 px, sem 44 px garantidos; o fluxo Atender/Recusar não pôde ser testado. [não verificado em aparelho real]
- Gravidade: Baixa
- Arquivo: `src/shell/AvisosConversas.tsx`, `src/shell/shell.css` (`.av-pilha`, `.av-bts`).
- Sugestão: `min-height:44px`.

### C-048 - Aviso do console: fonte woff2 pré-carregada e não usada
- Gravidade: Baixa
- Arquivo: `index.html` (link preload da fonte).
- Sugestão: remover o preload ou alinhar com a fonte realmente usada.

---

## Funciona bem (verificado)
Reações, responder, copiar; gravar, ouvir e velocidade do áudio; carrossel de mensagens; edição de grupo, admin, remover e sair (com confirmação); comunidades com seleção, toast "Desfazer", fixar e silenciar; mini da chamada (arrastar, limitar às bordas, redimensionar entre 200 e 520 px, posição salva, continua ao navegar, digitar no chat durante a chamada).

## Silenciadas
Silenciadas não avisarem: verificado só por leitura de código (`deveAvisarMensagem` em `src/lib/avisos.ts`); não testado em aparelho.
