# R — Referências de UX e ferramentas de verificação (HiAdv)

Data: 27/11/2026. Escopo: base de comparação para as auditorias A–D. Sem alterações em `src/` ou `tests/`.

**Grau de confiança de cada valor**
- **[V]**: verificado nesta pesquisa numa fonte citada.
- **[P]**: padrão público consolidado (documentação oficial M3/HIG/WCAG), citado de memória técnica. Confira no link antes de usar como regra dura.
- **[?]**: não consegui confirmar (ex.: ADVBOX e ConversApp, cujas centrais exigem navegação logada ou não foram encontradas). Trate como hipótese.

Fontes principais:
- M3: https://m3.material.io (componentes, motion, acessibilidade)
- Snackbar: https://material.io/components/snackbars
- Apple HIG: https://developer.apple.com/design/human-interface-guidelines
- WCAG 2.2 (alvo 2.5.8, arrastar 2.5.7): https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html
- Vercel Web Interface Guidelines: https://github.com/vercel-labs/web-interface-guidelines **[V]** (README lido)
- Google Meet PiP: https://support.google.com/meet/answer/13665919 **[V]**
- Layouts do Meet: https://support.google.com/meet/answer/9292748 e /10550593
- WhatsApp, apagar para todos: https://blog.whatsapp.com/deleting-messages-for-everyone
- WhatsApp, editar em até 15 min: https://techcrunch.com/2023/05/22/whatsapp-now-lets-you-edit-messages-with-a-15-minute-time-limit **[V]** (título da matéria)

---

## 1. Base transversal (vale para todas as telas)

| Detalhe | Referência | Critério verificável no HiAdv |
|---|---|---|
| Alvo de toque | M3: 48×48dp; HIG: 44×44pt; WCAG 2.5.8: mínimo de 24px; Vercel: 44px no celular **[V]** | Todo elemento clicável tem ≥ 44×44 CSS px (meta de 48) quando `pointer: coarse` |
| Espaço entre alvos | M3: 8dp entre alvos **[P]** | ≥ 8px entre ícones vizinhos |
| Fonte de input | Vercel: ≥ 16px, senão o iOS dá zoom **[V]** | `input, textarea, select` com `font-size` ≥ 16px |
| Zoom | Vercel: nunca bloquear **[V]** | O viewport não tem `maximum-scale=1` nem `user-scalable=no` |
| Feedback de toque | M3: ripple ou camada de estado pressionado com ~10–12% de opacidade **[P]** | `:active` visível em todo botão; `-webkit-tap-highlight-color` definido; `touch-action: manipulation` |
| Foco | Vercel: anel visível com `:focus-visible` **[V]** | Tab mostra o anel em 100% dos controles; nenhum header fixo o encobre |
| Durações de animação | M3 motion: short 50–200ms, medium 250–400ms, long 450–600ms; easing "emphasized" **[P]** | Micro (toque, troca de estado): 100–200ms. Entrada de sheet ou diálogo: 250–350ms. Saída: ~20–30% mais curta que a entrada |
| Movimento reduzido | Vercel: respeitar `prefers-reduced-motion` **[V]** | Com o modo reduzido ligado, nenhuma transição passa de 0,01s nem usa translate/scale |
| Carregamento | Vercel: atraso de 150–300ms para mostrar e tempo mínimo de 300–500ms na tela; "Salvando…" com reticências **[V]** | Spinner ou skeleton não pisca em respostas rápidas; textos de progresso terminam em "…" (U+2026) |
| Botão em carregamento | Vercel: manter o rótulo e mostrar o indicador **[V]** | O botão não muda de largura e fica `disabled` + `aria-busy` |
| Ação destrutiva | Vercel: confirmar ou oferecer Desfazer **[V]**; M3: snackbar com uma ação **[P]** | Apagar reversível → snackbar "… excluído" + DESFAZER. Irreversível → diálogo com verbo específico ("Excluir processo") |
| Snackbar | M3: 1 ação no máximo, texto curto, 4–10s; não cobre a barra de navegação; sem ícone **[P]** | Duração de 4s sem ação e de ≥ 6s com Desfazer; acima da bottom nav; `aria-live="polite"`; uma por vez |
| Atualizações assíncronas | Vercel: aria-live polite **[V]** | Toasts e erros de campo anunciados ao leitor de tela |
| Gestos | WCAG 2.5.7 e Vercel: todo arrastar ou deslizar tem alternativa por toque/teclado **[V]** | Kanban tem "Mover para…" no menu; deslizar para responder tem a opção "Responder" no toque longo |
| Overscroll | Vercel: `overscroll-behavior: contain` em modais e drawers **[V]** | Rolar dentro de uma sheet não rola a página por trás |
| Voltar e rolagem | Vercel: o voltar restaura a rolagem; estado na URL **[V]** | Abrir uma ficha e voltar devolve a lista na mesma posição e com os filtros na URL |
| Links | Vercel: navegação é `<a>`, nunca `<div>` **[V]** | Itens de lista que navegam são `<a href>` |
| Estado vazio | M3/HIG: explicar o motivo e oferecer a próxima ação **[P]** | Cada lista vazia tem 1 frase + 1 botão (ex.: "Nenhuma tarefa para hoje." + "Nova tarefa") |
| Mensagens de erro | HIG/M3: dizer o que houve e como resolver, sem culpar a pessoa **[P]** | Nenhum erro cru ("Error", "undefined", código do Supabase) aparece na tela; formato: "Não foi possível salvar. Verifique a conexão e tente de novo." |
| Pontuação pt-BR | Norma culta | Botões sem ponto final; frases de mensagem com ponto; reticências "…"; aspas “ ”; datas dd/mm/aaaa; hora 14h30 ou 14:30 (escolher uma só); moeda "R$ 1.234,56" |
| Contraste | WCAG 1.4.3 / 1.4.11 | Texto ≥ 4,5:1; texto grande e ícones ≥ 3:1, nos modos claro e escuro |

## 2. Por funcionalidade

### Seu dia / dashboard
| Detalhe | Referência | Critério HiAdv |
|---|---|---|
| Foco no que vence hoje | ClickUp Home/"My Work" agrupa por Hoje, Atrasadas e Próximas **[?]** (help.clickup.com) | Ordem fixa: Atrasadas (vermelho) → Hoje → Próximos 7 dias; contador em cada grupo |
| Puxar para atualizar | M3: indicador circular puxado do topo **[P]** | No PWA, puxar dispara o refetch e mostra o indicador; ou existe um botão "Atualizar" |
| Saudação e data | — | "Bom dia, {nome}" conforme a hora local; data por extenso ("quinta-feira, 27 de novembro") |

### Lista e ficha de cliente / ficha de contato
| Detalhe | Referência | Critério HiAdv |
|---|---|---|
| Item de lista | M3 list: 56dp com 1 linha, 72dp com 2, 88dp com 3; avatar de 40dp; margem de 16dp **[P]** | Altura de linha ≥ 56px; avatar com 40px; padding lateral de 16px |
| Busca | M3 search bar no topo **[P]** | A busca filtra enquanto se digita (debounce de 150–300ms), ignora acentos e mostra "Nenhum cliente encontrado para “x”." |
| Ficha de contato | WhatsApp: foto grande, nome e ações rápidas (ligar, vídeo, buscar) abaixo; mídia compartilhada **[P]** | Ações primárias (WhatsApp, ligar, e-mail) como botões de ≥ 48px com rótulo; telefone e CPF copiáveis com toast "Copiado" |
| Dados sensíveis (LGPD) | — | CPF mascarado por padrão (***.123.456-**), e revelar fica no log |

### Ficha de processo (CNJ)
| Detalhe | Referência | Critério HiAdv |
|---|---|---|
| Número CNJ | Res. CNJ 65/2008: NNNNNNN-DD.AAAA.J.TR.OOOO | Exibido sempre com a máscara; dígito verificador validado (mod 97) com o erro "Número CNJ inválido. Confira os dígitos."; botão de copiar |
| Andamentos | ADVBOX/Astrea: linha do tempo invertida **[?]** | O andamento mais recente aparece no topo; data à esquerda; agrupado por mês |
| Prazos | — | Prazo em dias úteis indicado como tal; cores: vence hoje = âmbar, vencido = vermelho, com texto além da cor |

### Kanban com arrastar no toque
| Detalhe | Referência | Critério HiAdv |
|---|---|---|
| Início do arrasto no toque | ClickUp/Trello no celular: toque longo para levantar o cartão **[?]**; HIG: o toque longo leva ~500ms **[P]** | O arrasto começa após 250–500ms de pressão ou ao mover > 8px pela alça; a rolagem horizontal continua funcionando |
| Feedback | M3 drag: elevação mais alta e leve escala **[P]** | O cartão levantado ganha sombra e scale de 1,02–1,05; o placeholder mostra onde vai cair; vibração `navigator.vibrate(10)` quando houver suporte |
| Auto-rolagem | — | Arrastar perto da borda (≤ 40px) rola a coluna e o quadro |
| Alternativa | WCAG 2.5.7 **[V]** | Menu do cartão com "Mover para fase…" |
| Mudança de fase | Regra 5 do CLAUDE.md | Fase final pede confirmação; as demais aplicam com snackbar "Movido para {fase}" + DESFAZER |

### Tarefas
| Detalhe | Referência | Critério HiAdv |
|---|---|---|
| Concluir | ClickUp e Google Tasks: checkbox circular, item risca e sai **[P]** | Checkbox de ≥ 48px de área; animação de 150–200ms; snackbar "Tarefa concluída" + DESFAZER |
| Deslizar | Gmail/M3: deslizar para arquivar ou concluir, com ícone e cor revelados **[P]** | Se houver swipe: limiar ≥ 40% da largura, ícone revelado, mesma ação no menu |
| Criação rápida | — | FAB ou "+" abre o campo com o teclado já aberto; Enter salva; data opcional ("hoje", "amanhã") |

### Agenda
| Detalhe | Referência | Critério HiAdv |
|---|---|---|
| Visões | Google Calendar: Agenda/Dia/Semana/Mês **[P]** | No celular, abre na visão lista ("Agenda"); "Hoje" sempre a 1 toque |
| Formato | pt-BR | Semana começa no domingo (ou segunda, mas de forma consistente); 24h; fuso America/Sao_Paulo |
| Perícias | — | Perícia mostra o local e um link de mapa; lembrete configurável |

### Conversas / chat
| Detalhe | Referência | Critério HiAdv |
|---|---|---|
| Lista | WhatsApp: avatar, nome, prévia em 1 linha com reticências, hora à direita, badge de não lidas na cor de destaque **[P]** | Prévia com `text-overflow: ellipsis`; hora "14:32" se for hoje, "Ontem", senão "dd/mm/aa"; badge com o número |
| Bolha | WhatsApp: as minhas à direita e com cor; cauda na 1ª do grupo; hora e status dentro da bolha **[P]** | Largura máxima de ~75–80% da tela; mensagens consecutivas do mesmo autor agrupadas (espaço de 2px; entre grupos, 8px) |
| Status | WhatsApp: ✓ enviado, ✓✓ entregue, ✓✓ azul lido **[P]** | Os estados enviando/enviado/falhou são distintos; falha mostra "Toque para tentar de novo" |
| Responder | WhatsApp: deslizar a bolha para a direita **[P]** | Deslizar ≥ 64px responde com vibração; o toque longo também tem "Responder"; a citação aparece acima do campo, com X |
| Toque longo / seleção | WhatsApp: toque longo seleciona e a barra superior troca para ações (responder, favoritar, apagar, encaminhar, copiar); tocar em outras soma à seleção **[P]** | Toque longo de ~500ms entra no modo seleção; o topo mostra "{n} selecionada(s)"; Voltar sai da seleção |
| Apagar | WhatsApp: "Apagar para mim" ou "Apagar para todos" por ~2 dias; no lugar fica "Esta mensagem foi apagada" **[V]** (blog oficial e imprensa) | Diálogo com as duas opções e o prazo explicado; marcador "Mensagem apagada" em itálico |
| Editar | WhatsApp: até 15 min, com o selo "Editada" **[V]** | Se houver edição: janela definida e o selo "editada" |
| Áudio | WhatsApp: segurar o microfone grava; arrastar para a esquerda cancela; para cima, trava **[P]** | Segurar mostra o cronômetro mm:ss e "‹ Deslize para cancelar"; soltar envia; a reprodução tem a onda, a duração e a velocidade 1×/1,5×/2× |
| Anexos | WhatsApp: clipe abre a folha Documento/Câmera/Galeria **[P]** | Bottom sheet com ícones de ≥ 48px e rótulo; limite de tamanho com mensagem ("O arquivo passa de 20 MB.") |
| Rolagem | — | Abre na última mensagem; botão "↓" com contador quando há mensagens novas abaixo; separadores "Hoje"/"Ontem" |

### Grupos e comunidades
| Detalhe | Referência | Critério HiAdv |
|---|---|---|
| Estrutura | WhatsApp Comunidades: uma comunidade reúne grupos e tem um canal de avisos que só admins usam **[P]** | Os papéis admin/membro aparecem na ficha do grupo; só admin publica nos avisos |
| Menções | — | "@" abre a lista de membros; a menção ganha destaque |
| Mensagens de sistema | WhatsApp: centralizadas, em cinza ("Fulano adicionou Beltrano") **[P]** | Eventos de grupo como pílula centralizada, nunca como bolha |

### Chamada de vídeo
| Detalhe | Referência | Critério HiAdv |
|---|---|---|
| Grade | Meet: layouts Automático/Mosaico/Destaque/Barra lateral e um limite de blocos ajustável **[V]** (answer 9292748) | Com 1–2 pessoas, a outra em tela cheia e eu em miniatura; com 3 ou mais, mosaico; o falante em destaque ganha borda |
| Reduzir / PiP | Meet: "Abrir picture-in-picture" em Mais opções; janela arrastável e redimensionável, sempre por cima; dela é possível ligar/desligar câmera e microfone, levantar a mão, usar o chat, legendas e sair; "Voltar para a guia" **[V]** | Botão "Reduzir" mantém a chamada numa janela flutuante arrastável (Document PiP quando disponível) com microfone, câmera, desligar e voltar |
| Compartilhar tela | Meet: "Apresentar agora" com aviso de quem está apresentando **[P]** | Faixa "Você está apresentando" + "Parar"; no celular sem suporte a `getDisplayMedia`, o botão fica oculto ou explicado |
| Gravar | Meet: todos são avisados quando a gravação começa **[P]** | Indicador vermelho visível para todos + aviso de consentimento (LGPD) antes de gravar |
| Barra de controles | Meet: microfone, câmera, apresentar, mais e o botão vermelho de sair, centralizados **[P]** | Controles de ≥ 48px; desligar é vermelho e o último à direita; os estados mudo e câmera desligada têm ícone cortado e rótulo acessível |

### Configurações e perfil
| Detalhe | Referência | Critério HiAdv |
|---|---|---|
| Organização | Android Settings / HIG: grupos com título e itens de 1–2 linhas; switch para ligar e desligar **[P]** | Os switches aplicam na hora, sem botão "Salvar"; os campos de texto salvam ao sair ou com "Salvar" explícito, mas nunca os dois padrões misturados |
| Tema | — | Claro/Escuro/Sistema, com a escolha persistida |
| Sair | — | "Sair" pede confirmação só se houver dados não sincronizados |

### Login / onboarding
| Detalhe | Referência | Critério HiAdv |
|---|---|---|
| Campos | web.dev (formulários de login): `autocomplete="username"`/`"current-password"`, `type="email"`, botão de mostrar senha **[P]** | Atributos `autocomplete` corretos; "Mostrar senha"; colar não é bloqueado **[V Vercel]** |
| Erro | — | "E-mail ou senha incorretos." (sem revelar qual deles); erro de rede separado |
| Onboarding | M3/HIG: curto e pulável **[P]** | No máximo 3–4 telas, com "Pular"; pedir permissão (notificação, câmera) só no momento do uso |
| Instalação do PWA | web.dev/install-criteria | Manifesto com `name`, `short_name`, ícones 192/512 + maskable, `display: standalone`, `theme_color`; prompt de instalação próprio, não intrusivo |

## 3. Ferramentas (versões conferidas com `npm view` em 27/11/2026)

| Ferramenta | O que verifica | Instalação / execução | Licença | Rede |
|---|---|---|---|---|
| **@axe-core/playwright** 4.14.1 (já está no projeto) | Regras WCAG automáticas (contraste, rótulos, ARIA, nome de botão) | Em cada spec: `const r = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag22aa']).analyze(); expect(r.violations).toEqual([])`; rodar com `npm run e2e` | MPL-2.0 | Só npm |
| **@playwright/test** 1.65.1 `toHaveScreenshot` (já está; projeto em ^1.63) | Regressão visual pixel a pixel por tela/estado | `await expect(page).toHaveScreenshot('chat.png',{maxDiffPixelRatio:0.01})`; `npx playwright test --update-snapshots` gera a base; usar `projects` com o dispositivo `Pixel 7` | Apache-2.0 | Só npm (os navegadores via `npx playwright install`) |
| **eslint** 10.15.0 + **eslint-plugin-jsx-a11y** 6.10.2 + **eslint-plugin-react-hooks** 7.1.1 | Estático: `onClick` sem teclado, `img` sem alt, label ausente, `autoFocus` etc. | `npm i -D eslint eslint-plugin-jsx-a11y eslint-plugin-react-hooks typescript-eslint` e depois um `eslint.config.js` com `jsxA11y.flatConfigs.recommended`; `npx eslint src` | MIT | Só npm. Atenção: o projeto ainda não tem ESLint; o jsx-a11y 6.x pode avisar de peer com o ESLint 10 (usar `eslint@9` se houver conflito) |
| **@lhci/cli** 0.16.1 | Lighthouse: PWA/instalabilidade, performance, a11y e boas práticas, com orçamento | `npm run build && npx @lhci/cli autorun --collect.staticDistDir=./dist --assert.preset=lighthouse:recommended` (precisa do Chrome; o Playwright já baixa um, aponte `CHROME_PATH`) | Apache-2.0 | Local; o upload é opcional (`--upload.target=filesystem` dispensa servidor) |
| **cspell** 10.5.2 + **@cspell/dict-pt-br** 2.4.4 | Ortografia pt-BR nos textos do `src` (pega "excessão", "concluido") | `npm i -D cspell @cspell/dict-pt-br`; `cspell.json` com `"language":"pt-BR,en"` e `"import":["@cspell/dict-pt-br/cspell-ext.json"]`; `npx cspell "src/**/*.{ts,tsx}"` | MIT (o dicionário é GPL-3.0; é só ferramenta de dev, não vai no bundle) | Só npm |
| languagetool-cli 1.0.13 | Gramática e vírgula pt-BR | Precisa de um servidor LanguageTool. **A API pública (api.languagetool.org) foi BLOQUEADA pelo proxy deste ambiente (403)**; seria preciso rodar o LT local (Java/Docker) | MIT (cliente), LGPL (LT) | Exige rede ou Java: **não serve agora** |
| pa11y-ci 5.0.0 | a11y por URL (axe/htmlcs) | `npx pa11y-ci --sitemap …` | LGPL-3.0 | Repete o axe; dispensável |
| playwright-lighthouse 4.0.0 | Lighthouse dentro dos testes Playwright | `npm i -D playwright-lighthouse` | MIT | Alternativa ao LHCI |
| **Vercel Web Interface Guidelines** (github.com/vercel-labs/web-interface-guidelines) | Checklist de ~100 regras de interação, animação, layout, conteúdo e formulários; serve como prompt de revisão para o agente | `curl -sL https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/README.md -o docs/auditoria/web-interface-guidelines.md` e pedir ao agente que "revise src/ contra este arquivo" | Ver o repositório (a API do GitHub não deu acesso aqui; o raw está acessível) | GitHub raw OK |
| **anthropics/skills** (github.com/anthropics/skills) | Skills de agente (frontend-design, webapp-testing com Playwright) | Já disponíveis nesta sessão como `anthropic-skills:frontend-design`; também `design:accessibility-review`, `design:ux-copy` e `design:design-critique` | Ver o repositório | — |

Observações: o `vite-plugin-pwa` 2.0.0 já está instalado (gera o manifesto e o SW, e é o que o Lighthouse avalia). Não instalei nada.

## 4. Checklist milimétrico

**Toque e layout**
- [ ] Todo alvo clicável tem ≥ 44×44px (meta de 48) em viewport de 360×800.
- [ ] Há ≥ 8px entre ícones de ação vizinhos.
- [ ] Inputs com `font-size` ≥ 16px.
- [ ] O viewport não tem `maximum-scale`/`user-scalable=no`.
- [ ] `touch-action: manipulation` e `-webkit-tap-highlight-color` definidos globalmente.
- [ ] Todo botão tem `:active` visível (opacidade/overlay de ~10–12%) em ≤ 100ms.
- [ ] O padding de `env(safe-area-inset-*)` é aplicado na barra inferior e no campo do chat.
- [ ] Nenhum overflow horizontal em 320px de largura.

**Movimento**
- [ ] Feedback de estado: 100–200ms.
- [ ] Sheet ou diálogo entra em 250–350ms e sai em ≤ 250ms.
- [ ] Easing com desaceleração na entrada; nada de `linear` em UI.
- [ ] Com `prefers-reduced-motion: reduce`, as animações ficam desativadas.
- [ ] O skeleton não aparece antes de 150ms e, quando aparece, fica ≥ 300ms.

**Feedback e reversão**
- [ ] Concluir, arquivar, mover ou excluir algo reversível gera um snackbar com DESFAZER visível por ≥ 6s.
- [ ] Snackbar sem ação dura 4s, aparece acima da bottom nav, uma por vez, com `aria-live="polite"`.
- [ ] Ação irreversível abre um diálogo com título-pergunta e botão-verbo ("Excluir"), com "Cancelar" à esquerda.
- [ ] Toda mudança de fase final exige "Confirmar" (regra 5).
- [ ] Botão em carregamento mantém o rótulo, fica `disabled` e com `aria-busy="true"`.

**Texto (pt-BR)**
- [ ] Botões sem ponto final, com verbo no infinitivo ("Salvar", "Enviar", "Excluir processo").
- [ ] Estados de progresso com "…" (U+2026): "Salvando…", "Enviando…".
- [ ] Nenhum termo em inglês na interface ("Loading", "Error", "Cancel", "undefined", "null", "NaN").
- [ ] Erros dizem o que houve e o que fazer, terminam em ponto e não expõem código técnico.
- [ ] Datas dd/mm/aaaa; moeda "R$ 1.234,56"; hora num único formato (ex.: 14:30).
- [ ] Plural correto em contadores ("1 tarefa", "2 tarefas", "nenhuma tarefa").
- [ ] Ortografia: `npx cspell` sem erros nos textos de UI.
- [ ] Toda lista tem estado vazio com 1 frase + 1 ação.

**Chat**
- [ ] Bolha com largura máxima de ≤ 80%; minhas à direita; espaço de 2px entre mensagens do mesmo autor e de 8px entre grupos.
- [ ] Deslizar ≥ 64px para a direita responde; o toque longo oferece "Responder".
- [ ] Toque longo (~500ms) entra em seleção com "{n} selecionada(s)", e Voltar sai.
- [ ] Apagar oferece "para mim" e "para todos", e o item fica como "Mensagem apagada".
- [ ] Áudio: segurar grava (cronômetro mm:ss), deslizar para a esquerda cancela, soltar envia; o player tem velocidade 1×/1,5×/2×.
- [ ] Falha de envio mostra o ícone e "Toque para tentar de novo".
- [ ] Hora na lista: "14:32" para hoje, "Ontem", senão dd/mm/aa.
- [ ] Botão "↓" com contador quando há mensagens novas fora da tela.

**Kanban**
- [ ] O arrasto no toque começa após 250–500ms ou com movimento > 8px pela alça, sem travar a rolagem.
- [ ] O cartão levantado ganha sombra e scale de 1,02–1,05, com placeholder no destino.
- [ ] A coluna rola sozinha a ≤ 40px da borda.
- [ ] O cartão tem "Mover para fase…" no menu (alternativa ao gesto).

**Vídeo**
- [ ] Controles de ≥ 48px; o botão de sair é vermelho e fica por último.
- [ ] "Reduzir" mantém a chamada numa janela flutuante arrastável com microfone, câmera, sair e voltar.
- [ ] Gravação: aviso de consentimento antes e indicador vermelho visível para todos durante.
- [ ] Compartilhar tela fica oculto ou explicado quando `getDisplayMedia` não existe.

**Login e PWA**
- [ ] `autocomplete="username"` e `"current-password"`; "Mostrar senha"; colar permitido.
- [ ] Erro genérico: "E-mail ou senha incorretos."
- [ ] O manifesto tem ícones 192 e 512 + maskable, `display: standalone`, `theme_color` e `lang: "pt-BR"`.
- [ ] Lighthouse: Acessibilidade ≥ 95 e Boas práticas ≥ 95; PWA instalável.

**Acessibilidade**
- [ ] axe sem violações `wcag2a`/`wcag2aa`/`wcag22aa` em cada rota principal.
- [ ] Contraste de texto ≥ 4,5:1 e de ícones ≥ 3:1 nos dois temas.
- [ ] Todo botão só com ícone tem `aria-label` em pt-BR.
- [ ] Anel de `:focus-visible` visível em todo controle.
- [ ] Navegação feita com `<a href>`.
