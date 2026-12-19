// Tutoriais "Como funciona" da Central HiAdv: cada funcionalidade explicada em linguagem simples,
// com o fluxo desenhado (FluxoTutorial), o passo a passo, o que o sistema faz sozinho e os cuidados.
// Só o papel code vê. Ao mudar uma regra no banco ou na tela, atualize o tutorial correspondente.

export type Etapa = { t: string; d: string; quem?: 'equipe' | 'sistema' | 'cliente' | 'fora' }
export type Tutorial = {
  id: string
  grupo: 'Intimações e prazos' | 'Casos e peças' | 'INSS' | 'Atendimento e cliente' | 'Integrações' | 'Administração'
  titulo: string
  resumo: string
  fluxo: Etapa[]
  comoUsar: string[]
  sozinho: string[]
  cuidado: string[]
  ondeFica: string
  termos?: string[]
}

export const GRUPOS_TUTORIAL: Tutorial['grupo'][] = ['Intimações e prazos', 'Casos e peças', 'INSS', 'Atendimento e cliente', 'Integrações', 'Administração']

export const TUTORIAIS: Tutorial[] = [
  {
    id: 'publicacoes', grupo: 'Intimações e prazos', titulo: 'Intimações e publicações',
    resumo: 'O HiAdv busca as publicações pela OAB do escritório (ou recebe por e-mail, webhook ou planilha), guarda cada uma ligada ao processo certo e mostra primeiro o que ela pede.',
    fluxo: [
      { t: 'Sai no diário', d: 'DJEN, e-mail do Legal Mail/Advise ou outra fonte', quem: 'fora' },
      { t: 'HiAdv captura', d: 'pela OAB ou pelo endereço de e-mail do escritório', quem: 'sistema' },
      { t: 'Limpa e separa', d: 'tira HTML e cabeçalho; um trecho por processo', quem: 'sistema' },
      { t: 'Aparece em Publicações', d: '"O que pede" + teor, ligada ao processo', quem: 'equipe' },
    ],
    comoUsar: [
      'Abra Publicações. Cada linha mostra o processo, o cliente, "O que pede:" e logo abaixo o teor a partir do ato do juiz.',
      'Toque em "Ler o texto completo" no Detalhe do processo para ver tudo.',
      'Use "Criar prazo" para contar o prazo e virar tarefa.',
    ],
    sozinho: [
      'Remove códigos de HTML, CSS colado e entidades (&amp;, &ccedil;) que vêm de alguns diários.',
      'Pula a lista de advogados do cabeçalho e começa no ato (o que o juiz decidiu ou pediu).',
      'E-mail com várias publicações (Advise, Legal Mail, AASP): cada processo fica só com o seu trecho. Antes, um processo podia receber o texto de outro.',
      'Não duplica: a mesma publicação capturada duas vezes vira uma só.',
    ],
    cuidado: [
      'O resumo é só para achar rápido. O prazo vale pelo teor: leia antes de confirmar.',
      'Publicação sem processo cadastrado fica marcada "sem processo"; cadastre o processo para ela se ligar.',
    ],
    ondeFica: 'Menu > Publicações · Caixa de entrada · Detalhe do processo',
    termos: ['DJEN', 'diário', 'Legal Mail', 'Advise', 'e-mail', 'resumo', 'teor', 'Cristina'],
  },
  {
    id: 'prazos', grupo: 'Intimações e prazos', titulo: 'Prazo, conferência e tarefa',
    resumo: 'O prazo é contado com a regra do CPC e vira tarefa com prazo fatal. Se já existe tarefa aberta do mesmo processo com o mesmo prazo fatal, a nova intimação é somada a ela.',
    fluxo: [
      { t: 'Intimação', d: 'em Publicações', quem: 'fora' },
      { t: 'Contar o prazo', d: 'dias úteis, feriados nacionais e recesso', quem: 'sistema' },
      { t: 'Mesmo prazo?', d: 'mesmo processo e mesma data fatal = soma', quem: 'sistema' },
      { t: 'Conferir', d: 'outra pessoa confere antes de valer', quem: 'equipe' },
    ],
    comoUsar: [
      'Em Publicações, toque em "Criar prazo", escolha os dias e o responsável e salve.',
      'Se aparecer "Juntada à tarefa que já tinha o mesmo prazo fatal", não nasceu tarefa nova: o texto entrou na que já existia.',
      'Em Tarefas, quem confere toca em "Conferir prazo". O prazo só fica verde depois disso.',
    ],
    sozinho: [
      'Conta só dias úteis (arts. 219, 220 e 224 do CPC), pula fins de semana, feriados nacionais, o recesso de 20/12 a 20/01 e os feriados da comarca cadastrados pelo escritório.',
      'Já preenche os dias quando a intimação diz o prazo ("no prazo de 05 (cinco) dias", "em 10 dias") e avisa "Lido na intimação. Confira."',
      'Prazo fatal e prazo interno: o interno vem antes, para sobrar folga.',
      'Junta intimações do mesmo processo com a mesma data fatal numa tarefa só. Datas diferentes ficam separadas.',
    ],
    cuidado: [
      'Feriados estaduais, municipais e suspensões do fórum só entram se o Gestor cadastrar em Configurações > Escritório > Feriados da comarca. Confira sempre.',
      'A junção só acontece com o mesmo processo e a mesma data fatal; mesmo dia com prazos diferentes vira tarefas separadas, de propósito.',
    ],
    ondeFica: 'Publicações > Criar prazo · Tarefas · Seu dia · Configurações > Escritório > Feriados da comarca',
    termos: ['CPC', 'dias úteis', 'feriado', 'comarca', 'municipal', 'estadual', 'recesso', 'prazo fatal', 'conferência', 'juntar', 'duplicada'],
  },
  {
    id: 'seu-dia', grupo: 'Intimações e prazos', titulo: 'Seu dia e Caixa de entrada',
    resumo: 'Seu dia mostra só o que é seu hoje. A Caixa de entrada junta o que chegou de fora e ainda pede alguém: publicação sem tarefa, contato novo, mensagem de cliente, conversa da equipe e INSS parado.',
    fluxo: [
      { t: 'Chegou algo', d: 'publicação, contato, mensagem, INSS', quem: 'fora' },
      { t: 'Caixa de entrada', d: 'mais urgente primeiro', quem: 'sistema' },
      { t: 'Alguém assume', d: 'cria tarefa ou responde', quem: 'equipe' },
      { t: 'Seu dia', d: 'o que vence hoje para cada pessoa', quem: 'equipe' },
    ],
    comoUsar: ['Comece o dia em Seu dia.', 'Abra a Caixa de entrada para ver o que ainda não tem dono.', 'Tocar num item leva direto à tela certa.'],
    sozinho: ['Publicação com tarefa sai da Caixa.', 'Requerimento do INSS sem andamento há 45 dias aparece como parado.'],
    cuidado: ['A Caixa não envia nada para ninguém: ela só organiza.'],
    ondeFica: 'Menu > Seu dia · Caixa de entrada',
    termos: ['hoje', 'inbox', 'parado'],
  },
  {
    id: 'casos', grupo: 'Casos e peças', titulo: 'Casos, etapas e checklist',
    resumo: 'Cada caso pertence a uma área (cível, família, previdenciário…) e anda por etapas. O checklist e os dados obrigatórios dizem quando ele está pronto para a próxima etapa.',
    fluxo: [
      { t: 'Contato vira cliente', d: 'em Atendimentos', quem: 'equipe' },
      { t: 'Caso criado', d: 'com área e modelo', quem: 'equipe' },
      { t: 'Checklist completo', d: 'documentos e dados', quem: 'equipe' },
      { t: 'Próxima etapa', d: 'passagem de bastão com resumo', quem: 'sistema' },
    ],
    comoUsar: ['Abra o caso na área. Preencha os dados e marque o checklist.', 'Arraste o cartão para a etapa seguinte.'],
    sozinho: ['Registra quem mudou o quê no histórico do caso.', 'Se a Redatora estiver ligada naquela etapa e tudo estiver completo, ela começa o rascunho da peça.'],
    cuidado: ['Mudar para status final pede confirmação.'],
    ondeFica: 'Menu > Áreas > cartão do caso',
    termos: ['etapa', 'kanban', 'checklist', 'PAP', 'bastão'],
  },
  {
    id: 'redatora', grupo: 'Casos e peças', titulo: 'Redatora: rascunho da peça',
    resumo: 'Quando o caso chega à etapa escolhida com os dados e o checklist completos, a IA do próprio escritório escreve o rascunho a partir do modelo e das teses da Biblioteca. O rascunho vai para revisão em Peças; nada sai sem o advogado.',
    fluxo: [
      { t: 'Caso completo', d: 'dados + checklist na etapa escolhida', quem: 'equipe' },
      { t: 'Redatora escreve', d: 'modelo + teses do escritório', quem: 'sistema' },
      { t: 'Revisão em Peças', d: 'tarefa "Revisar peça" para o responsável', quem: 'equipe' },
      { t: 'Aprovação', d: 'só sem [completar:] no texto', quem: 'equipe' },
    ],
    comoUsar: [
      'Configurações > Agentes > Redatora: ligue no modo completo, escolha o modelo de peça e as etapas.',
      'Integrações: conecte a IA do escritório (Claude, ChatGPT, Gemini ou compatível).',
      'Na ficha do caso, "Gerar peça agora" pede o rascunho na hora.',
      'Em Peças, edite, complete os trechos [completar: …] e aprove.',
    ],
    sozinho: [
      'Usa só o modelo e as teses cadastradas pelo escritório; onde falta dado, escreve [completar: o que falta] em vez de inventar.',
      'Cria a tarefa "Revisar peça" e registra no histórico do caso.',
      'Um rascunho por etapa: não repete se o caso for salvo de novo.',
    ],
    cuidado: [
      'Plano Pleno em diante. Sem IA conectada ou sem modelo, a Redatora explica o que falta e não roda.',
      'A peça não é aprovada enquanto tiver [completar:].',
    ],
    ondeFica: 'Configurações > Agentes · Biblioteca · Menu > Peças · Ficha do caso',
    termos: ['IA', 'minuta', 'rascunho', 'modelo', 'tese', 'jurisprudência', 'completar'],
  },
  {
    id: 'protocolo', grupo: 'Casos e peças', titulo: 'Protocolo da peça aprovada',
    resumo: 'Depois de aprovada, a peça vai para a automação de protocolo do escritório (Make, Zapier, Legal Mail) com duas confirmações. Vai junto com os PDFs do cliente na ordem de juntada e as escolhas fixas do escritório. O número do protocolo volta para o HiAdv.',
    fluxo: [
      { t: 'Peça aprovada', d: 'pelo jurídico ou gestor', quem: 'equipe' },
      { t: '2 confirmações', d: 'resumo e "confirmo o envio"', quem: 'equipe' },
      { t: 'Envio assinado', d: 'peça + PDFs em ordem + escolhas', quem: 'sistema' },
      { t: 'Automação protocola', d: 'Make/Legal Mail com o certificado', quem: 'fora' },
      { t: 'Número volta', d: 'peça protocolada; tarefa fecha', quem: 'sistema' },
    ],
    comoUsar: [
      'Integrações > Automação de protocolo: endereço https do webhook, sistema do tribunal, chave secreta e as escolhas (conciliação, Juízo 100% Digital, tramitação ágil).',
      'Em Peças, na peça aprovada, toque em "Encaminhar para protocolo", leia o resumo e confirme.',
      'Sem o conector, baixe a peça, protocole à mão e use "Registrar protocolo".',
    ],
    sozinho: [
      'Ordem de juntada: peça > procuração > declaração de pobreza > documentos pessoais > processo administrativo > documentos do INSS > demais > cálculo por último. Só PDFs do cliente, com link de 1 hora.',
      'Escolhas padrão: dispensa a conciliação, Juízo 100% Digital, sem tramitação ágil (em branco = padrão).',
      'Assina o envio (X-HiAdv-Assinatura). A automação devolve o número na hora ({"protocolo": "…"}) ou depois, pelo retorno assinado {"protocolo_retorno": {"minuta", "numero"}}.',
      'Recebido sem número: abre "Verificar protocolo" para o dia seguinte. Com o número: peça protocolada, número no histórico, tarefa fechada.',
    ],
    cuidado: [
      'Plano Sênior em diante. O envio só acontece com a peça aprovada e a segunda confirmação; tudo fica na auditoria.',
      'A ordem dos anexos é pelo nome do arquivo: nomeie os PDFs com o que eles são (ex.: "Procuração", "CNIS").',
    ],
    ondeFica: 'Integrações > Automação de protocolo · Menu > Peças',
    termos: ['Make', 'Zapier', 'Legal Mail', 'webhook', 'juntada', 'anexos', 'conciliação', '100% digital', 'tramitação ágil', 'número do protocolo', 'eproc', 'PJe'],
  },
  {
    id: 'inss', grupo: 'INSS', titulo: 'Leitor do INSS (extensão do Gerid)',
    resumo: 'A extensão do Chrome lê os requerimentos no Gerid/Meu INSS de quem acompanha o dia a dia e manda os andamentos para o HiAdv, sem duplicar. Cada tipo de andamento vira a tarefa certa.',
    fluxo: [
      { t: 'Gerid aberto', d: 'alguém roda a extensão', quem: 'equipe' },
      { t: 'Andamentos lidos', d: 'exigência, decisão, agendamento', quem: 'sistema' },
      { t: 'Tarefa certa', d: 'prazo, recurso, conferir decisão, triagem', quem: 'sistema' },
      { t: 'Painel do INSS', d: 'parados, exigências, sem caso', quem: 'equipe' },
    ],
    comoUsar: [
      'Integrações > Leitor do INSS: gere o código e cole na extensão.',
      'Abra o Gerid e rode a extensão uma vez por dia.',
      'No Painel do INSS, ligue ao caso certo os requerimentos que aparecem "sem caso".',
    ],
    sozinho: [
      'Exigência: tarefa "Cumprir exigência" com prazo fatal (dias do texto, padrão 30).',
      'Indeferido: "Avaliar recurso ao CRPS" com 30 dias e o nome do PDF.',
      'Concluído/deferido: "Conferir decisão do INSS" em 2 dias úteis, pedindo carta, DIB, RMI e a cópia do PA com o nome "NOME DO SEGURADO - NB 000.000.000-0".',
      'Agendamento futuro: "Preparar o cliente" 2 dias antes.',
      'Requerimento sem caso: uma tarefa de triagem por requerimento.',
    ],
    cuidado: [
      'O prazo da exigência parte da data do andamento: confira a data da ciência no Meu INSS.',
      'Se o NB não vier no texto, o nome do PDF fica com [número do benefício] para completar.',
    ],
    ondeFica: 'Integrações > Leitor do INSS · Menu > INSS',
    termos: ['Gerid', 'Meu INSS', 'extensão', 'Chrome', 'exigência', 'CRPS', 'NB', 'DIB', 'RMI', 'processo administrativo', 'triagem'],
  },
  {
    id: 'atendimentos', grupo: 'Atendimento e cliente', titulo: 'Atendimentos, captação e chatbot',
    resumo: 'Contatos chegam do site, do formulário do anúncio, do Make/Zapier e do WhatsApp oficial. O chatbot faz só o roteiro aprovado de primeiro atendimento; o resto é a equipe.',
    fluxo: [
      { t: 'Contato chega', d: 'site, anúncio, WhatsApp', quem: 'cliente' },
      { t: 'Chatbot', d: 'roteiro aprovado: nome, assunto, relato', quem: 'sistema' },
      { t: 'Atendimentos', d: 'card com origem e resumo', quem: 'equipe' },
      { t: 'Vira cliente', d: 'contrato e caso', quem: 'equipe' },
    ],
    comoUsar: ['Atendimentos mostra os contatos por etapa.', 'Responda pelo card (WhatsApp dentro de 24 horas da última mensagem do contato).'],
    sozinho: ['Guarda a origem (site, anúncio, campanha).', 'O chatbot não promete resultado nem valores e passa para a equipe ao terminar ou se não entender 3 vezes.'],
    cuidado: ['Só o roteiro do chatbot sai sem confirmação; qualquer outra mensagem ao cliente é enviada por alguém da equipe.'],
    ondeFica: 'Menu > Atendimentos · Integrações > WhatsApp e Captação',
    termos: ['lead', 'WhatsApp', 'Meta', 'anúncio', 'chatbot', 'roteiro'],
  },
  {
    id: 'meu-processo', grupo: 'Atendimento e cliente', titulo: 'Meu Processo (app do cliente)',
    resumo: 'O cliente abre por um link pessoal e, no primeiro acesso de cada aparelho, confirma os 3 primeiros números do CPF. Depois vê a fase do caso em linguagem simples, audiências, perícias e documentos pedidos, só o que a equipe revisou.',
    fluxo: [
      { t: 'Andamento', d: 'publicação, perícia, etapa', quem: 'sistema' },
      { t: 'Suporte revisa', d: 'texto em linguagem simples', quem: 'equipe' },
      { t: 'Publica', d: 'no Meu Processo do cliente', quem: 'equipe' },
      { t: 'Cliente vê', d: 'e envia documentos pedidos', quem: 'cliente' },
    ],
    comoUsar: ['Na ficha do cliente, copie o link do Meu Processo e envie.', 'Em Suporte, revise e publique as novidades.'],
    sozinho: ['Documento enviado pelo cliente fica na ficha dele.', 'Link encaminhado não abre em outro aparelho sem o CPF; 5 erros seguidos bloqueiam por 1 hora.', 'Cliente sem CPF cadastrado abre só com o link: cadastre o CPF para ligar a proteção.'],
    cuidado: ['Nada é publicado ao cliente sem revisão.', 'Se o cliente trocar de celular, ele confirma o CPF de novo.'],
    ondeFica: 'Ficha do cliente · Menu > Suporte',
    termos: ['portal', 'cliente', 'link', 'acompanhamento', 'CPF', 'segurança', 'aparelho'],
  },
  {
    id: 'integracoes', grupo: 'Integrações', titulo: 'Integrações do escritório',
    resumo: 'Cada escritório conecta as próprias contas. As chaves ficam no cofre do servidor; ninguém vê depois de salvas.',
    fluxo: [
      { t: 'Gestor abre Integrações', d: 'escolhe o conector', quem: 'equipe' },
      { t: 'Cola a chave', d: 'vai para o cofre', quem: 'equipe' },
      { t: 'Testar', d: 'o HiAdv confere com o provedor', quem: 'sistema' },
      { t: 'Ligado', d: 'captura ou envio passa a rodar', quem: 'sistema' },
    ],
    comoUsar: ['Integrações > escolha o conector > siga o "Como conectar" > Salvar > Testar.'],
    sozinho: [
      'IA própria: Claude, ChatGPT, Gemini ou compatível (só https e domínio público).',
      'Intimações: DJEN pela OAB (grátis), Escavador, JUDIT, e-mail encaminhado, webhook, planilha.',
      'WhatsApp oficial, captação de contatos e automação de protocolo.',
    ],
    cuidado: ['A chave service_role do Supabase nunca é pedida nem colada.', 'Conector pausado pela Central mostra "Este recurso foi pausado pela administração do HiAdv".'],
    ondeFica: 'Menu > Integrações',
    termos: ['chave', 'API', 'cofre', 'DJEN', 'Escavador', 'JUDIT', 'Claude', 'ChatGPT', 'Gemini'],
  },
  {
    id: 'central', grupo: 'Administração', titulo: 'Central HiAdv (Deividy e Felipe)',
    resumo: 'Onde os fundadores veem todos os escritórios: plano, situação, uso contra os limites e recursos liberados ou pausados.',
    fluxo: [
      { t: 'Escritório adere', d: 'teste de 30 dias', quem: 'cliente' },
      { t: 'Central', d: 'plano, limites e uso', quem: 'equipe' },
      { t: 'Ajuste', d: 'liberar, pausar ou mudar limite', quem: 'equipe' },
      { t: 'Vale na hora', d: 'para aquele escritório', quem: 'sistema' },
    ],
    comoUsar: ['Central > escolha o escritório > Ajustes.', 'Manuais: este manual, o do Coder e a implantação em 7 dias.'],
    sozinho: [
      'Limites reais: teste com 1 gestor, 3 acessos e 60 processos; os planos pagos têm os limites de cada plano.',
      'Mostra processos e peças do mês por escritório.',
      'Recurso pausado avisa o escritório com a mesma frase em todas as telas.',
    ],
    cuidado: ['Só o papel code abre a Central.'],
    ondeFica: 'Central HiAdv',
    termos: ['planos', 'limites', 'pausar', 'adesão', 'escritórios', 'Sênior', 'Pleno'],
  },
  {
    id: 'posvenda', grupo: 'Administração', titulo: 'Pós-venda: suporte, implantação e cobranças',
    resumo: 'O Gestor de cada escritório fala com os fundadores em Seu HiAdv (chamado ou WhatsApp), acompanha a implantação em 7 dias e contrata o plano. Os fundadores respondem, agendam a implantação e emitem boleto e Pix pelo Asaas do HiAdv em Central > Pós-venda.',
    fluxo: [
      { t: 'Gestor pede ajuda', d: 'chamado em Seu HiAdv ou WhatsApp', quem: 'cliente' },
      { t: 'Prazo de 6 h', d: 'contado das 8h às 18h', quem: 'sistema' },
      { t: 'Fundador responde', d: 'Central > Pós-venda > Chamados', quem: 'equipe' },
      { t: 'Contrata o plano', d: 'dados de cobrança e dia do vencimento', quem: 'cliente' },
      { t: 'Boleto + Pix', d: 'Asaas do HiAdv; pago estende o "pago até"', quem: 'sistema' },
    ],
    comoUsar: [
      'Gestor: menu Seu HiAdv > Suporte, Implantação ou Plano e pagamentos.',
      'Fundador: Central > Pós-venda > Escritórios (implantação e nova cobrança), Chamados, Cobranças e Conta do Asaas.',
      'Conta do Asaas: cole a chave da API, escolha sandbox ou produção e cadastre no Asaas o webhook com o endereço e o token mostrados.',
    ],
    sozinho: [
      'Calcula o prazo de resposta de cada chamado (6 horas, das 8h às 18h) e marca os atrasados.',
      'Ao contratar, cria a mensalidade com vencimento depois do fim do teste e gera boleto + Pix na hora (vai também para o e-mail do financeiro).',
      'Pagamento confirmado pelo Asaas: cobrança paga, "pago até" +1 mês e situação ativa. Vencida: situação "Pagamento em atraso".',
      'Implantação: 20 itens em 7 dias; o Gestor e o fundador marcam, e a Central mostra o percentual.',
    ],
    cuidado: [
      'A chave do Asaas fica no cofre do servidor e não aparece de novo; nunca envie por mensagem.',
      'Boleto já emitido se cancela no próprio Asaas; no HiAdv só se cancela rascunho ou cobrança com erro.',
      'Teste no sandbox antes de trocar para produção.',
    ],
    ondeFica: 'Menu > Seu HiAdv (Gestor) · Central > Pós-venda (fundadores)',
    termos: ['suporte', 'chamado', 'WhatsApp', 'implantação', 'boleto', 'Pix', 'Asaas', 'contratar', 'plano', 'pagamento', 'webhook', 'cobrança'],
  },
  {
    id: 'seguranca', grupo: 'Administração', titulo: 'Segurança e regras que não mudam',
    resumo: 'Cada escritório só vê os próprios dados. Ações que saem do sistema ou não têm volta pedem confirmação e ficam registradas.',
    fluxo: [
      { t: 'Pedido', d: 'alguém quer enviar, apagar ou finalizar', quem: 'equipe' },
      { t: 'Confere acesso', d: 'papel e escritório', quem: 'sistema' },
      { t: 'Confirmação', d: 'resumo antes', quem: 'equipe' },
      { t: 'Auditoria', d: 'quem, quando e o quê', quem: 'sistema' },
    ],
    comoUsar: ['Gestores definem acessos em Configurações > Equipe.', 'Excluiu por engano? Configurações > Lixeira e auditoria > Restaurar, em até 90 dias.'],
    sozinho: ['Regra por escritório em todas as tabelas.', 'Laudos e documentos em áreas privadas com link temporário.', 'Cliente, caso ou tarefa excluído vai para a Lixeira; depois de 90 dias continua guardado.'],
    cuidado: ['Dados reais nunca entram em testes.', 'A IA não gera código e não decide: prepara rascunhos para o advogado.'],
    ondeFica: 'Configurações > Equipe · Lixeira e auditoria',
    termos: ['LGPD', 'sigilo', 'auditoria', 'acessos', 'OAB', 'lixeira', 'restaurar', 'excluído'],
  },
]

const sem = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
/** Texto completo do tutorial para a busca (sem acento e sem maiúsculas). */
export function textoTutorial(t: Tutorial): string {
  return sem([t.titulo, t.grupo, t.resumo, t.ondeFica, ...t.fluxo.flatMap((e) => [e.t, e.d]), ...t.comoUsar, ...t.sozinho, ...t.cuidado, ...(t.termos ?? [])].join(' '))
}
/** Todas as palavras da busca precisam aparecer (em qualquer ordem). */
export function buscarTutoriais(lista: Tutorial[], busca: string, grupo: string = 'todos'): Tutorial[] {
  const palavras = sem(busca).split(/\s+/).filter(Boolean)
  return lista.filter((t) => (grupo === 'todos' || t.grupo === grupo) && palavras.every((p) => textoTutorial(t).includes(p)))
}
