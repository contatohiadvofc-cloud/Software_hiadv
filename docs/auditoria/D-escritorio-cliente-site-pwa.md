# Auditoria D: escritório, Meu Processo, site público e PWA (parcial)

Método: build próprio em /tmp/audD-dist, servidor estático com as regras do `_redirects`, Playwright/Chromium, modo demo (`?demo=1`, senha `demo`), celular 390x844 (toque) e computador 1440x900. Itens não verificados em aparelho real estão marcados. Cobertura incompleta: ver "Não coberto" no fim.

## Itens

**D-001** | Tela: Configurações (celular) | Passo: abrir /configuracoes em 390 px | Esperado: nenhuma rolagem lateral (WhatsApp, ClickUp) | Observado: scrollWidth 394 > 390; `nav.cfg-menu` termina em x=394 e as abas ("Rotina da equipe", "IA e conexões") passam de 500 px | Gravidade: Média | Arquivo: src/routes/Configuracoes.tsx (menu `cfg-menu`) e CSS correspondente | Sugestão: `overflow-x:auto; max-width:100%` no contêiner das abas e `min-width:0` no pai.

**D-002** | Tela: app no celular, barra inferior | Passo: logado como gestor, olhar a barra (Seu dia, Tarefas, Conversas, Clientes, Áreas) | Esperado: acesso claro a Financeiro, Relatórios, Configurações (aba "Mais", como ADVBOX/ClickUp) | Observado: tudo isso fica dentro da aba "Áreas do escritório", nome enganoso. Agenda, Suporte ao cliente, Recrutamento e Integrações NÃO aparecem nessa lista no celular (existem na lateral do computador) | Gravidade: Alta | Arquivo: src/shell/BottomBar.tsx, src/routes/Areas.tsx | Sugestão: renomear a aba para "Mais" e listar todos os itens da lateral.

**D-003** | Tela: cabeçalho do app no celular | Passo: abrir qualquer tela | Esperado: menu de conta (avatar, perfil, sair com confirmação) | Observado: botão "Sair" (51x36) fixo ao lado da busca, sem avatar e sem confirmação; fácil de tocar sem querer; no computador existe o avatar "AP" | Gravidade: Média | Arquivo: src/shell/AppShell.tsx, MenuConta.tsx | Sugestão: avatar com menu e confirmação.

**D-004** | Tela: Equipe (membros, papéis, convites, remover, editar) | Passo: procurar em Configurações, Central e menu | Esperado: gestor convida, edita papel e remove membro (ADVBOX, ClickUp) | Observado: não encontrei tela de gestão de membros para o gestor. Em Central só há lista de pessoas (src/routes/Central.tsx ~l.207) para o Coder; Configurações só tem "Rotina da equipe" | Gravidade: Alta (se for prometida na prospecção) | Arquivo: src/routes/Configuracoes.tsx | Sugestão: confirmar com o dono; se existir fora do demo, [não verificado]; senão, tirar a promessa do site ou construir.

**D-005** | Tela: título da aba (app) | Passo: navegar entre telas e ler `document.title` | Esperado: "Financeiro · HiAdv" etc. | Observado: `document.title` permanece "HiAdv" em todas as telas internas (o `head` das rotas em src/app.tsx não é aplicado; navegação testada por pushState, confirmar com clique real) | Gravidade: Baixa | Arquivo: src/app.tsx | Sugestão: efeito que grava o título por rota.

**D-006** | Tela: URL inexistente (ex.: /nao-existe) | Passo: abrir | Esperado: página 404 amigável com botão de volta | Observado: redireciona para /login?volta=%2Fseu-dia (ou /seu-dia) sem aviso; o servidor devolve 404 com o app dentro | Gravidade: Média | Arquivo: src/app.tsx rota `naoEncontrada` (`$`) | Sugestão: tela "Página não encontrada" com links ao site e ao app.

**D-007** | Tela: alvos de toque no celular | Passo: medir botões | Esperado: mínimo 44-48 px (Material/WhatsApp) | Observado: filtros e ações com 33-38 px de altura (Todos, Ativo, 30 dias, Casos, Editar, Descartar, Recebido, Lembrete no WhatsApp); "Voltar" 38x42; "Sair" 51x36; links da tabela de conteúdo do Manual com 22 px; checkboxes de Suporte 20x20; link "Parcela 1/3 · ..." do Financeiro 17 px de altura; mês anterior/próximo 30x36 | Gravidade: Média | Arquivo: src/design/components.css, Financeiro.tsx, Suporte.tsx, Manual.tsx | Sugestão: `min-height:44px` e área de toque ampliada.

**D-008** | Tela: Aderir, formulário | Passo: preencher nome, e-mail inválido ("x@y"), enviar | Esperado: erro junto do campo, foco nele e rolagem até ele | Observado: mensagem única ("E-mail inválido.") no fim do formulário, campo sem destaque, sem foco automático; WhatsApp sem máscara; erros aparecem um por vez | Gravidade: Média | Arquivo: src/routes/Aderir.tsx (`pedir`, `.ad-erro`) | Sugestão: `aria-invalid`, mensagem por campo, `focus()` no primeiro inválido.

**D-009** | Tela: site, aviso de cookies (celular) | Passo: primeira visita | Esperado: faixa compacta, sem tapar o conteúdo | Observado: cartão de ~280 px de altura, 6 linhas de texto estreitas, cobre a imagem do hero e fica ao lado do botão do WhatsApp | Gravidade: Baixa | Arquivo: src/site/montar.ts l.196-206, site.css l.409 | Sugestão: largura total, 2 linhas.

**D-010** | Tela: site, botão flutuante do WhatsApp (celular) | Passo: rolar até o rodapé e até os planos | Esperado: não cobrir texto | Observado: cobre "Privacidade e cookies · Termos de uso" no rodapé e trechos dos planos | Gravidade: Baixa | Arquivo: src/site/site.css | Sugestão: `padding-bottom` no rodapé ou esconder o botão perto do fim.

**D-011** | Tela: site, hero no computador | Passo: abrir / em 1440 | Esperado: mockup dentro da largura | Observado: `.sv-janela` termina em x=1673 (cortada à direita; cartão "Próximos 7 dias" cortado); atrás do celular aparecem trechos soltos de texto ("al", "em breve") | Gravidade: Baixa | Arquivo: src/site/site.css (hero) | Sugestão: recortar com `overflow:hidden` consciente ou reduzir.

**D-012** | Tela: site, hero (celular) | Passo: olhar o cabeçalho | Observado: logo, "Experimentar", "Entrar" e "Aderir" espremidos em 390 px, sem menu para Áreas/Telas/Planos/Dúvidas | Gravidade: Baixa | Arquivo: src/site/site.css, index.html | Sugestão: menu recolhido.

**D-013** | Tela: site, texto do teste/planos | Passo: rolar até abaixo dos planos | Observado: parágrafo único de ~15 linhas no celular (teste, migração, implantação, indicação) | Gravidade: Baixa | Sugestão: quebrar em 3 blocos curtos.

**D-014** | Tela: site, "Experimente antes de decidir" | Observado: vazio de ~100 px entre o seletor de paradas e "Planos" no celular e de ~120 px no computador; seletor de paradas sai pela direita sem indicação (rolagem horizontal) | Gravidade: Baixa | Arquivo: src/site/site.css.

**D-015** | Tela: site, console | Passo: abrir / | Observado: aviso "preload da fonte source-serif-4-latin-600 não usada em poucos segundos" em todas as páginas | Gravidade: Baixa | Arquivo: vite.config.ts (`primeiraPintura`, preload da fonte) | Sugestão: remover o preload se a fonte não aparece na primeira tela da página.

**D-016** | Tela: site, imagem sem origem | Passo: `img` com `naturalWidth==0` | Observado: um `<img>` com src vazio/não carregado (lista `broken: [""]`) em / nos dois tamanhos | Gravidade: Baixa | Arquivo: index.html / src/site/montar.ts | Sugestão: localizar o img sem src (provavelmente do visualizador de imagens) e remover até abrir.

**D-017** | Tela: app, lateral do computador | Observado: grupo "Sara — em breve" contém Publicações, Financeiro, Relatórios, Suporte, Recrutamento e Central, itens que não são da Sara e que funcionam | Gravidade: Baixa (confunde na prospecção) | Arquivo: src/shell/Sidebar.tsx | Sugestão: renomear o grupo ("Escritório") e deixar "Sara" só para ela.

**D-018** | Tela: Meu Processo | Observado (demo, 390 px): sem estouro lateral, sem alvos pequenos, estado sem link mostra texto simples "Para entrar, abra o link pessoal..." sem logo nem botão de WhatsApp do escritório | Gravidade: Baixa | Arquivo: src/mp/main.tsx `semLink` | Sugestão: dar identidade e um contato. Login/primeiro acesso, mensagens enviadas e estados sem dados NÃO exercitados.

**D-019** | Tela: PWA | Verificado: manifestos (`/manifest.webmanifest`, `/mp.webmanifest`) válidos, ícones 192/512/maskable respondem 200, `sw.js` 200, `robots.txt` e `sitemap.xml` 200. Observado: `start_url` do app é `/app.html?origem=app` mas `id` é `/seu-dia`; manifest do Meu Processo tem `scope:"/mp"` e rotas em /mp/... ok; sem `screenshots` nem `shortcuts` (Play Store/Chrome mostram instalação rica só com `screenshots`) | Gravidade: Baixa | Arquivo: vite.config.ts | Sugestão: adicionar `screenshots` (wide e narrow). Instalação real, standalone, atualização do service worker e offline: [não verificado em aparelho real].

**D-020** | Tela: desempenho | Observado: bundles de maior tamanho: apiSupabase 264 kB, dist (chunk) 214 kB, docxtemplater 188 kB, app.css 138 kB (embutido no HTML), Conversas 90 kB; 133 entradas e ~2,7 MB no precache do service worker | Gravidade: Baixa | Sugestão: não pré-cachear docxtemplater/imagens do site no SW. LCP/TBT não medidos.

## Verificado e sem problema
- Site: links internos e âncoras todos respondem 200; sem rolagem lateral em / (390 e 1440); landmarks header/nav/main/footer; imagens com alt; planos Júnior, Pleno, Sênior e Master "Em breve" corretos; rodapé com WhatsApp 8h-18h todos os dias e suporte técnico seg-sex 13h-18h.
- Aderir: questionário, recomendação, escolha de plano, validação do nome e do e-mail funcionam; sem erro de console. Envio real não testado.
- Telas Central, Manuais, Integrações, Financeiro, Relatórios, Manual, Suporte, Adesões, Recrutamento e Indique (celular): sem estouro lateral, sem controle sem nome, sem campo sem rótulo, sem erro de console.

## Não coberto (tempo)
Capturas do computador das telas do app e leitura visual de cada uma (Central, Financeiro, Relatórios, Integrações/IA, Suporte, Manual); /experimentar (prévia de 20 min); galeria com toque/deslize e vídeo do hero; foco por teclado e contraste medido; LCP/TBT; offline; fluxo de login do Meu Processo com dados reais; páginas SEO e /termos.

Contagem: Alta 2, Média 5, Baixa 13, Bloqueante 0.
