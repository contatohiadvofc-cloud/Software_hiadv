# HiAdv 2 · Progresso

Autoria: Deividy e Felipe Lanhi. Documento de projeto: `docs/2026-11-20-hiadv-v2-design.md`. Plano da Fase 0: `docs/2026-11-20-hiadv2-fase0.md`.

## Fase 0 (20/11/2026, noite)

- [x] Task 1 · Base: Vite + React + TypeScript (strict), validação de ambiente (recusa chave secreta), workflow do GitHub Pages, CNAME `hiadv.com.br`.
- [x] Task 2 · Design system (direção A · Registro, escolhida por mim na ausência dos gestores; trocar = editar `src/design/tokens.css`), componentes e catálogo em `/catalogo` (temas claro e escuro, sem violação séria de acessibilidade).
- [x] Task 3 · Login por e-mail e senha, sessão, sessão expirada volta ao login e retorna à tela.
- [~] Task 4 · Áreas por escritório: SQL pronto (`lanhi-sistema/supabase/hiadv2-areas-por-escritorio.sql`). **Aplicação pendente**: o Supabase pediu confirmação e não havia ninguém para responder. Até lá o app mostra "Seu escritório ainda não tem áreas ativas…".
- [x] Task 5 · Casca: barra lateral só com as áreas do escritório, troca de escritório (papel Code), barra inferior e tela de Áreas no celular.
- [x] Task 6 · Busca global (Ctrl+K e "/"), mínimo de 2 letras, 250 ms, setas e Enter.
- [x] Task 7 · Seu dia: atrasados, hoje, próximos 7 dias e sem data, no fuso de Brasília; erro com "Tentar de novo".
- [x] Task 8 · PWA (manifesto, ícones novos, service worker sem guardar dados do escritório). **Publicação pendente**: falta acesso ao repositório `contatohiadvofc-cloud/Software_hiadv`.
- [x] Modo demonstração (`?demo`, senha `demo`) e prévia publicada como artifact com dados fictícios.

Testes: 12 de lógica (Vitest) e 25 de tela no computador e no celular (Playwright), todos passando.

## Fase 1 (começo, 20/11/2026)

- [x] Quadro de casos por área com as etapas do banco (`fluxo_status` + `casos_quadro`): arrastar e soltar no computador, "Mover para…" em todo cartão (teclado e celular), etapas de encerramento escondidas por padrão, alerta de caso parado há 15 dias ou mais, checklist no cartão, visão em lista.
- [x] Mudança de etapa pelo `caso_status` (fica no histórico do caso); etapa de encerramento pede confirmação e, quando a etapa exige, motivo obrigatório; se o servidor recusar, o cartão volta e o motivo aparece.
- [x] Ficha do caso (painel lateral): campos próprios da área editáveis, checklist e histórico. Campos trabalhistas aplicados no teste e no oficial (21/11).
- [x] Campos marcados "no cartão" aparecem no quadro (lidos de casos.campos à parte).
- [x] Visual: toques de verde-escuro; quadro no celular com abas de etapa (uma por vez).
- [x] Tarefas: minhas / equipe / por pessoa, nova tarefa, concluir com desfazer (tarefa_criar, tarefa_atualizar).
- [x] Clientes: lista com filtro e página do cliente (casos, processos, tarefas); busca abre o cliente.
- [x] Agenda: perícias e audiências dos próximos 30 dias por dia, com filtro.
- [x] Agenda em calendário (18/12): Mês (grade com os compromissos no computador e pontos no celular, o dia tocado mostra a lista), Semana (7 colunas no computador, um dia embaixo do outro no celular) e Lista. Prazos fatais das tarefas abertas entram com o filtro "Prazos"; o mês mostra também os últimos 45 dias, com o que foi realizado apagado.
- [x] Perícia médica com peritos (19/12, publicado): Agenda > Peritos (cadastro com CRM/UF, RQE, especialidades e onde atua; painel por perito e por vara com taxa de laudos favoráveis, dias até o laudo, qualidade e impugnações acolhidas). Na janela da perícia: perito, vara, Justiça e CIDs da inicial; aviso quando a especialidade não bate com o capítulo do CID e tarefa "Avaliar impugnação da nomeação"; preparo (quesitos, assistente técnico, documentos do cliente) com tarefas; avaliação do laudo (entrega, conclusão, cinco perguntas) e tarefa de manifestação; laudos do mesmo perito como prova emprestada. Prazos em dias úteis pelo servidor (15, editáveis). No administrativo (INSS) não aparecem nomeação nem prazos do CPC. SQL `docs/sql/hiadv86-pericia-peritos.sql`, testado em Postgres local (`bash scripts/testar-sql.sh hiadv86`); AGUARDA o teste no Supabase. Sem ele, a janela da perícia fica como antes e Peritos avisa que falta ligar. Automações: quesitos e assistente marcam sozinhos quando a tarefa da perícia é concluída; exames, laudos, receitas e CAT marcam quando há arquivo do tipo na aba Documentos do caso (caso_anexos do hiadv53, só depois do PR 13); "Ler o laudo com IA" (PDF ou texto, função ia formato "laudo", resposta validada por esquema) só preenche a avaliação para o advogado conferir e salvar. Publicar a função ia junto.
- [x] Monitor GERID como complemento pago (19/12, rascunho): o Leitor/Painel do INSS vale desde o Júnior, com cota de protocolos ativos por plano (Júnior 15, Pleno 50, Sênior 150, teste 60) e faixas extras (+100 R$ 29,90, +300 R$ 59,90, +1.000 R$ 119,90). Barra de uso no Painel do INSS, troca de faixa em Seu HiAdv > Plano e pagamentos (gera a cobrança) e ajuste na Central. Ao encher, protocolos novos seguem 30 dias; depois esperam a troca de faixa, e os já acompanhados nunca param. SQL `docs/sql/hiadv88-monitor-gerid.sql` (testado em Postgres local com `bash scripts/testar-sql.sh hiadv88`; AGUARDA teste no lanhi-teste). Extensão 1.1.0 avisa quando um protocolo novo fica de fora.
- [x] Lixeira e auditoria (18/12, publicado): Configurações > Lixeira e auditoria. Lixeira com clientes, casos e tarefas excluídos nos últimos 90 dias, quem excluiu, quanto falta e Restaurar (a equipe vê só o que excluiu; o gestor, tudo). Depois de 90 dias o item continua guardado e só o fundador vê e restaura (decisão do Felipe). Auditoria só do gestor, só leitura, com filtros por pessoa, tipo e período e "Ver mais antigos". SQL `docs/sql/hiadv64-lixeira-auditoria.sql` (AGUARDA teste); sem ele as telas avisam que falta ligar no servidor.
- [x] Indicadores do funil (18/12, publicado): em Atendimentos, "Como o funil está indo" com % que seguiu adiante e tempo típico (mediana) em cada etapa, quem está parado nela e quantos viraram clientes, em 30/90 dias ou 12 meses. SQL `docs/sql/hiadv67-funil-indicadores.sql` (histórico lead_etapas por gatilho + hiadv_funil_indicadores), a aplicar no teste. Atendimentos de antes do script entram com data aproximada.
- [ ] Prazo interno ao lado do fatal (18/12, PR aberto): cartões, lista, calendário de Tarefas, Agenda, tarefa, processo e Seu dia mostram "Interno dd/mm · Fatal dd/mm". A calculadora (publicações) sugere o interno N dias úteis antes do fatal, pulando os feriados da contagem (N nas Regras de atenção, padrão 2) e deixa mudar; na tarefa, o campo de data do prazo fatal passa a ser o do interno. N fica em `docs/sql/hiadv60-prazo-interno.sql` (AGUARDA teste); sem ele vale 2.
- [ ] Novo no dia (18/12, PR aberto): na Agenda, "+ Novo em dd/mm" (mês) e "+" em cada dia (semana) abrem tarefa/diligência, prazo fatal, perícia, audiência ou honorário com a data do dia e a busca do caso (cliente e depois o caso; um caso só já vem escolhido). Perícia e audiência usam `docs/sql/hiadv56-agenda-criar-compromisso.sql` (AGUARDA teste); tarefa e prazo dependem do hiadv51 (#7) para o vínculo com o caso.
- [ ] Workflows de tarefas (18/12, PR aberto; o Felipe pediu o nome "workflow" para as sequências): modelos com várias tarefas (tipo, título, responsável, prioridade e prazo relativo em dias antes/depois de uma data de referência), em Configurações › Rotina da equipe. Na ficha do caso, "Aplicar workflow" mostra a prévia (desmarcar, trocar data e responsável) e só cria ao confirmar; as tarefas nascem ligadas ao caso. Modelos padrão: Perícia, Exigência do INSS e Petição inicial. Prioridade alta aparece na lista de Tarefas. SQL `docs/sql/hiadv62-sequencias-tarefas.sql` (APLICADO no teste em 18/12; produção pendente).
- [ ] Horário de acesso da equipe (18/12, PR aberto): em Configurações › Equipe e acessos o ADM liga o horário, marca os dias e as horas (hora de Brasília; fim antes do início = turno da noite) e libera pessoas com "Pode entrar fora do horário". ADM e fundadores ficam livres. Fora do horário, `meu_escritorio()` e `is_equipe()` não reconhecem a pessoa (nada sai do servidor), o login mostra quando o acesso volta e quem está dentro recebe aviso 10 min antes e é desconectado. Regra em `src/data/horario.ts`, SQL `docs/sql/hiadv65-horario-acesso.sql` (AGUARDA teste; começa desligado). A distribuição de conversas (hiadv68) usa a mesma tabela `escritorio_expediente`.
- [x] Ficha: dados do benefício nas áreas previdenciárias (caso_beneficio_salvar) e checklist marcável com data (caso_gate).
- [x] caso_beneficio_salvar aplicado no oficial (OK do Felipe em 21/11).
- [x] Relato do cliente na ficha; Biblioteca (modelos, jurisprudência, referências, teses, com arquivo); Configurações do escritório (Integrações Claude/ZapSign/Drive com chave no cofre; Agentes com etapas e modelo).
- [x] hiadv2-biblioteca-integracoes-agentes.sql e hiadv2-agentes-internos.sql aplicados no OFICIAL (OK do Felipe em 21/11).
- [x] Núcleo · Andamento na ficha: registrar protocolo (número e data; no judicial, CNJ que liga o processo), registrar exigência (tarefa com prazo interno e fatal, folga em dias úteis descontando feriados) e mudar de via (caso novo ligado ao de origem, com dados e relato). SQL `hiadv2-nucleo-marcos-exigencia-via.sql` aplicado no TESTE e no OFICIAL (OK do Felipe em 21/11).
- [x] Desempenho (PageSpeed, celular): Preact no lugar do React no navegador, páginas carregadas sob demanda, login já pintado no HTML, CSS embutido, só a fonte latina, Supabase baixado só quando a pessoa interage ou já tem sessão, modo offline registrado depois da abertura. Lighthouse local (celular, simulado): 99 desempenho, 100 acessibilidade, 100 boas práticas, 100 SEO.
- [x] Núcleo · "Precisa de atenção" no Seu dia (sem custo, calculado na hora): prazo fatal chegando ou interno vencido (A14), escalonamento ao gestor, que vê os da equipe (A15), caso parado na mesma etapa (A17) e perícia ou audiência chegando sem preparação, com tarefa de roteiro em um clique (A19–A22). Regras por escritório em Configurações. SQL `hiadv2-nucleo-atencao.sql` aplicado no TESTE e no OFICIAL (OK do Felipe em 21/11).
- [x] Núcleo · possíveis duplicados em Clientes, só para o gestor (mesmo CPF, telefone ou nome; nada é juntado sozinho) (A04); distribuição por carga em Configurações, com rodízio por área para casos novos sem responsável (A29); fila de falhas das automações com "Resolvida" (A30). SQL `hiadv2-nucleo-duplicidade-rodizio-falhas.sql` aplicado no TESTE e no OFICIAL (OK do Felipe em 21/11).
- [x] Login da equipe igual ao app antigo: confere a senha pessoal no servidor da equipe (função Consutar_processos), cria a conta de acesso quando falta, e oferece "Primeiro acesso ou esqueci a senha" (e-mail + senha mestra + senha pessoal, com regras). Sem isso, quem nunca entrou no app antigo não conseguia entrar.
- [x] Identidade vinho (escolha do Felipe em 21/11): claro = Vinho #7a1f33, Papel #f8f5f2, Grafite #221b1e; escuro = Noite #170b10, Vinho claro #d4677b, Linho #f2e8e5. Vinho só para marca, botões e item escolhido; alertas em vermelho-alaranjado (#b43a0a / #ff8a50) e avisos em âmbar, para não confundir. Ícone "Hi" (perna direita do H vira um i com ponto rosé). Fontes: Inter Tight no texto e Source Serif 4 só no nome HiAdv e nos títulos de página. Frase: "Seus processos, prazos e peças sob controle." Ícones e prévia do link gerados por `node scripts/marca.mjs`.
- [x] Biblioteca: "Roteiros prontos do HiAdv" (pacote Previdenciário com 14 roteiros e Trabalhista com 8), só para o gestor; adicionar copia para o escritório, sem repetir. Texto próprio e genérico, gerado por `supabase/pacotes/roteiros.py`. Aplicado no TESTE e no OFICIAL (OK do Felipe em 21/11).
- [x] Limpeza dos apps antigos no site da Lanhi (21/11): /equipe/, colaborador.html e /hiadv/ antigo levam para hiadv.com.br; os service workers antigos limpam o aparelho e se desligam; botões do site e de app.html apontam para o HiAdv. Pastas js/css antigas mantidas por enquanto (sem links), por decisão do Felipe.
- [x] Cadastro (21/11): novo cliente (CPF conferido; CPF já cadastrado abre o existente), novo caso pelo cliente ou pelo quadro (cliente novo na hora, benefício nas áreas previdenciárias, responsável, relato) e importação de clientes por planilha colada ou CSV, sempre conferida antes de gravar (só gestor). SQL `hiadv2-cadastro.sql` aplicado no TESTE e no OFICIAL (OK do Felipe em 21/11).
- [x] Login no oficial (21/11): a senha era aceita, mas o banco recusava a leitura do papel e do escritório (e do telefone dos clientes), e o app voltava à entrada. Liberada só a leitura dessas colunas (`hiadv2-colunas-leitura.sql`, TESTE e OFICIAL com OK do Felipe).
- [x] Senha visível enquanto digita ("Mostrar"/"Ocultar") em todos os campos de senha.
- [x] Desbloqueio pelo celular (21/11): depois do primeiro login no celular, o HiAdv oferece abrir das próximas vezes com a digital, o rosto ou a senha de tela do aparelho (trava local por WebAuthn; nada de biometria sai do aparelho). Liga e desliga em Configurações › Este aparelho, que agora aparece para todos.
- [x] Áreas de atuação (21/11): o Gestor Master liga e desliga áreas do catálogo (previdenciário administrativo e judicial, trabalhista, cível, bancário, penal, extrajudicial) em Configurações › Áreas de atuação, ou direto no "Novo caso" ("Ligar outra área"), que liga a área e abre o caso de uma vez. Desligar pede confirmação e não apaga nada. No celular, a página Áreas tem "Novo caso" e o atalho para ligar outra área. Usa a função `area_ativar` que já existia no servidor.
- [x] Publicações e intimações (21/11): tela Publicações (DJEN e andamentos do DataJud dos processos do escritório, por dia, com a tarefa que cada uma gerou e "Calcular prazo e criar tarefa"); OABs acompanhadas em Configurações (até 10, normalizadas). A captura diária já rodava no servidor (Consutar_processos). SQL `hiadv2-publicacoes.sql` no TESTE.
- [x] Calculadora de prazos (CPC 219/220/224): dias úteis ou corridos, Justiça Federal/Estadual/do Trabalho, disponibilização no DJEN, feriados nacionais/federais e recesso; avisa que feriados estaduais e municipais não entram. Em Publicações e em Tarefas; vira tarefa ligada ao processo.
- [x] Financeiro de honorários (21/11, só Gestor Master): contrato por cliente (fixo parcelado, só êxito ou fixo + êxito) com prévia das parcelas; êxito calculado sobre o valor que o cliente recebeu; entradas e saídas avulsas; baixa com desfazer; resumo do mês (recebido, a receber, em atraso, despesas, resultado); atrasados com lembrete cordial pronto no WhatsApp (o advogado revisa e envia). Honorários também na página do cliente. SQL `hiadv2-financeiro.sql` no TESTE.
- [x] Modelos preenchidos (21/11): variáveis {{cliente.nome}}, {{cliente.qualificacao}}, {{caso.nb}}, {{data.local_e_data}} etc. (lista no cadastro do modelo); "Usar" na Biblioteca e "Gerar documento" no cliente; prévia com o que falta marcado [PREENCHER]; baixa .docx (modelo em texto vira Word em Cambria 12/1,15; modelo em Word é preenchido mantendo a formatação, tudo no aparelho). "Dados para documentos" no cliente (nacionalidade, estado civil, profissão, RG, nascimento, endereço). SQL `hiadv2-documentos.sql` no TESTE.
- [x] Relatórios (21/11, só Gestor Master, sem custo): casos abertos/novos/encerrados, onde os casos param (média e o mais parado por etapa, gargalos a partir de 7 dias), tempo até encerrar por área, equipe (tarefas abertas, atrasadas, feitas, casos), dinheiro dos últimos 6 meses, a receber e em atraso, origem dos clientes novos, publicações e prazos. Períodos 30/90 dias e 12 meses. SQL `hiadv2-relatorios.sql` no TESTE.
- [ ] Vitrine em hiadv.com.br (decisão do Felipe em 21/11): quem não está logado vê a apresentação; quem está logado vai direto ao sistema; botões "Quero o HiAdv para o meu escritório" e "Quero o HiAdv como advogado autônomo" abrem o WhatsApp comercial 49 99973-0572 com mensagem pronta; e-mail hiadvofc@gmail.com; sem preços por enquanto; vídeos curtos de demonstração com dados fictícios (um por área) na vitrine e numa área "Aprenda a usar" no sistema. Fazer depois de terminar o sistema e limpar os restos dos apps antigos.
- [ ] Próximos: agentes com IA (chave do escritório); ZapSign em um clique; Drive.
- [ ] Execução dos agentes (função no servidor chamando a Claude com a chave do escritório) — depende de chave cadastrada.
- [ ] ZapSign: envio do kit com um clique (função no servidor + webhook de assinatura).
- [ ] Google Drive: pasta compartilhada, mapa de nomes, relacionar pasta ao cliente com aprovação, importar só ativos com aprovação.
- [ ] Documentos, publicações virando tarefa, novo cliente/novo caso.

- [x] Atendimentos (21/11, sem custo): quadro Novo contato → Em conversa → Proposta enviada, com próximo contato (avisa quando atrasa), WhatsApp pronto, "Não fechou" com motivo e "Virou cliente" (cadastra o cliente, abre o caso na área e leva para a página dele). Celular: abas por etapa.
- [x] Acompanhamento pelo cliente (21/11, sem custo): link pessoal de 90 dias, sem senha, gerado na página do cliente; mostra só a fase em linguagem simples e os próximos compromissos, com botão para o WhatsApp do escritório. O envio é sempre pelo advogado (WhatsApp pronto). Gerar outro ou "Desativar link" invalida o anterior. O servidor guarda só o resumo (hash) do link.
- [x] Horas trabalhadas (21/11): cronômetro (continua mesmo se fechar a tela) ou lançamento manual ("1h30", "45", "1:15"); o colaborador vê as dele, o Gestor Master vê todas.
- [x] Agenda no Google (21/11, sem custo): cada pessoa gera um link pessoal (Configurações) e o Google Agenda assina; prazos, perícias e audiências com lembrete. Função `agenda` (servidor) sem login, só com o token.
- [x] Produtividade nos Relatórios: % de tarefas feitas no prazo, horas por pessoa e funil dos atendimentos (taxa de conversão e motivos de não fechar).
- [x] Contato do escritório (Gestor Master): WhatsApp e cidade, usados na página do cliente.
- Correção: o aviso "sem sessão" do início não apaga mais consultas públicas em andamento (só limpa a memória de quem esteve logado).
- SQL `hiadv2-leva2.sql` + `hiadv2-relatorios.sql` (nova versão) e função `funcao-agenda.ts` no TESTE, conferidos por papel (gestor/colaborador/visitante sem login).

- [x] Recursos do HiAdv (21/11): painel no topo de Configurações com o que está ligado (12 recursos, recolhido), o que falta configurar (ex.: OAB, WhatsApp do escritório), e o que está em preparação, com passo a passo e custo: IA com a chave do escritório e ZapSign (a chave já pode ser guardada no cofre; o uso ainda não está ligado, nenhuma função lê essas chaves), WhatsApp oficial com robô, pastas do Google Drive e API. O colaborador vê só o que usa. Mesmo conteúdo em `docs/RECURSOS.md`, gerado por `npm run recursos` (teste confere que está em dia).

- [x] Adesão pública (21/11): /aderir, questionário de 5 perguntas, plano recomendado com motivo (Júnior, Pleno, Sênior), preço de fundador enquanto houver vaga (20), pedido com consentimento. Sênior só entra como lista de interesse até a IA e o Drive ficarem prontos. Nada é liberado automaticamente.
- [x] Indique o HiAdv (21/11): link pessoal (código de 7 letras), envio pelo WhatsApp, lista de indicados (só o primeiro nome) e cortesia de 1 mês grátis por escritório ativado, até 12 por ano.
- [x] Adesões (papel code): pedidos para tratar, lista do Sênior, situação, plano, fundador, cortesia de quem indicou e anotação interna. SQL `hiadv2-adesao.sql` no TESTE e no OFICIAL.
- [x] Site de apresentação (21/11): hiadv.com.br abre o site (index.html, estático, indexável); o sistema foi para app.html (noindex, servido em todas as outras rotas e no 404.html). Herói com o produto real, tour pelas telas, planos Júnior/Pleno/Sênior (nomes novos; ids internos pro/premium/supremo mantidos), como aderir, instalar (Android, iPhone, computador), sigilo, dúvidas, WhatsApp (49) 99973-0572 e hiadvofc@gmail.com. Vídeo de apresentação (48 s, horizontal e vertical, legendas .vtt) num diálogo. Nova imagem de compartilhamento (og-hiadv.png) com as telas do sistema.
- [x] Central HiAdv (21/11, papel code): plano, situação (teste, ativo, atraso, suspenso), fundador, datas, limites, recursos liberados ou bloqueados por escritório (com validade) e fechados por pessoa, novo escritório com o primeiro Gestor Master, histórico. Trava no servidor: `hiadv_pode`/`hiadv_exigir` em financeiro, horas e relatórios (política restritiva + mensagem clara) e na IA. O menu e as telas escondem o que não está no plano. Escritórios antigos ficaram no Sênior ativo. SQL `hiadv2-central.sql`.
- [x] Assistente de IA do Sênior (21/11): quesitos, minuta, resumo de documento e de intimação, com a chave da Claude do escritório (função `ia`, que confere plano, chave e limite mensal e registra o uso). Só rascunho para revisão; sem código. Na página do cliente e em Publicações. SQL `hiadv2-ia.sql`.
- [x] Google Drive (21/11): seletor do Google (drive.file) no Assistente de IA para ler arquivos e salvar o rascunho na pasta do cliente. Falta o projeto no Google Cloud: passo a passo em docs/GOOGLE-DRIVE.md; os identificadores públicos são colados na Central. SQL `hiadv2-google.sql`.

Testes: 118 de lógica e 200 de tela, todos passando.

Pendente (próxima atualização): envio do kit pela ZapSign (com prévia e confirmação) e agentes de IA lendo a chave do escritório do cofre, com limite mensal.

## Para os gestores aprovarem / fazerem

1. Aceitar o convite do repositório com a conta do GitHub ligada ao Claude (comerciallanhiadv-ship-it), ou instalar o app do Claude no GitHub da conta contatohiadvofc-cloud.
2. Aprovar a migração de áreas por escritório (teste e depois oficial).
3. Depois do primeiro push: em Settings › Pages, origem "GitHub Actions" (faço por aqui se a permissão permitir).
4. No Registro.br, para hiadv.com.br: registros A 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153 e CNAME `www` → `contatohiadvofc-cloud.github.io`.
5. Confirmar ou trocar a direção visual (A, B ou C).

## Próximo: Fase 1

Quadro, lista e ficha do caso por área; área trabalhista completa; clientes; tarefas, prazos e agenda; documentos e checklist; publicações virando tarefa.

## 22/11/2026 — Site: "Por dentro do HiAdv"
- [x] Nova seção com 17 telas reais do sistema (dados de demonstração) em 5 grupos, cada uma com título e subtítulo; clique abre a tela grande (dialog acessível, foco volta ao botão).
- [x] Link "Telas" no menu do site. Imagens em public/site/tela-*.webp (miniatura 640x400 e grande 1280x800).
- [x] Teste e2e em tests/e2e/site.spec.ts (computador e celular) + axe sem violações.

## 24/11/2026 — Integrações (catálogo de conectores)
- [x] Tela própria `/integracoes` no menu (todos veem; só gestores conectam): grade de cartões por categoria, busca, painel com "o que passa a funcionar", "como conectar" e "quem responde pelo dado". Aviso fixo: intimações e andamentos vêm da ferramenta conectada, que responde pela captura; o controle oficial é o painel do tribunal.
- [x] Disponíveis: Claude, ZapSign, Google Drive, Google Agenda; incluso: DJEN/DataJud. Em breve: Advise, AASP Intimações, intimações do eproc/PJe por parceira, WhatsApp oficial, Gmail, Asaas, Meta Ads. Catálogo em `src/data/conectores.ts`.
- [x] Configurações aponta para a nova tela (chaves seguem no mesmo cofre e RPCs).
- [ ] Ligar cada "Em breve" quando houver contrato/API: Advise e AASP primeiro.
- [ ] Bug conhecido: DataJud "fora do ar" em 229/229 processos (24/11) — investigar.
- [x] 24/11: conectores com cadastro próprio (sem burocracia) prontos para chave: Escavador, JUDIT, Clicksign, D4Sign, Asaas (SQL `docs/sql/hiadv2-conectores.sql`, aplicado só no TESTE). Advise, AASP e eproc/PJe ficam "Sob contrato". Catálogo sem DataJud.
- [ ] Ler e agir por cada ferramenta (um conector por vez, com a documentação oficial da API e conta de teste): 1º Escavador, 2º JUDIT, 3º Asaas, 4º Clicksign/D4Sign.
- [ ] Desligar o DataJud na função Consutar_processos (produção) — aguarda OK do Felipe.

## 24/11/2026 (noite) — publicado
- [x] App instalado abre no sistema (start_url /app.html, id /seu-dia, 404.html gerado na publicação).
- [x] Planos: Júnior 119,90 · Pleno 197,90 · Sênior 397,50 (src/data/planos.ts = docs/sql/hiadv3-planos.sql, aplicado em TESTE e produção).
- [x] Prévia "Experimentar": 20 min, 1 por dia por aparelho, roteiro de 6 paradas, nada salvo, fim leva ao teste de 14 dias.
- [x] Conectores (hiadv2-conectores.sql) aplicados em produção.
- [ ] Consutar_processos v13 (DataJud desligado) ainda não publicada.
- [ ] Motor de tipos de caso + correções da auditoria (começar pelo Bancário).
- [ ] Revisão da Central (papel code) para ~100 escritórios.

## 27/11/2026 — Reposicionamento (lote 2)

- [x] Recursos congelados em `src/lib/recursos.ts`: `RECURSO_RECRUTAMENTO=false` (menu, rotas /recrutamento, /vagas, /resposta caem na 404; manuais do Coder sem recrutamento) e `RECURSO_CHAMADAS=false` (sem botões de voz/vídeo, sem histórico de chamadas, sem toque nem aviso de chamada, sem ChamadaGlobal; linha "Chamadas" some de Equipe e acessos). Chat de texto, áudio, grupos e horas seguem. Reativar: chave em `true` e tirar os `test.skip` "congelado".
- [x] Sem promessas futuras: /aderir só mostra planos lançados (Master fica nos dados com `emBreve`), destaques sem recrutamento/chamadas/"quando forem lançados"; "Sara em breve" saiu do menu; páginas de busca, termos e privacidade regeradas (versão 27/11/2026).
- [x] Limpeza visual: sombra única leve (`--shadow-pop`), sem gradientes no app, números tabulares (`.num` e seletores de datas/prazos/valores), mais respiro em painéis, listas e barras, duplicados sem cartão dentro de cartão, estados vazios curtos.
- [x] `CLAUDE.md` na raiz com posicionamento, papéis, regras de engenharia e design.
- [ ] Lint: 53 erros antigos de acessibilidade (jsx-a11y) continuam; nenhum novo.

## Núcleo · hiadv30 (30/11/2026)

- [x] Lint zerado (53 erros → 0, 14 avisos → 0): foco inicial por `focarAoMontar` (src/lib/foco.ts) em vez de `autoFocus`; regiões roláveis com `role="region"`; `role="list"` redundante removido; menu da conversa fecha por clique fora no documento; desativações pontuais só com justificativa (áudio/vídeo do chat sem legenda possível, gesto de toque com equivalente por botões, Esc no formulário).
- [~] `docs/sql/hiadv30-escopo-permissoes.sql` (**aplicação pendente**, primeiro no TESTE): escopo "só os meus" no servidor, Financeiro/Relatórios/Horas/Exportar por `hiadv_pode(modulo, acao)`, desativado bloqueado em toda requisição (pgrst.db_pre_request), prazo fatal e conferência do prazo. Conferir com `select * from hiadv30_conferir();`.
- [x] Prazo: tarefa criada da intimação nasce como prazo fatal (opção marcada), conferência "quem conferiu e quando" com desfazer, concluir com desfazer também no Seu dia; no demo o Seu dia reflete as tarefas na hora.
- [x] Financeiro: total por cliente (tela Financeiro e página do cliente), teto de valor, botões conforme permissão, carregando/erro nos honorários.
- [x] Meu Processo: resposta do servidor filtrada campo a campo (nada interno passa), mensagem interna nunca aparece, conversa com "Tentar novamente".
- [x] Horas do cliente e publicações do processo com carregando/erro/"Tentar novamente".
- Testes: tests/unit/nucleo-hiadv30.test.ts e tests/e2e/nucleo-prazo.spec.ts. Corrigido e2e de financeiro que dependia do dia do mês.

## Conectores · hiadv31 (30/11/2026)

- [x] Relatório `docs/funcoes-e-integracoes.md`: todas as funções com veredito e recomendação (interno x integrar) + pesquisa com fontes. Verificação ao vivo no TESTE bloqueada pelo proxy da sessão (403): vereditos por código e testes.
- [x] Camada declarativa de conectores (`src/data/conectores.ts`) e tela Integrações com conectar/testar/ligar/desconectar (só ADM/fundador). Itens "Em breve" removidos (regra 5).
- [x] Adaptadores (todos **não testados com conta real**): intimações DJEN por OAB, Escavador, JUDIT, e-mail encaminhado, webhook genérico, CSV; IA OpenAI, Anthropic, Gemini e compatível com OpenAI (Groq/OpenRouter), com contexto padrão negar.
- [~] `docs/sql/hiadv31-conectores.sql` e função `supabase/functions/conectores`: **não aplicados/publicados**. Primeiro no TESTE (`select * from hiadv31_conferir();`).
- [ ] Ligar Sara/`ia` à IA própria; limite mensal para os novos provedores; caixa de publicações sem processo na tela.
- Testes: `tests/unit/conectores-nucleo.test.ts`, `tests/unit/conectores.test.ts`, `tests/e2e/configuracoes.spec.ts`.

## 30/11/2026 (tarde)
- [x] Processo na íntegra: rota `/processos/$id` (capa, andamentos com filtro e busca, "Calcular prazo e criar tarefa", prazos e tarefas, casos), `hiadv32` aplicada no TESTE; número do processo clicável em Publicações e no detalhe do cliente.
- [x] Planos: Júnior R$ 139,00, Pleno R$ 184,50, Sênior R$ 438,90 (fechado para novas adesões até IA e Drive passarem em teste real). Removidos do site e do /aderir: Asaas, assinatura digital, calculadoras, Escavador/JUDIT e "feriados dos tribunais".
- [x] Agentes ainda indisponíveis saem da tela (sem "Em breve").
- [x] Meu Processo com ícone próprio (não confunde com o HiAdv na tela inicial) e botão de tema claro/escuro; HiAdv com botão de tema de um toque no topo.
- [x] Ponte DJEN (Oracle) e função v14 com aviso de falha: código pronto, aguardando conta Oracle.
- [ ] Pendente: hiadv32 em produção (autorização), v14 publicada, caixa "Para o cliente", avisos push e agenda com dois alarmes, Google Maps nos locais de perícia, envio de documentos com Drive, Meu Processo personalizado por escritório (nome e ícone do escritório na instalação).

## 30/11/2026: documentos pedidos ao cliente
- [x] Equipe pede documento na aba Documentos do cliente (título, explicação, prazo), aceita, pede de novo com motivo ou cancela; abre os arquivos por link temporário de 5 min.
- [x] Meu Processo: "Enviar este documento" com Tirar foto / Escolher arquivo, várias páginas com miniaturas, foto reduzida e sem dados escondidos (EXIF) antes de sair do celular.
- [x] Função `mp-documento` (TESTE): confere o link no banco, checa o conteúdo real do arquivo, guarda em `documentos-clientes/{cliente}/pendencias/{pedido}/` e cria a tarefa "conferir".
- [x] SQL `docs/sql/hiadv33-documentos-cliente.sql` aplicado no TESTE. Produção: pendente de autorização.
- [x] Aviso de foto escura, clara demais ou tremida (no próprio celular) e entrega num PDF único "aaaa_mm_dd - Nome do documento.pdf".
- [ ] Cópia automática para a pasta do cliente no Google Drive: depende do projeto Google Cloud dos gestores.

## 30/11/2026: lançamento oficial
- [x] Produção: hiadv30 (permissões por pessoa), hiadv31 (conectores), hiadv32 (processo completo), hiadv33 (documentos pedidos) e função mp-documento aplicados e conferidos.
- [x] Site oficial com o visual aprovado (abertura animada, telas reais, calculadora de prazo, mesa arrastável, dois celulares, tema claro/escuro). Só Júnior e Pleno; anual fica fora até a decisão do desconto e da regra de cancelamento.
- [ ] Função `conectores` ainda não publicada em produção (tela Integrações: testar e capturar).
- [ ] Teste instável conhecido: login-equipe "primeiro acesso" falha ~1 em 50 no perfil celular (não relacionado ao site).

## 01/12/2026 — Leitor do INSS (extensão do Chrome), etapa 1
- [x] Extensão `extensao-inss/` (Manifest V3): lê a tela do Meu INSS / INSS Digital aberta pela pessoa (ou o trecho selecionado), mostra a prévia e envia ao HiAdv. Sem senha, sem login automático, só em `*.inss.gov.br`.
- [x] Leitura: protocolo, serviço, situação e comentários com data (classificados em comentário, exigência, decisão, agendamento). Tela não reconhecida = nada enviado.
- [x] Banco (hiadv35, aplicado no TESTE): `inss_chaves` (hash), `inss_requerimentos`, `inss_eventos` (sem duplicar), RPCs `hiadv_inss_receber` (chave pessoal), `hiadv_inss_linha`, gerar/revogar chave. Liga ao caso pelo protocolo administrativo ou NB.
- [x] App: cartão "Leitor do INSS" em Integrações (baixar extensão, gerar código pessoal) e seção "INSS" com linha do tempo na ficha do caso.
- [ ] Produção: aplicar hiadv35 (aguarda autorização).
- [ ] Etapa 2: exigência e indeferimento viram tarefa com prazo; etapa 3: painel do INSS e avisos no Meu Processo.
- Ressalva: o leitor usa o texto da tela; não foi testado contra a tela real do INSS (só textos fictícios). Ajustes podem ser necessários na primeira leitura real.
- Para atualizar o zip da extensão: `python3 scripts/extensao.py`.

## 01/12/2026 · Agentes sem IA e atendimentos por plano (lote 1)
- [x] Agentes com modo básico (sem IA) e modo completo (IA própria): Conferente de dados, Pedido de documentos, Acompanhamento, Mensageira e Triagem rodam por regras quando o caso entra na etapa, na ordem definida pelo gestor; um passo que falha é registrado e os outros seguem.
- [x] Limite por plano: Júnior 1 agente por etapa (Conferente, Pedido de documentos, Mensageira e Acompanhamento); Pleno todos os modos básicos e até 3 por etapa; Sênior sem limite. Tela mostra etapa completa e o motivo de cada modo bloqueado.
- [x] Mensagens por etapa (Configurações → IA e conexões): texto da Mensageira com {{cliente}}, {{etapa}} e {{escritorio}}; vazio volta ao padrão; nada é enviado sozinho.
- [x] Atendimentos no Júnior: cadastro manual e importação de planilha CSV (modelo para baixar, prévia, erros por linha, repetidos pulados, até 500).
- [x] Planos: WhatsApp vinculado a partir do Pleno; captação unificada e chatbot no Sênior (textos do site e da adesão).
- [ ] SQL `hiadv37-agentes-basicos.sql` (depende do hiadv36): aguardando "aplica" para o TESTE.
- [x] Lote 2 (código): WhatsApp oficial (Cloud API) a partir do Pleno. Conector em Integrações → Atendimento e captação (App Secret no cofre, ID do número, endereço com token de verificação); a função `conectores` responde ao aperto de mão da Meta, confere a assinatura X-Hub-Signature-256 e grava: contato novo vira card (rodízio pelo menor número de atendimentos abertos), mensagens seguintes entram no mesmo card, Triagem ligada cria "Primeiro contato". Conversa aparece no card. Nada é enviado ao contato.
- [ ] SQL `hiadv38-whatsapp-atendimentos.sql` (depende do 37) e deploy da função `conectores`: aguardando "aplica".
- [x] Lote 3 (código): captação unificada (Sênior) — endereço próprio em Integrações → Atendimento e captação recebe formulário do site (JSON ou form) e Lead Ads da Meta via Make/Zapier (field_data); vira atendimento com origem e campanha, sem duplicar telefone aberto, responsável por rodízio. Chatbot de primeiro atendimento (Sênior): editor do roteiro (perguntas, opções e destinos, sem IA e sem código), frases fixas de ética da OAB no início e no fim, bloqueio de promessa de resultado, detecção de ciclo, simulador que não envia nada e resumo para o responsável. Validação repetida no servidor.
- [ ] SQL `hiadv39-captacao-chatbot.sql` (depende do 38): aguardando "aplica".
- [ ] Decisão pendente do Felipe: o chatbot responder sozinho no WhatsApp exige envio automático ao contato (hoje a regra é "nada sai sem a equipe") e o token de acesso da Meta. O roteiro já fica salvo e testável; a execução no WhatsApp depende dessa decisão.

## 01/12/2026 · Antes do lançamento (continuação)
- [x] Teste de 90 dias visível: faixa no topo dos planos do site (duração, 60 processos, 1 gestor e 2 da equipe, tudo do Sênior menos o Pacote Sara, sem cartão) e aviso no app com os dias que faltam.
- [x] Imagens vivas: capa do Meu Processo (caminho do processo com marcador e aviso de novidade) e cartões "Baixe os apps" (toque no ícone, app abre em miniatura, alternando). Movimento reduzido deixa tudo parado.
- [x] Leitor do INSS, etapa 2 (SQL `hiadv40-inss-etapas.sql`, aguardando "aplica"): exigência vira tarefa com prazo do texto (padrão 30 dias, próximo dia útil, interno 5 dias antes), indeferimento vira "Avaliar recurso ao CRPS" (30 dias), agendamento futuro vira "Preparar o cliente" 2 dias antes. Prazo fatal fica para conferir.
- [x] Leitor do INSS, etapa 3: Painel do INSS (/inss, aberto pelo cartão em Integrações) com filtros Em exigência, Parados há 45+ dias e Sem caso, e "Ligar ao caso".
- [x] Caixa de entrada única (/caixa, no menu): publicações sem tarefa, contatos novos, mensagens de clientes não lidas, conversas da equipe e INSS em exigência, parado ou sem caso; urgentes primeiro, filtro por tipo, cada item leva à tela certa. Respeita plano e permissões; fonte que falhar fica de fora com aviso.
- [x] Painel do INSS no menu (plano Pleno em diante).
- [x] Central: o formulário do plano começa uma vez por escritório (antes a escolha se perdia quando a ficha terminava de carregar).

## 01/12/2026 — exceção aprovada: chatbot com envio automático
- Felipe aprovou ("Aprovo ambas, prossiga"): (1) hiadv36–41 aplicadas no banco de TESTE; (2) o chatbot de primeiro atendimento pode enviar mensagens automaticamente no WhatsApp, SOMENTE as do roteiro aprovado (abertura e fechamento fixos da OAB, repasse à equipe após 3 respostas inválidas). Fora do chatbot, nada é enviado ao cliente sem confirmação.
- Função `conectores` v2 no TESTE: se a Meta recusar um envio, o passo do chatbot não avança (tenta de novo na próxima mensagem).
- Pendente com autorização: hiadv35–41 e função no PROD; publicação.

## 01/12/2026 (noite) — Redatora, protocolo, Central e limpeza do que era só aparência
- Testes internos (banco de TESTE, escritório fictício "Moura & Lins Advocacia Criminal", Sênior, área Penal): limites do teste (1 gestor, 3 acessos, 60 processos) e do Sênior (4 gestores, 20 acessos) barram certo; captação, DJEN e WhatsApp configuram; Central muda plano, pausa recurso, suspende.
- hiadv42 (TESTE): Redatora de verdade (gatilho de dados+checklist completos → fila com token de uso único → função `conectores` chama a IA própria → rascunho em `minutas` + tarefa "Revisar peça"); revisão/aprovação (bloqueia com "[completar: …]"); encaminhar para protocolo com duas confirmações, envio assinado (HMAC) para a automação do escritório, resultado gravado; protocolo manual; Central com limites reais e uso de processos/peças; mensagem certa quando a Central pausa recurso.
- hiadv43 (TESTE): agentes com modo completo reconhecem a IA ligada em Integrações (antes recusavam); grants de `minutas`; agentes sem executor (leitora, cnis, quesitos, laudo, conferente, intimacoes) saem da lista e não ligam.
- Função `conectores` v3 no TESTE. Prova ponta a ponta: o gatilho pediu o rascunho sozinho, a função chamou a Anthropic e registrou "A chave da IA foi recusada" (chave fictícia). Fluxo de revisão→aprovação→protocolo testado no banco.
- Tela: /pecas (Peças), bloco "Peças" na ficha do caso com "Gerar peça agora", conector "Automação de protocolo" em Integrações; conectores que só guardavam a chave (Clicksign, D4Sign, Asaas) e a categoria vazia saíram; textos de IA corrigidos; "Em breve" removido da adesão; demo do Leitor do INSS gera código novo de verdade.
- Pendente: aplicar hiadv42–43 e a função no OFICIAL e publicar (com autorização); teste com chave de IA real e com um cenário real de protocolo (Make/Legal Mail).

## 01/12/2026 (noite): intimações corretas e protocolo no padrão do escritório
- [x] Resumo da publicação limpo (HTML, CSS, entidades) e começando no ato; vale em Publicações, Caixa e Detalhe do processo (caso Cristina).
- [x] E-mail com várias publicações (Advise, Legal Mail, AASP) separado por processo: cada CNJ só com o seu trecho.
- [x] Prazo fatal do mesmo processo com a mesma data vira uma tarefa só (soma o texto da nova intimação).
- [x] Protocolo leva os PDFs do cliente na ordem de juntada (procuração, pobreza, pessoais, PA, INSS, demais, cálculo) e as escolhas fixas (conciliação, 100% Digital, tramitação ágil).
- [x] Sem número na hora: tarefa "Verificar protocolo" para o dia seguinte; retorno assinado `{protocolo_retorno:{minuta,numero}}` marca protocolada e fecha a tarefa.
- [x] PROD: hiadv42, 43, 44, 45 aplicados; `hiadv_ambiente.funcoes_url` da produção; função `conectores` v3 publicada.
- [ ] TESTE: função `conectores` ainda na versão anterior (banco do teste já tem o hiadv45).
- [x] Leitor do INSS (hiadv46): concluído → "Conferir decisão" com nome do PDF "NOME - NB…"; indeferido também traz o nome; sem caso → tarefa de triagem (uma por requerimento). Aplicado no TESTE e na PRODUÇÃO.
- [x] Central > Manuais > "Como funciona": tutorial de cada funcionalidade com fluxo ilustrado (cores por quem faz), passo a passo, o que o HiAdv faz sozinho, atenção e onde fica; pesquisa sem acento e filtro por assunto (src/data/manualTutorial.ts). Ao mudar uma regra, atualizar o tutorial.
- [x] Site: seções "Da peça pronta ao protocolo" e "O INSS respondeu?"; planos atualizados (Redatora no Pleno, protocolo no Sênior, Leitor do INSS com as tarefas); retiradas do site integrações que o app não oferece (Clicksign, D4Sign, Asaas).

## 02/12/2026: revisão externa do site
- [x] Rodapé do site: 90 dias (estava 14). Resposta sobre IA atualizada (Redatora + protocolo). Prazo do suporte esclarecido (6 h no horário do WhatsApp).
- [x] Cancelamento sem aviso prévio: acesso até o fim do período pago (site + Termos, versão 02/12/2026).
- [x] Feriados da comarca (hiadv47): Configurações > Escritório; entram em dia_util e aparecem nos dias pulados do prazo.
- [x] Prazo lido na intimação: mais formas ("quinze (15) dias", "em 10 dias") e aviso "Lido na intimação. Confira."
- [x] Meu Processo: 3 primeiros dígitos do CPF no primeiro acesso de cada aparelho (portal_aparelhos; token "<link>.<aparelho>"; 5 erros/h bloqueiam). mp-documento aceita o formato novo. Página antiga /acompanhar oferece "Abrir no Meu Processo".
- [x] Site: seção animada "Duas IAs, dois papéis" (IA do escritório × Sara), revezamento automático, estático com movimento reduzido.

## 02/12/2026: pós-venda do HiAdv (hiadv48 + função cobranca)
- [x] Preços da tabela planos alinhados ao site (99,90 / 184,50 / 328,79).
- [x] Seu HiAdv (Gestor): chamados com prazo de 6 h (8h–18h) + WhatsApp; checklist da implantação em 7 dias; contratação do plano com dados de cobrança e boleto + Pix.
- [x] Central > Pós-venda: retrato por escritório, chamados, cobranças (criar, emitir, cancelar rascunho), agenda da implantação e conta do Asaas (chave e token do webhook no cofre).
- [x] Função `cobranca`: emite no Asaas (cliente + cobrança UNDEFINED, linha digitável e Pix) e recebe o webhook (pago, vencido, cancelado).
- [ ] Cadastrar a chave do Asaas (sandbox primeiro) e o webhook no painel do Asaas; testar uma emissão real no sandbox.

## 02/12/2026 · Ajustes após análise externa (Júnior, suporte, site)
- [x] Site: preço "a partir de R$ 99,90" (antes dizia 139,00); feriados da comarca no Júnior; chamados no app citados no suporte; fato "mais de 200 processos já acompanhados" (Lanhi: 229 em 02/12).
- [x] Júnior: financeiro básico (honorário fixo, parcelas e atrasos) e Escavador/JUDIT com a conta do escritório. Êxito e misto (`financeiro_exito`) do Pleno em diante, com bloqueio também no servidor (`hiadv_honorario_criar`). SQL `hiadv49-junior-financeiro-andamentos.sql` no TESTE.
- [x] Suporte técnico: dias úteis, 8h às 18h (site, Seu HiAdv e Termos).
- [x] Seu HiAdv: checklist da implantação marca na hora (otimista), corrigindo e2e intermitente.
- [ ] hiadv49 na produção, com o "pode publicar".
- [ ] DataJud: a API pública do CNJ respondeu 429 (sobrecarga) e tempo esgotado em 02/12 (TRF4, TJSC, TJSP); sem andamento do DataJud desde 19/11. Não anunciado no site. A função Consutar_processos publicada ainda é a v12 (DataJud ligado, sem desligamento).

## Nova paleta Pixel · Sprint · Check (17/12/2026)

- [x] Tokens claro e escuro em `src/design/tokens.css`: Branco Pixel, Azul Sprint e Verde Check (60/30/10), Tinta Meia-noite para texto, Vermelho Prazo e Âmbar Aviso para prazos. Fundo escuro azul-noite. Todos os pares de texto passam no WCAG AA.
- [x] Cores fixas do sistema (casca, conversas, chamada, trabalho, Meu Processo) trocadas para a paleta.
- [x] Site (página inicial, páginas de busca e legais), cor da barra do celular, manifesto, ícones, favicon e imagem de compartilhamento.
- [x] Telas da vitrine do site (`public/site/novo`) refeitas com as novas cores.
- Testes: 632 de lógica e 630 de tela passando; build, typecheck e lint sem erros.
- [x] Ajuste 60/30/10 pedido por Felipe: barra lateral, topo e barra inferior em Azul Sprint; item ativo do menu em Verde Check; cartões no Branco Pixel; tema claro como padrão do app e do site; páginas de busca e legais no Branco Pixel com topo e rodapé em Azul Sprint. Vitrine refeita no tema claro.

## Paleta do site felipelanhi.com.br (17/12/2026)

- Felipe e Deividy não gostaram da Pixel · Sprint · Check. O tema escuro dela (PR #2) não foi publicado.
- [x] Tokens claro e escuro com as cores do CSS do felipelanhi.com.br: Névoa `#F4F7FC`, Marinho `#0B1B33`, Azul Real `#1D4ED8`, Azul Claro `#6F9BFF`; escuro `#0A1730` com cartões `#12254A`. Navegação em Marinho; item ativo em Azul Claro.
- [x] Cores fixas do sistema, Meu Processo, site (página inicial, busca e legais), barra do celular, manifestos, ícones (inclusive os do Meu Processo), favicon, imagem de compartilhamento e telas da vitrine.
- [ ] Trocar as telas do HiAdv no site felipelanhi.com.br (repositório `felipelanhi/site-felipe-lanhi`).

## Cartão inteiro abre o caso (17/12/2026)

- [x] Pedido do Felipe: tocar em qualquer parte do cartão (Casos e Atendimentos) abre a ficha, não só no nome. Feito só com CSS: o botão do nome cobre o cartão; "Mover para" e WhatsApp continuam com a própria ação, e arrastar continua funcionando. Teste de tela em `tests/e2e/ficha.spec.ts`.
- [x] Visual mais moderno (pedido do Felipe, referências: Rito, Juridiq e Advbox): fonte Inter Tight em todo o app (a Fraunces saiu dos títulos), cantos mais arredondados (10/14/22 px), bordas mais suaves, botões em pílula e sombra leve nos cartões (`--shadow-card`). No cartão do quadro, o benefício aparece com o nome legível em selo ("Auxílio-acidente", não "auxilio_acidente"), o número do processo quando houver, e o "Mover para" ficou compacto. Prazo e responsável no cartão dependem de mudar a consulta do quadro no banco: fica para depois. O Meu Processo e o site não mudaram.
## Seu dia em três faixas e visual moderno (17/12/2026)

- Referências: painel do Eterno Jurídico (contadores no topo, casos por área e contratos no centro, agenda à direita), ADVBOX e Juridiq (microcopy amigável) e RITO (Inter Tight, cantos redondos, pílulas, cartões sem borda). Só padrões; nada de marca, texto ou arte.
- [x] Contadores no topo: Atrasados, Para hoje, Publicações (7 dias) e Exigências do INSS, cada um com ícone colorido; os dois primeiros filtram a agenda, os outros abrem a tela.
- [x] Coluna da direita: mini-calendário (ponto nos dias com compromisso, clique filtra o dia) e "Sua agenda".
- [x] "Como vai o escritório" (só Gestor): casos abertos por área com anel de %, novos casos, contratos fechados, conversão e recebido por mês, com filtro de período.
- [x] Tokens: títulos e texto em Inter Tight, cantos 10/14/22 px, botões em pílula, cartões sem borda no claro (sombra `--shadow-card` bem leve) e com borda fina no escuro; cabeçalho de painel sem linha.
- Testes: 635 de lógica (3 novos: calendário, casos por área, conversão) e 630 de tela passando; build, typecheck e lint sem erros.
- [ ] Publicar, com o "pode publicar" do Felipe.
- [x] Visual moderno em todas as telas (pedido do Felipe, 18/12): cantos fixos em px viraram os tokens (`--r-sm`, `--r`, `--r-lg`) em shell.css, navegacao.css, routes/*.css e components.css; painéis e cartões de fundo branco usam `--card-line` e `--shadow-card` (sem borda no claro). Meu Processo: Inter Tight no lugar de Fraunces e Public Sans, cantos 14/22 px, botões em pílula e cartões sem borda no claro. O site de vendas não mudou.
- [x] Fonte única (pedido do Felipe, 18/12, referência ADVBOX): Inter em todo o app, Meu Processo, site, páginas de SEO e extensão do INSS. Saíram Inter Tight, Public Sans, Fraunces e Source Serif (pacotes e pré-carga). Só a prévia de documento e o .docx seguem em Cambria, porque imitam a peça impressa.
- [x] Ficha do caso mais legível (pedido do Felipe, 18/12): cada seção é um cartão com faixa em degradê Azul Real → Azul Claro no título; cada campo fica numa caixinha (rótulo pequeno em cima, valor forte embaixo); campo vazio mostra "Não informado" e um toque abre a edição; Dados do benefício agrupados em Benefício, Acidente e Sequela (também na edição). Campos de digitação de todo o app com fundo névoa e borda azul em foco. Colunas do quadro com a mesma faixa no título.
## Buscador geral no Ctrl K (18/12/2026)

- Pedido do Felipe: um buscador como o do ClickUp, que acha qualquer coisa. Antes a busca só achava clientes e processos e sempre abria a pasta do cliente.
- [x] Fase 1 (sem mudar o banco): a mesma janela do Ctrl K agora junta clientes, processos, tarefas e prazos, perícias e audiências, mensagens das Conversas, modelos da Biblioteca e as telas do menu, com o atalho "Nova tarefa". Resultados em grupos com ícone, filtros em pílula com contagem e "Ver os N" quando o grupo tem mais de 5. Cada item abre o lugar certo: processo abre o processo, tarefa abre o detalhe em Tarefas (`?t=`), mensagem abre a conversa (`?c=`), "Nova tarefa" abre o formulário (`?nova=sim`). Sem termo, aparecem os "Abertos por último" (só neste aparelho, apagados ao sair). Cada fonte só entra para quem pode ver o módulo; a busca ignora acento e casa CPF e número do processo pelos dígitos. Regras em `src/data/buscaGeral.ts`.
- [x] Fase 2 pronta para o banco de teste: `docs/sql/hiadv54-busca-geral.sql` cria `hiadv_busca_tudo(p_q)` (teor das publicações e intimações, documentos enviados pelo cliente e casos pelo benefício, NB ou campo da ficha), com escritório, módulo liberado e escopo "só os meus". Testado num Postgres local com dados fictícios (isolamento entre escritórios, escopo, módulo negado, entrada vazia ou com % e _). O app já chama a função e, enquanto ela não existir, segue só com a fase 1.
- [ ] Aplicar o hiadv54 no lanhi-teste e depois na produção, com o ok dos gestores.
- [ ] Publicar, com o "pode publicar" do Felipe.

## Caso, linha do tempo e tipos de tarefa · hiadv51 (18/12/2026)

- [x] Tudo do caso ligado a ele: `caso_id` em tarefas, perícias, audiências e honorários. Gatilhos e o preenchimento do que já existe só ligam quando há certeza (id do caso na chave, requerimento do INSS, processo com um caso só e, para agenda e honorários, cliente com um caso só). As tarefas soltas do cliente continuam existindo, sem caso.
- [x] Ficha do caso: "Próximos compromissos" (prazos, tarefas abertas, perícias, audiências e parcelas a vencer, com os atrasados primeiro) e "Linha do tempo" (o mais recente primeiro, por mês, com filtros), lidos de `caso_linha_do_tempo`. Sem a função no banco, a ficha mostra o histórico de antes.
- [x] Janela da tarefa: o caso aparece, abre a ficha e pode ser trocado (`tarefa_vinculo` e `tarefa_vincular_caso`, com registro no histórico do caso). "Nova tarefa neste caso" na ficha.
- [x] Tipos de tarefa por escritório (`tarefa_tipos`, lista padrão editável em Configurações › Rotina da equipe). O tipo é o primeiro campo da tarefa e preenche o título ("Conferir · Cliente"), o prazo sugerido, o responsável e o texto modelo. Há filtro por tipo nas Tarefas, e o tipo aparece na linha do tempo.
- [ ] Aplicar o `docs/sql/hiadv51-caso-vinculos-linha-do-tempo.sql` no Supabase de teste, conferir e só depois na produção, com o ok dos gestores.

## Galeria de automações prontas · hiadv72 (18/12/2026)

- [x] Configurações › Rotina da equipe › "Automações prontas": 10 receitas do HiAdv (preparo de perícia e de audiência, caso parado, prazo fatal chegando, caso novo, atendimento sem resposta, honorário vencido, cliente sem novidade, benefício concedido e caso concluído). O catálogo fica em `automacoes_catalogo` e em `src/data/automacoes.ts`, e um teste confere que os dois são iguais.
- [x] Toda automação nasce pausada. Para ligar, o gestor simula (`automacao_simular`: o que teria acontecido nos últimos 30 dias, sem gravar nada) e confirma. O servidor só aceita ligar com uma simulação das últimas 24 horas com os mesmos ajustes. Ligar, mudar os ajustes e pausar ficam na auditoria.
- [x] Os ajustes são declarativos e validados por schema, no aparelho e no servidor (`hiadv_automacao_parametros`): campo desconhecido, número fora do limite, pessoa de fora da equipe ou etapa inexistente são recusados.
- [x] As ações são só internas: tarefa (com a mensagem pronta para revisar, quando for o caso) ou o preparo de perícia e audiência que já existe (`preparo_criar`). Nada é enviado ao cliente e a fase do caso não muda.
- [x] Limite por plano (decisão do Felipe em 18/12): Júnior até 3 ligadas, Pleno até 10 e Sênior sem limite.
- [x] Roda quando alguém da equipe abre o app (`automacoes_rodar`, no máximo a cada 15 minutos por escritório) e pelo botão "Rodar agora" do gestor. Cada tarefa tem uma chave própria, então nada se repete. Os eventos (perícia marcada, caso novo, etapa) só contam a partir do momento em que a automação foi ligada. Se uma automação falhar, a falha aparece no próprio cartão e não para as outras.
- [x] SQL testado num Postgres 16 local, com as tabelas mínimas e dados fictícios: aplica duas vezes seguidas, as 10 receitas simulam, a validação recusa ajustes errados, o limite e a confirmação funcionam e a segunda rodada não cria nada repetido.
- [ ] Aplicar o `docs/sql/hiadv72-automacoes-prontas.sql` no Supabase de teste, conferir e só depois na produção, com o ok dos gestores. Ele depende do hiadv51 (caso_id nas tarefas, perícias, audiências e honorários).

## Fechar contrato na ficha do caso · hiadv69 (18/12/2026)

- [x] Botão "Fechar contrato" no topo da ficha do caso abre três passos: gerar o contrato do modelo da Biblioteca (caso já escolhido, modelos com "contrato" ou "honorário" primeiro), lançar o honorário já ligado ao caso e registrar a data da assinatura. Depois de registrado, o topo mostra "Contrato fechado em dd/mm/aaaa", que reabre os passos e permite desfazer.
- [x] `docs/sql/hiadv69-fechar-contrato.sql`: coluna `casos.contrato_fechado_em`, função `hiadv_caso_contrato_fechar` (escritório, permissão de editar casos, "só meus casos", data não futura), evento "contrato" no histórico e auditoria. Testado em Postgres local com tabelas de mentira.
- [x] hiadv69 aplicado no lanhi-teste em 18/12 às 21h (conferido: função, coluna, só `authenticated` executa, recusa sem login).
- [ ] Produção: rodar o hiadv69 só com o ok dos gestores. Sem ele, o botão "Contrato fechado" mostra o erro do servidor; gerar o contrato e lançar o honorário funcionam.
- Fora deste lote: mudar o atendimento do funil para "Virou cliente" e enviar direto para a ZapSign (ela já envia ao passar o caso para "Aguardando assinatura" no modo automático).

## Migração assistida e importação de planilha · hiadv71 (18/12/2026)

- [x] Importação de clientes refeita (Clientes › Importar planilha): aceita o arquivo do Excel (.xlsx, lido com o pizzip que já era dependência), CSV em UTF-8 ou Windows-1252 (acentos certos) e células coladas. Prévia com as primeiras linhas e um seletor por coluna ("Ignorar", "Nome", "CPF"...), reconhecendo cabeçalhos comuns de outros sistemas; "Baixar modelo" e "Baixar linhas com problema" (a linha como veio, com a coluna Problema). Os erros citam a linha da planilha.
- [x] Configurações › Rotina da equipe › Migração de dados (só o gestor), em 3 passos: Clientes, Casos (cliente pelo CPF, código da pasta ou nome único; área por nome ou sinônimo; benefício pela espécie B36/B94...; número do processo conferido pelo dígito do CNJ; responsável pelo e-mail ou nome) e Prazos (viram tarefas com prazo fatal e interno, ligadas ao processo ou ao caso). Cada passo confere no servidor antes de gravar; prazo fatal já passado é avisado.
- [x] Cada importação gravada vira um lote (`hiadv_importacoes`) com a lista do que criou; "Desfazer" por 7 dias arquiva só aquilo (nada é apagado) e fica na auditoria.
- [x] `docs/sql/hiadv71-migracao-assistida.sql`: `hiadv_migracao_importar` (a conferência roda tudo de verdade e desfaz no fim, então mostra exatamente o que a gravação faria), `hiadv_migracao_lotes` e `hiadv_migracao_desfazer`, todas presas ao escritório e só para o gestor. Testado num Postgres 16 local com as funções do app simuladas: simular não grava nada, não duplica CPF, caso ou prazo, escritório não vê lote de outro, desfazer só uma vez e só até 7 dias. Sem o SQL no banco, a importação de clientes segue pela função antiga e casos e prazos avisam que não estão ativados.
- Testes: 19 novos de lógica (colunas, datas, área, benefício, responsável, .xlsx, CSV) e 3 de tela (importar clientes, migração de casos com desfazer, acessibilidade).
- [ ] Aplicar o hiadv71 no Supabase de teste (conferir as colunas listadas no topo do script), testar com planilha fictícia e só depois na produção, com o ok dos gestores.

- 18/12/2026: app recarrega sozinho quando sai versão nova (src/lib/atualizacao.ts), só sem janela aberta ou campo em edição; procura versão nova a cada 30 min e ao voltar para o app.

## Menções com @ na Caixa de entrada (18/12/2026)

- Pedido do Felipe: chamar um colega com @usuario (ex.: @danielelanhi) e a menção chegar na Caixa de entrada dele. Vale em tarefas (detalhe e anotações, ao criar e ao editar), casos (relato e nota da passagem de etapa) e conversas da equipe (só quem está na conversa).
- [x] SQL `docs/sql/hiadv55-mencoes.sql`: `equipe.usuario` (gerado do nome, sem acento e espaço, único no escritório, com leitura liberada), tabela `mencoes` com RLS por escritório e destinatário, e as RPCs `mencao_registrar` (só avisa quem entrou agora no texto, confere que quem escreve vê o lugar), `mencoes_minhas` (sem acesso ao lugar, vem só "mencionou você numa tarefa"), `mencao_lida`, `mencoes_lidas_todas` e `meu_usuario_salvar`.
- [x] Campo `TextoComMencao`: "@" abre a lista da equipe (setas, Enter, Tab, Esc, toque). Regras em `src/data/mencoes.ts`.
- [x] Caixa de entrada: filtro "Menções" (com as lidas dos últimos 30 dias, mais claras), ponto de nova, "Marcar todas como lidas", contador na Caixa do menu, aviso com som e janelinha. Tocar abre a tarefa (`/tarefas?t=`), a conversa ou a ficha do caso na própria Caixa.
- [x] Configurações › Seu acesso › Seu nome de usuário.
- Testes: 652 de lógica (11 novos de menções, 1 da Caixa) e 3 de tela novos em `tests/e2e/mencoes.spec.ts`; suíte de tela 656 passando depois de encaixar na main com os PRs 7 e 12; o teste de IA (`ia.spec.ts:63`) conferia o salvamento antes da resposta chegar e agora espera por ela. Build, typecheck e lint sem erros.
- [ ] Rodar o hiadv55 no Supabase de teste e o ok do Felipe para publicar.
## Site de vendas: mensagem sem custo e preço por pessoa (18/12/2026)

- [x] Fato "Mensagem sem custo" no topo e bloco "Mensagem com o cliente sem custo" na seção do Meu Processo.
- [x] Tabela "Quanto custa cada pessoa da equipe" depois dos planos, com o HiAdv e dois sistemas sem nome (Sistema A e B), preços públicos conferidos em 18/12/2026. No celular, a tabela vira lista.
- [x] Testes: a mensagem aparece, o preço por pessoa bate com `PLANOS` e o site não cita concorrente pelo nome.


## Asaas do escritório para cobrar honorários (18/12/2026)

- Decisão do Felipe (18/12): o escritório cobra as parcelas de honorários pela própria conta Asaas, liberado a partir do Júnior (recurso `financeiro`). É diferente da função `cobranca`, que é a conta do HiAdv cobrando a mensalidade.
- [x] SQL `hiadv50-asaas-honorarios.sql` (depende do hiadv45): conector `asaas` (chave `$aact_` no cofre, ambiente sandbox ou producao, endereço do aviso), tabelas `fin_cobrancas_asaas` (uma cobrança viva por parcela) e `cliente_asaas`, RPCs `hiadv_fin_cobrancas`, `hiadv_fin_asaas_preparar` e `hiadv_fin_asaas_cancelar_preparar`, e as do servidor (`conector_asaas_contexto`, `_gravar`, `_evento`, `_cancelado`, só service_role). Conferência: `select * from hiadv50_conferir();`. Testado em um Postgres local com tabelas de mentira (salvar chave, ambiente, webhook, preparar, duplicidade, CPF ausente, gravar, pago, vencido, outro escritório, permissão).
- [x] Função `conectores`: testar (consulta o saldo), `asaas_cobrar` (cliente + cobrança UNDEFINED, linha digitável e Pix), `asaas_cancelar` (DELETE no Asaas) e o aviso `?w=` com o cabeçalho `asaas-access-token` igual ao token. O Asaas não avisa o cliente sozinho (`notificationDisabled`).
- [x] Telas: cartão Asaas em Integrações → Financeiro; no Financeiro, "Gerar boleto/Pix" com confirmação (cliente, valor, vencimento no boleto, conta), "Abrir boleto", "Copiar Pix", "Cancelar boleto" e o lembrete do WhatsApp com o link. Pago pelo Asaas dá baixa sozinho; a baixa manual prevalece.
- [ ] Aplicar o hiadv50 no TESTE e publicar a função `conectores` (com autorização), cadastrar uma conta sandbox do Asaas e testar uma emissão e um pagamento simulado.
- [ ] Produção só com autorização dos gestores.

## DRE, fechamento mensal, planilha do contador e NFS-e (18/12/2026)

- Plano aprovado pelo Felipe (18/12). Tudo a partir do Júnior (recurso `financeiro`), em cima do PR do Asaas do escritório (hiadv50).
- [x] SQL `hiadv70-financeiro-dre-fechamento-nfse.sql`: `fin_categorias` (lista sugerida no primeiro uso; a etiqueta do lançamento casa pelo nome; renomear leva os lançamentos junto), `hiadv_fin_dre` (regime de caixa, por mês e categoria), `fin_fechamentos` + gatilho `hiadv70_trava_mes` (nada recebido ou pago em mês fechado entra, muda ou sai; o servidor passa e fica na auditoria), `hiadv_fin_fechar`/`_fechar_previa`/`_reabrir` (só ADM, com motivo), `hiadv_fin_exportar` (exige `exportar`, registra na auditoria), `fin_notas` e as RPCs da nota (`hiadv_fin_notas`, `_nota_preparar`, `_nota_cancelar_preparar` e as do servidor `conector_nota_*`). Campos da nota no conector asaas: serviço municipal (ID ou código), nome, ISS, descrição padrão e NBS. Conferência: `select * from hiadv70_conferir();`. Testado num Postgres 16 local com tabelas de mentira (categorias, DRE, fechar, trava em valor/baixa retroativa/apagar/inserir, outro escritório, renomear, servidor, reabrir, exportar com e sem permissão, nota: sem serviço, sem CPF, saída, descrição curta, duplicidade, gravar, avisos fora de ordem, link não https, cancelar, outro escritório, sem plano).
- [x] Função `conectores`: `asaas_nota` (POST /invoices ligada à cobrança paga no Asaas ou ao cliente) e `asaas_nota_cancelar` (POST /invoices/{id}/cancel); o aviso `?w=` do Asaas agora lê também os eventos `INVOICE_*`.
- [x] Telas: aba "DRE e fechamento" no Financeiro (DRE do mês ou do ano, resultado por mês, Fechar o mês com conferência, Reabrir com motivo, Planilha do contador em CSV para Excel, Categorias), categoria em lista no "Nova entrada ou saída", selo "Fechado", "Emitir nota" com confirmação e descrição, número e PDF da nota na parcela, "Cancelar nota".
- Testes: 14 de lógica novos (DRE, CSV, categorias, nota, corpo e aviso do Asaas) e 8 de tela novos em 3 tamanhos.
- [ ] Aplicar o hiadv50 e o hiadv70 no TESTE, publicar a função `conectores` (com autorização) e emitir uma nota no sandbox do Asaas.
- [ ] Produção só com autorização dos gestores.

## Lembretes de perícia e audiência ao cliente · hiadv63 (18/12/2026)

- [x] Meu Processo: lembrete no topo 7 dias antes (a semana toda), na véspera e no dia, com hora, local, "O que levar", "Como chegar" e "Avisar a equipe". Calculado a partir dos compromissos que o cliente já vê, sem SQL novo (`src/mp/lembrete.ts`).
- [x] Agenda do celular (.ics) com três alarmes: 7 dias antes, na véspera e 3 horas antes.
- [x] WhatsApp opcional, só pela API oficial e só com o modelo aprovado pela Meta (categoria Utilidade, parâmetros nomeados): o Gestor liga em Configurações › Escritório › Lembretes ao cliente (confirmação do modelo aprovado + auditoria), e o próprio cliente aceita no Meu Processo (auditoria). Texto sem CID, laudo, CPF ou número do processo.
- [x] Função `lembretes` (nova, separada da `conectores`): o agendador chama de hora em hora; manda das 8h às 20h de Brasília; um registro por compromisso, data e marco, sem repetir; remarcou, vale a data nova; falha não reenvia sozinha e aparece no contador.
- Testes: 674 de lógica (10 novos) e e2e do lembrete e das Configurações. SQL conferido em Postgres 16 local com tabelas de mentira (`hiadv63_conferir()` todo true; rodar duas vezes não quebra).
- [ ] Rodar o `docs/sql/hiadv63-lembretes-cliente.sql` no Supabase de teste e conferir com `select * from hiadv63_conferir()`.
- [ ] Publicar a função `lembretes` no teste e criar o agendador (bloco comentado no fim do SQL).
- [x] Envio pelo Conversapp (WTS Chat, `api.wts.chat`), para o escritório que já atende por lá: chave da API no cofre (só o final aparece), canal do número e o mesmo modelo aprovado (`templateId` + parâmetros). A Lanhi usa o Conversapp; escolha em Configurações › Lembretes ao cliente.
- [ ] Cadastrar o modelo `lembrete_compromisso` (no Conversapp ou na Meta) e esperar a aprovação antes de ligar.
- [ ] Ao ligar na Lanhi, desligar no Make os cenários "LNH - Perícias lembrete VÉSPERA (09h)" e "DO DIA (06h)", para o cliente não receber dois lembretes.
## Resumo da publicação com IA e tarefas sugeridas (18/12/2026)

- [x] "Resumir com IA" em Publicações abre o resumo em três blocos (o que aconteceu, o que importa, próximo passo), escrito pela IA do escritório (função `ia`, formato "blocos", com a chave da Claude do escritório e as orientações aprovadas do "Resumo de intimação"). A resposta vem em JSON pelo structured outputs da API e é conferida de novo na tela (`src/data/triagemPublicacao.ts`).
- [x] Tarefas sugeridas (até 5) como rascunho: tipo do escritório, título, prazo e responsável editáveis, caixinha para tirar a que não servir, aviso "A IA pode errar" e só nascem no "Confirmar". O prazo sai da calculadora do HiAdv (`hiadv_prazo`), nunca da IA; só vira prazo fatal quando o número de dias está escrito na publicação. "Resumo em texto" continua disponível (assistente antigo). Se a publicação já virou tarefa aberta, a janela avisa e o prazo fatal sugerido vem desmarcado.
- [x] Sem SQL novo. Sem a função `ia` nova publicada no Supabase, a janela avisa e oferece o resumo em texto.
- [ ] Publicar a função `ia` no Supabase de teste, conferir com uma publicação real e só depois na produção, com o ok dos gestores.

## Cantos retos, sem cara de IA (18/12/2026)

- [x] Cantos discretos nos tokens (6/8/12 px), botões, filtros e abas sem pílula, selos com 4 px; pílula só em contadores, avatares, interruptores e barras.
- [x] Item ativo do menu lateral discreto (fundo um tom acima do marinho, ícone em Azul Claro); ícones das telas vazias e dos contadores do Seu dia sem o quadrado colorido; faixas coloridas laterais trocadas por fundo ou borda inteira; `text-wrap: pretty` nos parágrafos.
- [x] Conferido com o detector do Impeccable (github.com/pbakaus/impeccable): nas telas da prévia, de 9 achados para 1 (a Inter, mantida por escolha do Felipe).

## Nova logo "Hi ligado" (18/12/2026)

- [x] Escolhida por Felipe entre 4 caminhos: o h e o i num traço só, em branco, com o pingo em Azul Claro, no quadrado Azul Real; "hiadv" em Inter 800 ao lado.
- [x] Componente `Marca` (menu, login, adesão, página não encontrada, catálogo) e a tela estática do login em `app.html`; no menu Marinho o quadrado fica Azul Real.
- [x] Ícones do app, maskable, Apple, favicon (16/32/48 no .ico), imagem de compartilhamento e ícone da extensão gerados por `node scripts/marca.mjs`; extensão reempacotada com `scripts/extensao.py`.
- [x] Site: marca do topo com o mesmo desenho (o traço continua se desenhando ao abrir).
- [x] Testes: tsc, lint, Vitest 792/792 e Playwright 739 passando. Os testes de acessibilidade do site (site e seo) agora medem com movimento reduzido: o axe pegava o meio do esmaecimento de entrada (.surge e legendas) e acusava contraste à toa.

## Botão "+ Criar" no topo e números no menu (18/12/2026)

- [x] "+ Criar" no topo de todas as telas (src/shell/BotaoCriar.tsx): tarefa ou diligência, prazo fatal, perícia, audiência, honorário e cliente, conforme o que a pessoa pode criar. Reaproveita o formulário do "+ Novo em" da Agenda (NovoNoDia, agora com tipo inicial e título) e o Novo cliente. No celular vira só o "+".
- [x] Menu lateral com números ao lado de Tarefas (prazos e tarefas atrasados ou de hoje) e de Publicações (sem tarefa nos últimos 7 dias), com as mesmas consultas do Seu dia.
- [x] Testes: tests/unit/botao-criar.test.ts e tests/e2e/botao-criar.spec.ts (computador, celular e iPhone).

## Publicações em fila de triagem (18/12/2026)

- [x] `docs/sql/hiadv76-publicacoes-triagem.sql`: tabela `publicacao_decisoes` (sem acesso direto) e as funções `hiadv_publicacoes_decisoes(dias)` e `hiadv_publicacao_decidir(id, decisao, motivo)`, com auditoria de cada decisão e de cada "desfazer". A função `hiadv_publicacoes` não muda.
- [x] Tela: filtro A triar / Decididas / Todas, decisão em cada publicação (Cumprir, Recorrer, Não recorrer, Apenas ciência, Descartar com motivo), selo com quem decidiu e quando, Desfazer, prazo grifado no texto e "Triar em sequência" (uma por vez, Pular, e Cumprir/Recorrer abrem a calculadora e a fila continua depois).
- [x] Sem o script no banco, a tela continua a lista simples de antes.
- [ ] Rodar o hiadv76 no Supabase de teste, conferir e só depois na produção, com o ok dos gestores.
- [x] Testes: tests/unit/publicacoes-fila.test.ts e tests/e2e/publicacoes-fila.spec.ts; nucleo-prazo.spec.ts passou a usar "Cumprir".
- [x] Número de Publicações no menu passa a contar as "a triar" quando o hiadv76 está no banco (sem ele, continua contando as sem tarefa).

## Lote 1 da crítica: prazos e confiança (18/12/2026)

- [x] Prazos da prévia contam como a lei: sem fim de semana, feriados nacionais, Carnaval, Sexta-feira Santa, Corpus Christi e recesso forense de 20/12 a 20/01 (CPC, art. 220). O prazo de 15 dias da Rita Moura não cai mais em 01/01. A calculadora da prévia usa a mesma regra.
- [x] Seu dia: prazo fatal com data passada aparece como "Prazo vencido", em vermelho; fundo de alerta só em prazo (caso parado ficou sem).
- [x] Ficha do caso: em "Protocolado" sem número, aparece "Falta o número do protocolo." e o botão "Registrar protocolo".
- [x] Tarefas: o subtítulo diz de quem são os números ("4 abertas, só as suas").
- [x] Já existiam e ficaram: concluir tarefa tem "Desfazer"; arquivar caso pede confirmação e tem "Desfazer".

## Acessibilidade e teclado, lote 2 da crítica (18/12/2026)

- [x] Contorno de foco sólido de 2 px (`--focus-cor`), em Azul Real no claro, azul claro no escuro e Azul Claro sobre o marinho do menu, topo e barra inferior; o foco não some mais no item ativo.
- [x] Campos com borda mais escura (`--line-campo`, contraste 3:1) e fundo de janela um pouco mais claro.
- [x] Calendário do Seu dia sem ARIA de grade incompleta: botões com `aria-pressed` e data por extenso.
- [x] Ao fechar uma janela ou a ficha ao lado, o foco volta para quem a abriu.
- [x] Filtros de Conversas fora da lista, rótulos dos campos vazios da ficha com o nome do campo, horário das conversas legível.
- [x] Teste novo `tests/e2e/foco.spec.ts` (contorno, volta do foco e axe no calendário).

## Celular, lote 3 da crítica (18/12/2026)

- [x] Abaixo de 600 px, os números do topo (Seu dia, Tarefas, Publicações e demais telas com indicadores) ficam numa faixa compacta, sem dica e sem ícone, e a lista aparece logo.
- [x] Tarefas: a escolha de pessoa vira uma lista de escolha no celular (`Filtros listaNoCelular`).
- [x] "Voltar" do topo só aparece no celular quando há tela anterior na aba.
- [x] Toque: botões pequenos, filtros, setas do calendário e campos vazios da ficha com pelo menos 44 px.

## Sem cara de IA, lote 4 da crítica (18/12/2026)

- [x] Faixas coloridas num lado só retiradas: no alto das abas (navegador e telas), dos cartões e avisos, da borda do app e na lateral de avisos, observações e cuidados. Ficam só as barras de citação das conversas.
- [x] Cantos de "pasta" (um canto reto) viraram cantos iguais; abas do topo com canto de 6 px, sem a linha azul em cima; abas das telas (processo, Central, Suporte) só com sublinhado na ativa.
- [x] Degradês dos títulos da ficha e do quadro retirados; cartões sem o efeito de "subir" ao passar o mouse.
- [x] Cartões chapados: borda fina e sombra mínima; campos da ficha sem cartão dentro do cartão.
- [x] Ícones dos números do Seu dia neutros (só o atraso em vermelho); selo e aviso de sucesso em verde.
- [x] Publicações: o texto não repete o resumo "O que pede".
- [x] Detector do Impeccable em `src`: 0 achados no sistema (restam 3 no site de vendas, `src/site`).

## Carteira de processos em tabela (18/12/2026)

- [x] `docs/sql/hiadv77-carteira-processos.sql`: função só de leitura `hiadv_carteira_processos()` com os processos do escritório, cliente, casos ligados (área, etapa, se a etapa é final, valor da causa do campo personalizado), responsáveis, próximo prazo em aberto e último movimento. Quem tem Casos com escopo "meus" vê só os processos dos seus casos ou com tarefa sua.
- [x] Tela `/processos` (menu Escritório > Processos, módulo Casos): números que filtram (Em andamento, Parados há 60+ dias, Encerrados, Todos), busca por cliente, número, vara, área ou responsável, ordem por último movimento, próximo prazo ou cliente, e soma do valor em disputa quando o campo existe. No celular, cada processo vira um cartão. O quadro por área continua igual.
- [x] Encerrado = processo inativo ou concluído, ou todos os casos numa etapa final. Parte contrária ficou de fora: o banco não guarda esse dado.
- [x] Sem o script no banco, a tela avisa e nada quebra.
- [ ] Rodar o hiadv77 no Supabase de teste, conferir e só depois na produção, com o ok dos gestores.
- [x] Testes: tests/unit/carteira.test.ts e tests/e2e/carteira-processos.spec.ts.

## Filtros em seletor segmentado (18/12/2026)

- [x] `.hv-chips` vira um seletor segmentado: faixa cinza com a opção escolhida em branco, sem sombra e sem bloco azul (processo, Publicações, Seu dia, Tarefas e demais filtros). No celular, quando quebra linha, sai a faixa e fica só a escolhida em branco.

## Wiki do escritório, fase 1 (19/12/2026)

- [x] A Biblioteca vira a Wiki (menu "Wiki", endereço `/wiki`; `/biblioteca` continua abrindo). Mesma tabela `biblioteca`, porque a Redatora, os agentes e o gerador de documentos já leem dela.
- [x] Abas Teses, Modelos, Jurisprudência, Referências, Procedimentos (tipo novo) e Arquivos (tudo o que tem arquivo anexado). Abre na primeira aba com itens.
- [x] Página de leitura com texto formatado simples (`##`, listas, `1.`, `**negrito**`, links e variáveis), sem HTML vindo do banco (`src/data/textoWiki.ts` + `TextoWiki.tsx`).
- [x] Pastas, etiquetas e busca sem acento no título, texto, pasta e etiquetas; no Ctrl K o grupo virou "Wiki", casa pelo texto e abre a página (`/wiki?item=<id>`).
- [x] Histórico de versões com Ver e Restaurar (restaurar guarda a versão atual também e vai para a auditoria).
- [x] Editar, incluir e retirar seguem a permissão Documentos/Wiki (ADM e quem ele liberar); quem só lê vê as páginas e o histórico.
- [x] Modelo com CPF, NB ou número de processo escrito pede confirmação antes de salvar (dado de cliente não deve ficar no modelo).
- [x] `docs/sql/hiadv74-wiki.sql`: tipo `procedimento`, colunas `pasta`, `etiquetas`, `atualizado_em`, `atualizado_por`, tabela `biblioteca_versoes` (gatilho, até 50 por item), `wiki_organizar`, `wiki_versoes`, `wiki_restaurar`. Não mexe em `biblioteca_salvar`. Testado em Postgres 16 local (versões, restaurar, permissão, outro escritório, limite de etiquetas e de versões).
- [x] Sem o script no banco, a Wiki funciona como a Biblioteca de antes; pasta ou etiqueta preenchida avisa que ainda não foi ativada.
- [ ] Rodar o hiadv74 no Supabase de teste. Se ele avisar que `biblioteca_salvar` confere a lista de tipos, incluir "procedimento" nela antes de usar a aba Procedimentos.
- [x] Testes: tests/unit/wiki.test.ts e tests/e2e/biblioteca.spec.ts (Wiki), suíte completa passando.
- Fases seguintes (plano aprovado pelo Felipe): 2) campos próprios da tese e documento gerado salvo na aba Documentos do caso; 3) IA que sugere texto com "Aplicar" (só nos planos com IA) e importação de .docx, .md e Notion.
## Distribuição das conversas do WhatsApp · hiadv68 (18/12/2026)
- [x] Configurações › Rotina da equipe › "Conversas do WhatsApp" (só o gestor, com WhatsApp ou captação no plano): quem recebe, "Um de cada vez" (ordem ajustável) ou "Menos conversas abertas", expediente do escritório (dias e horas) e horário próprio por pessoa, e "Cliente que volta" (padrão 90 dias, zero desliga). Mostra quem recebe uma conversa nova agora.
- [x] Servidor: `hiadv68_escolher` decide no recebimento do WhatsApp, do formulário do site e do Lead Ads. Cliente que volta dentro do prazo fica com o mesmo atendente ativo; no expediente, só quem está trabalhando; fora dele, quem começa primeiro. Sem configuração salva, vale o jeito de antes (menos atendimentos abertos, toda a equipe). O expediente usa `escritorio_expediente`, a mesma tabela do horário de acesso (hiadv65).
- [x] Card de Atendimentos: uma linha com o motivo (na vez do rodízio, menos conversas abertas, fora do expediente, voltou em N dias). SQL testado em Postgres 16 com dados fictícios.
- [ ] Aplicar o `docs/sql/hiadv68-distribuicao-conversas.sql` no Supabase de teste (depois do hiadv38 e do hiadv39), conferir e só depois na produção, com o ok dos gestores.
## API pública, etapa 1 (19/12/2026)

Plano aprovado pelo Felipe em 18/12 (API no Sênior; API Base R$ 98,90 à parte; API + MCP R$ 198,90 em qualquer plano; a versão 1 já escreve).
- [x] 19/12: hiadv73 aplicado no TESTE (lanhi-teste), `hiadv73_conferir` 6/6 ok. Função `api` publicada no teste com Verify JWT desligado (arquivo único: index.ts + nucleo.ts). Testado com chave temporária, depois apagada: leitura das 7 listas, criação de tarefa, 401 sem chave e com chave errada, 403 por escopo. Ajuste: `tarefas.origem` só aceita 'auto' e 'equipe', então a tarefa da API entra como 'equipe' com `criado_por` 'api:<prefixo>'.
- [x] 19/12 (BRT 18/12 21h40): com o ok do Felipe, hiadv73 aplicado na PRODUÇÃO ntcoww (`hiadv73_conferir` 6/6 ok) e função `api` publicada lá com Verify JWT desligado (sem chave: 401; índice e openapi: 200). Aplicar também no hiadv-producao novo na migração.
- [x] `docs/sql/hiadv73-api-publica.sql`: tabelas `api_chaves` (só o hash SHA-256 da chave), `api_registro` (12 meses) e `api_uso` (60 por minuto e 10 mil por dia por escritório); funções do ADM `api_chave_criar`, `api_chaves_listar`, `api_chave_revogar` e `api_registro_listar`; funções do servidor `api_contexto`, `api_ler` e `api_escrever` (só `service_role`). O escritório sai sempre da chave. CPF mascarado e campos da ficha só com o escopo `dados_sensiveis`.
- [x] Função `supabase/functions/api` (publicar com Verify JWT desligado): GET `/v1/casos`, `/v1/casos/{id}`, `/v1/clientes`, `/v1/prazos`, `/v1/tarefas`, `/v1/publicacoes`, `/v1/agenda`, `/v1/financeiro/lancamentos`; POST `/v1/tarefas` e `/v1/casos/{id}/anotacoes`; documentação em `/v1/openapi.json`. Nada apaga, nada fala com o cliente.
- [x] Integrações › API do escritório (só ADM): criar chave com permissões e validade, ver a chave uma vez só, revogar com confirmação, último uso e últimas chamadas. Sem o SQL no servidor, a seção não aparece.
- [x] Testes: `bash scripts/testar-sql.sh` (Postgres temporário com dados fictícios: isolamento entre escritórios, escopos, CPF, revogação, validade, plano, limite de 60 por minuto, auditoria), `tests/unit/api-publica-nucleo.test.ts`, `tests/unit/apiPublica.test.ts` e `tests/e2e/api-publica.spec.ts`.
- [ ] Etapa 2: servidor MCP (chave e OAuth do Supabase) com propostas de tarefas para confirmar. Etapa 3: página para desenvolvedores e texto de venda.

## Ficha do cliente que não abria (19/12/2026)

- [x] Causa: na produção, `clientes` tem permissão por coluna para `authenticated`, e `codigo` (hiadv28) ficou de fora. O select da ficha pedia `codigo` e o banco devolvia 42501 "permission denied for table clientes" para qualquer cliente.
- [x] `api.cliente`: em 42501, lê de novo sem `codigo`; casos, processos e tarefas com falha viram lista vazia (com aviso no console) e não derrubam a ficha. A tela de erro e a janela da tarefa mostram o motivo.
- [x] `docs/sql/hiadv79-clientes-codigo-leitura.sql`: `grant select (codigo) on public.clientes to authenticated`. Aplicado no teste e na produção (ntcoww) em 19/12, com o ok do Felipe; conferido (equipe lê, anon não).

## Agenda: pessoa, tipos marcáveis, feriados e concluídos (18/12/2026)

- [x] Tipos marcáveis (Prazos, Perícias, Audiências): cada um liga e desliga; pelo menos um fica marcado.
- [x] Filtro por pessoa ("Só os meus" e cada responsável que aparece na agenda); some quando só há uma pessoa.
- [x] "Mostrar concluídos": prazos de tarefas feitas passam a vir (apagados), junto com perícias e audiências realizadas; desmarcar esconde tudo o que já foi feito.
- [x] Feriados nacionais (fixos, Carnaval, Sexta-feira Santa, Corpus Christi) e os do escritório aparecem no calendário (número em vermelho, nome no computador e no título do dia); recesso forense de 20/12 a 20/01 com fundo mais escuro. A contagem de prazo continua no servidor. Lógica única em `src/data/feriados.ts`, usada também pela prévia.
- [x] Sem SQL novo. Testes: tests/unit/agenda-filtros.test.ts e agenda.spec.ts.

## Parceiros por caso e por área · hiadv84 (19/12/2026)

- [x] Configurações › Equipe e acessos › Parceiros: cadastro (nome, OAB, WhatsApp com máscara, e-mail, áreas, percentual padrão, observação), editar, desativar e reativar com desfazer. Selos de "Entra no HiAdv", "Sigilo aceito em…" e quantos casos ele tem. Login é opcional: ele entra pelo convite de Equipe e acessos como Parceiro, com o mesmo e-mail.
- [x] Ficha do caso › Parceiros (só o ADM): "Compartilhar com parceiro" com percentual do caso (padrão do cadastro), "vê os documentos", "vê a parte dele" e data de fim opcional; a soma dos parceiros do caso não passa de 100%. "Tirar acesso" corta na hora, com desfazer, e "Devolver acesso". Mostra o último acesso dele ao caso. Tudo entra no histórico do caso e na auditoria.
- [x] Novo caso: numa área com parceiro ligado, o ADM vê "Vai para o parceiro?" e o caso já nasce compartilhado.
- [x] Termo de sigilo obrigatório (pedido do Felipe, 19/12): sem o aceite o parceiro não entra no sistema. O app mostra só a tela do termo ("Li e aceito" ou "Não aceito, sair"), sem menu nem busca, e o servidor recusa toda requisição dele (`hiadv84_portao` dentro do `hiadv_pre_request` do hiadv30), menos o perfil e o próprio termo. Se a versão do termo subir, ele é barrado de novo até aceitar. O aceite guarda IP e navegador, e o ADM vê em Configurações › Parceiros › Acessos o histórico de cada parceiro (aceite, casos abertos, documentos baixados).
- [x] Parceiro: termo de sigilo (LGPD) no primeiro acesso, sem ele nenhum caso aparece; na ficha, a seção Parceria com a parte dele (percentual, recebido, a receber, já repassado) e o campo de comentário. Ele vê o caso inteiro (histórico, tarefas, prazos, perícias, publicações do processo do caso) e nenhum outro. Cada caso aberto fica registrado (uma vez a cada 10 minutos).
- [x] Comentário no caso para todos que veem o caso, com o nome de quem escreveu, na linha do tempo.
- [x] Financeiro › Parcerias: por parceiro, quanto entrou nos casos dele no mês (pelo dia do pagamento), a parte dele, o repassado e o que falta. "Registrar repasse" lança a saída paga "Repasse a parceiro" (entra no DRE; mês fechado trava) e oferece o aviso pronto no WhatsApp, que o advogado revisa e envia.
- [x] `docs/sql/hiadv84-parceiros.sql`: tabelas `parceiros`, `caso_parceiros`, `parceiro_aceites` com RLS (leitura só do próprio escritório, escrita só pelas funções); `fin_lancamentos.parceiro_id`; `hiadv_meus_casos()` passa a somar os casos compartilhados valendo (não revogado, não vencido, parceiro ativo, termo aceito), o que cobre quadro, clientes, agenda e busca; política das tarefas ampliada para as tarefas do caso compartilhado; `caso_linha_do_tempo` libera tarefas, publicações e agenda do caso ao parceiro dele (troca de trechos guardada para reverter). Ao compartilhar com quem tem login, garante o mínimo para trabalhar (casos ver, tarefas ver/criar/editar, agenda ver, documentos se liberados), sempre com "só os meus". Testado num Postgres 16 local com tabelas de mentira: idempotente, parceiro sem termo não vê nada, vê só o caso dele, outro escritório não vê o cadastro, parceiro não vê rateio nem compartilha, "Tirar acesso" some com caso e tarefas.
- [ ] Aplicar o hiadv84 no lanhi-teste e depois na produção, com o ok dos gestores. Sem ele, a seção da ficha e a aba Parcerias não aparecem e o cadastro avisa que falta o script.
- Limites deste lote: "sem documentos" esconde as peças na tela e não dá a permissão de documentos; os anexos do caso (aba Documentos, hiadv53) ainda não existem, então "baixou" só passa a ser registrado quando ela chegar. Aviso de prazo ao parceiro: os prazos e tarefas do caso aparecem na tela Tarefas dele, e perícias e audiências do caso na Agenda e no Seu dia; no Seu dia, como para a equipe, só entram as tarefas em que ele é o responsável.

## 19/12/2026 · Central HiAdv sem cara de IA
- Ficha do escritório: sem a faixa azul no topo (fundo branco com linha embaixo), avatar redondo neutro sem a "aba de pasta", fechar como botão discreto, selos nos tons normais (verde, âmbar, vermelho).
- Resumo da ficha sem caixas dentro da ficha: plano, saúde e uso separados por linhas finas; anotação como texto.
- Abas da ficha só com sublinhado; filtros da Central e os `.segmentos` de todo o app (Adesões, Financeiro, Peças, Caixa, Painel do INSS, Novo no dia...) no mesmo seletor segmentado do PR 45.
- Passo atual do "Novo escritório" sem bolinha preta cheia; "Pós-venda" passou a botão secundário (uma ação primária por tela).
- Testes: tsc, lint, vitest 842, Playwright 784 passados.

## Prazos fatais cumpridos no prazo (19/12/2026)

- [x] Relatórios (só gestor): número "Fatais cumpridos no prazo" no topo, coluna "Fatais no prazo" por pessoa na tabela da equipe e, em "Clientes e prazos", o quadro dos fatais que venceram no período (cumpridos até o dia, cumpridos depois, venceram sem baixa).
- [x] Conta só tarefas com prazo fatal que venceu dentro do período escolhido; arquivadas ficam de fora. Tarefa feita sem data de conclusão aparece à parte e não entra no percentual.
- [x] Sem SQL novo: lê `tarefas` (RLS do escritório). Lê só `responsavel, prazo_fatal, status, feito_em` das tarefas não arquivadas; a data de conclusão é `feito_em` (conferido no lanhi-teste em 19/12). Lógica em `src/data/fatais.ts`.
- [x] Testes: tests/unit/fatais.test.ts e relatorios.spec.ts.

## Etapas do quadro de cada escritório (19/12/2026)

- [x] `docs/sql/hiadv81-etapas-do-escritorio.sql`: `fluxo_status.escritorio_id` (vazio = padrão) e `escritorio_etapas` (nome, ordem e oculta por escritório). RPCs `etapas_lista`, `etapa_salvar`, `etapas_ordenar`, `etapa_ocultar` e `etapa_excluir` (só master/code, com auditoria). Guarda em `casos` contra etapa de outro escritório. `caso_detalhe`, `mp_inicio`, `hiadv_caso_criar__base`, `caso_mudar_via`, `caso_exigencia` e `automacoes_listar` passam a ver só as etapas do escritório (trocas no texto da função, com conferência). Testado num Postgres 16 local. Pendente: rodar no teste e na produção.
- [x] Configurações › Escritório › Etapas do quadro: renomear, subir/descer, ocultar, criar (encerra o caso, pede motivo) e excluir as próprias. Ocultar e excluir travam com caso na etapa. "Editar etapas" no quadro para o Gestor.
- [x] Quadro, ficha e demais telas usam o nome do escritório (`rotuloEtapa(status, area)` com os nomes lidos de `etapas_lista`). Sem o SQL no banco, tudo segue com a lista padrão.
- [x] Testes: `tests/unit/etapas-escritorio.test.ts` e `tests/e2e/etapas-quadro.spec.ts`.

## Topo, menu recolhível e Seu dia (19/12/2026)

- [x] Topo (PR 61): busca em cima, abas internas numa faixa clara abaixo, seta de voltar no começo das abas (Voltar grande só no celular).
- [x] Menu da esquerda recolhe para só ícones (áreas com sigla) e volta com ícone e texto; escolha guardada no aparelho (`hiadv-menu-recolhido`).
- [x] Seu dia: contadores numa faixa só, ações de "Precisa de atenção" em texto, casos parados agrupados, agenda acima do calendário, "Modo foco" ao lado da saudação, "Como vai o escritório" recolhido (`hiadv-seu-dia-gestao`), botão de tema saiu do topo (fica no menu da conta).

## Cartão do quadro escolhido pelo escritório (19/12/2026)
- Pedido do Felipe: além dos dias na etapa, o cartão mostra o que importa, e cada escritório escolhe o que aparece.
- SQL `docs/sql/hiadv87-cartao-do-quadro.sql` (testado num Postgres 16 local com dados fictícios; AINDA NÃO RODOU no teste nem na produção): tabela `escritorio_cartao` (até 7 itens por área), `cartao_salvar` (só Gestor, com auditoria) e `casos_quadro_cartao` (responsável, próximo prazo e se é fatal, tarefas abertas, próxima perícia/audiência, telefone, NB, DER, entrada; só o próprio escritório e respeitando "só os meus"). Honorários ficam fora de propósito.
- Configurações › Etapas do quadro › "O que aparece no cartão": caixas por área, "x de 7", Salvar cartão e Voltar ao padrão. O nome do cliente aparece sempre.
- Padrão sem escolha: benefício, processo, dias, checklist e os campos marcados "no cartão" vêm antes do que é novo (prazo, responsável), para nada sumir.
- Prazo em vermelho com 3 dias ou menos (vencido incluído); "Fatal" quando é prazo fatal. Responsável com as iniciais.
- Sem o SQL, o cartão continua como antes (e já mostra as iniciais do responsável, que vinham do quadro).
- Testes: `tests/unit/cartao-quadro.test.ts`, `tests/e2e/cartao-quadro.spec.ts`.

## Tarefas: fila "Fatais a conferir" (19/12/2026)

- [x] Novo número "Fatais a conferir" no topo de Tarefas: conta os prazos fatais abertos que ninguém conferiu, de toda a equipe que a pessoa vê (seja qual for o filtro "Mostrar tarefas de").
- [x] Ao clicar, a lista vira a fila de conferência, do fatal mais próximo ao mais distante, com o botão "Conferir" na própria linha (com Desfazer). Busca e tipo continuam valendo.
- [x] Em todas as linhas de Tarefas, o nome ganhou o rótulo "Responsável" (em cima no computador, "Responsável: nome" no celular).
- [x] Sem SQL novo: usa `hiadv_prazo_conferir` (hiadv30). Lógica em `aConferir` (src/data/tarefas.ts).
- [x] Testes: tests/unit/tarefas-conferir.test.ts e tests/e2e/tarefas-conferir.spec.ts.
