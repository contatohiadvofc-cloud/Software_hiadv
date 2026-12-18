import type { Servico } from './escritorio'

/**
 * Catálogo de integrações do HiAdv.
 * O HiAdv organiza e concentra; quem capta intimações, publicações e andamentos é a ferramenta
 * contratada pelo escritório, que responde pela captura. Por isso cada conector diz de onde vem o dado.
 */
export type Categoria = 'intimacoes' | 'atendimento' | 'ia' | 'documentos' | 'financeiro'
const TODAS_CATEGORIAS: Array<{ id: Categoria; nome: string }> = [
  { id: 'intimacoes', nome: 'Intimações, prazos e processos' },
  { id: 'atendimento', nome: 'Atendimento e captação' },
  { id: 'ia', nome: 'Inteligência artificial' },
  { id: 'documentos', nome: 'Documentos e assinatura' },
  { id: 'financeiro', nome: 'Financeiro' },
]

export type Estado = 'disponivel' | 'incluso' | 'sob_contrato'

export type Conector = {
  id: string
  nome: string
  categoria: Categoria
  resumo: string
  /** O que passa a funcionar dentro do HiAdv com a conexão feita. */
  servicos: string[]
  /** Passo a passo para conectar (o que o escritório faz fora e dentro do HiAdv). */
  comoConectar: string[]
  /** Quem responde pelo dado que chega. */
  responsavel: string
  estado: Estado
  /** Conector que já usa o cofre de chaves do servidor. */
  servico?: Servico
  /** A chave já pode ser guardada, mas o HiAdv ainda não lê nem envia nada por esta ferramenta. */
  leituraPendente?: boolean
  site?: string
  /** Camada nova (hiadv31): id em escritorio_conectores, campos pedidos e como testar. */
  conector?: IdConector
  campos?: CampoCredencial[]
  teste?: string
  /** Honestidade: o que já foi provado com conta real. */
  implementacao?: Implementacao
}

export type IdConector = 'ia_openai' | 'ia_compat' | 'ia_anthropic' | 'ia_gemini' | 'djen_oab' | 'escavador' | 'judit' | 'email_intimacoes' | 'webhook_intimacoes' | 'csv_intimacoes' | 'whatsapp' | 'captacao' | 'protocolo' | 'asaas'
export type CampoCredencial = {
  id: string
  rotulo: string
  /** segredo: vai só ao cofre (Vault) e nunca volta para a tela. config: guardado à vista do ADM (OAB, modelo, endereço). */
  tipo: 'segredo' | 'config'
  obrigatorio: boolean
  dica?: string
  /** Expressão que o valor precisa cumprir (conferida na tela e de novo no servidor). */
  padrao?: string
}
export type Implementacao = 'testado' | 'nao_testado_conta_real' | 'interno'
export const IMPLEMENTACAO_ROTULO: Record<Implementacao, string> = {
  testado: 'Testado', nao_testado_conta_real: 'Não testado com conta real', interno: 'Interno',
}

const OAB: CampoCredencial = { id: 'oab', rotulo: 'OABs acompanhadas', tipo: 'config', obrigatorio: true, dica: 'Uma ou mais, separadas por vírgula. Ex.: 12.345/SC', padrao: '\\d{3}' }

const TODOS_CONECTORES: Conector[] = [
  {
    id: 'cnj', nome: 'DJEN (CNJ)', categoria: 'intimacoes', estado: 'incluso',
    resumo: 'Publicações do Diário de Justiça Eletrônico Nacional, já ligadas para todos. Serve de apoio, não de controle oficial de prazos.',
    servicos: ['Publicações do DJEN pelas OABs cadastradas', 'Aviso quando a fonte do CNJ fica fora do ar'],
    comoConectar: ['Cadastre as OABs em Configurações → OABs acompanhadas.', 'Nada mais: a consulta roda sozinha várias vezes ao dia.'],
    responsavel: 'Fonte pública do CNJ, sem garantia de disponibilidade. Não substitui o painel de intimações do tribunal nem uma ferramenta de captura contratada.',
  },

  {
    id: 'djen_oab', conector: 'djen_oab', nome: 'DJEN por OAB (captura própria)', categoria: 'intimacoes', estado: 'disponivel', implementacao: 'nao_testado_conta_real', site: 'https://comunica.pje.jus.br',
    resumo: 'Consulta própria do escritório na API pública do CNJ, pelas OABs informadas, sem chave.',
    servicos: ['Publicações dos últimos 7 dias por OAB', 'Ligadas ao processo pelo número CNJ', 'Sem processo cadastrado: ficam na caixa para ligar'],
    comoConectar: ['Informe as OABs.', 'Toque em Testar e depois em Ligar.'],
    campos: [OAB], teste: 'Consulta os últimos 7 dias da primeira OAB no DJEN.',
    responsavel: 'Fonte pública do CNJ, sem garantia de disponibilidade. Não substitui o painel do tribunal.',
  },
  {
    id: 'escavador', conector: 'escavador', nome: 'Escavador', categoria: 'intimacoes', estado: 'disponivel', implementacao: 'nao_testado_conta_real', site: 'https://api.escavador.com/v2/docs/',
    resumo: 'Processos e movimentações pela OAB, com a conta e os créditos do próprio escritório.',
    servicos: ['Movimentações dos processos da OAB', 'Ligadas ao processo pelo número CNJ'],
    comoConectar: ['Crie a conta no Escavador e compre créditos de API.', 'No painel da API, gere o token.', 'Cole o token e as OABs, teste e ligue.'],
    campos: [{ id: 'chave', rotulo: 'Token da API (Bearer)', tipo: 'segredo', obrigatorio: true }, OAB], teste: 'Consulta o resumo da OAB (GET /api/v2/advogado/resumo).',
    responsavel: 'A captura é do Escavador, conforme o contrato do escritório com ele.',
  },
  {
    id: 'judit', conector: 'judit', nome: 'JUDIT', categoria: 'intimacoes', estado: 'disponivel', implementacao: 'nao_testado_conta_real', site: 'https://docs.judit.io',
    resumo: 'Consulta por OAB com as comunicações do DJEN já estruturadas, com a api-key do escritório.',
    servicos: ['Comunicações por OAB', 'Ligadas ao processo pelo número CNJ'],
    comoConectar: ['Contrate o plano de API da JUDIT.', 'Copie a api-key no painel.', 'Cole a chave e as OABs, teste e ligue.'],
    campos: [{ id: 'chave', rotulo: 'api-key', tipo: 'segredo', obrigatorio: true }, OAB], teste: 'Lista pedidos (não consome consulta) para conferir a api-key.',
    responsavel: 'A captura é da JUDIT, conforme o contrato do escritório com ela.',
  },
  {
    id: 'email_intimacoes', conector: 'email_intimacoes', nome: 'E-mail de intimações', categoria: 'intimacoes', estado: 'disponivel', implementacao: 'nao_testado_conta_real',
    resumo: 'Encaminhe os e-mails de intimação (Legal Mail, push do tribunal, AASP) para um endereço de recebimento.',
    servicos: ['Cada número CNJ do e-mail vira uma publicação', 'Repetidos são ignorados'],
    comoConectar: ['Gere o endereço aqui.', 'No seu provedor de e-mail de entrada (ex.: Cloudflare Email Routing, Postmark, Mailgun), mande o e-mail por POST para esse endereço.', 'Crie a regra de encaminhamento na caixa que recebe as intimações.'],
    teste: 'Envie um e-mail de exemplo e confira em Publicações.',
    responsavel: 'Quem envia o e-mail responde pela captura. O HiAdv só lê o que chegar.',
  },
  {
    id: 'webhook_intimacoes', conector: 'webhook_intimacoes', nome: 'Webhook (qualquer sistema)', categoria: 'intimacoes', estado: 'disponivel', implementacao: 'nao_testado_conta_real',
    resumo: 'Qualquer ferramenta que envie JSON (Make, Zapier, n8n, Codilo, Advise) entrega as publicações aqui.',
    servicos: ['Formato: { itens: [{ id, numero_processo, data, tipo, texto }] }', 'Repetidos são ignorados'],
    comoConectar: ['Gere o endereço aqui.', 'Configure a ferramenta para fazer POST com JSON nesse endereço.'],
    teste: 'Envie um item de exemplo e confira em Publicações.',
    responsavel: 'A ferramenta que envia responde pela captura.',
  },
  {
    id: 'csv_intimacoes', conector: 'csv_intimacoes', nome: 'Importar planilha (CSV)', categoria: 'intimacoes', estado: 'incluso', implementacao: 'interno',
    resumo: 'Exportação de outro sistema (ADVBOX, Projuris, Astrea) em CSV: colunas numero_processo; data; tipo; texto.',
    servicos: ['Até 2.000 linhas por vez', 'Repetidos são ignorados'],
    comoConectar: ['Exporte as publicações do outro sistema em CSV.', 'Cole aqui e importe.'],
    responsavel: 'Os dados são os do arquivo importado.',
  },
  {
    id: 'whatsapp', conector: 'whatsapp', nome: 'WhatsApp oficial (API da Meta)', categoria: 'atendimento', estado: 'disponivel', implementacao: 'nao_testado_conta_real',
    site: 'https://developers.facebook.com/docs/whatsapp/cloud-api',
    resumo: 'Quem chama no número oficial do escritório vira um atendimento, com a conversa anexada ao card.',
    servicos: ['Contato novo vira card em Atendimentos, com responsável por rodízio', 'Mensagens seguintes entram no mesmo card', 'A equipe responde pelo próprio card, e cada resposta fica registrada', 'Com a Triagem ligada, cria a tarefa de primeiro contato', 'No Sênior, o chatbot do escritório faz o primeiro atendimento'],
    comoConectar: [
      'No Gerenciador de Negócios da Meta, crie o app com o produto WhatsApp e cadastre um número exclusivo (que não esteja no WhatsApp comum).',
      'Aqui, informe o ID do número de telefone, a chave secreta do app (App Secret) e o token de acesso permanente, e salve.',
      'Gere o endereço. Na Meta, em Webhooks, cole o endereço como URL de retorno e o código depois de "w=" como token de verificação. Assine o campo "messages".',
      'Volte aqui e ligue.',
    ],
    campos: [
      { id: 'chave', rotulo: 'Chave secreta do app (App Secret)', tipo: 'segredo', obrigatorio: true, dica: 'Confere que cada mensagem veio mesmo da Meta.' },
      { id: 'token', rotulo: 'Token de acesso permanente', tipo: 'segredo', obrigatorio: false, dica: 'Necessário para responder pelo card e para o chatbot. Gere um token de usuário do sistema no Gerenciador de Negócios.' },
      { id: 'phone_number_id', rotulo: 'ID do número de telefone', tipo: 'config', obrigatorio: true, padrao: '^\\d{6,20}$' },
      { id: 'numero', rotulo: 'Número exibido (opcional)', tipo: 'config', obrigatorio: false, dica: 'Ex.: (49) 99999-0000' },
    ],
    teste: 'Envie uma mensagem para o número e veja o atendimento chegar.',
    responsavel: 'A Meta cobra as conversas na conta do escritório. Com a API oficial, o número não fica no aplicativo comum do WhatsApp: a equipe responde pelo HiAdv. A Meta só aceita texto livre até 24 horas depois da última mensagem do contato.',
  },
  {
    id: 'captacao', conector: 'captacao', nome: 'Captação unificada', categoria: 'atendimento', estado: 'disponivel', implementacao: 'interno',
    resumo: 'Contatos do site, do formulário do anúncio e de outras ferramentas entram em Atendimentos, com a origem e a campanha.',
    servicos: ['Formulário do site (envio direto para o endereço)', 'Lead Ads da Meta pelo Make ou Zapier', 'Telefone já em atendimento não duplica: a nova origem fica anotada', 'Responsável por rodízio'],
    comoConectar: [
      'Gere o endereço aqui.',
      'No formulário do site, envie por POST para o endereço os campos nome, telefone, origem, campanha e mensagem.',
      'Para o anúncio da Meta: no Make ou no Zapier, ao chegar um lead, envie por POST (JSON) para o mesmo endereço.',
    ],
    teste: 'Preencha o formulário do site com dados de teste e veja o atendimento chegar.',
    responsavel: 'Quem preenche o formulário consente com o contato. O escritório responde pelo texto do formulário.',
  },
  {
    id: 'protocolo', conector: 'protocolo', nome: 'Automação de protocolo', categoria: 'documentos', estado: 'disponivel', implementacao: 'interno',
    resumo: 'Depois que o advogado aprova a peça e confirma duas vezes, o HiAdv envia a peça para a automação de protocolo do próprio escritório.',
    servicos: ['Envio assinado (cabeçalho X-HiAdv-Assinatura, HMAC-SHA256 do corpo com a sua chave)', 'Leva os PDFs do cliente na ordem de juntada (procuração, pobreza, pessoais, processo administrativo, INSS, demais e cálculo por último), com link de 1 hora', 'Leva as escolhas fixas: conciliação, Juízo 100% Digital e tramitação ágil', 'Número do protocolo volta para a peça quando a automação responde {"protocolo": "..."} ou depois, pelo retorno assinado {"protocolo_retorno": {"minuta", "numero"}}', 'Sem número na hora, abre a tarefa "Verificar protocolo" para o dia seguinte; com o número, a tarefa fecha sozinha', 'Tudo registrado no histórico do caso e na auditoria', 'Sem o conector, a peça aprovada é baixada e protocolada à mão'],
    comoConectar: [
      'No Make (ou Zapier), crie um cenário que comece por um webhook e termine no protocolo da sua ferramenta (por exemplo, o Legal Mail com o certificado do advogado).',
      'Cole aqui o endereço https do webhook, o sistema (eproc, PJe, e-SAJ) e uma chave secreta longa, que o cenário usa para conferir a assinatura.',
      'Ligue o conector. O envio só acontece quando alguém do jurídico aprova a peça e confirma o envio.',
    ],
    campos: [
      { id: 'base_url', rotulo: 'Endereço do webhook (https)', tipo: 'config', obrigatorio: true, padrao: '^https://' },
      { id: 'sistema', rotulo: 'Sistema do tribunal', tipo: 'config', obrigatorio: false, dica: 'eproc, PJe, e-SAJ…' },
      { id: 'conciliacao', rotulo: 'Audiência de conciliação', tipo: 'config', obrigatorio: false, dica: 'sim ou não. Em branco: não (dispensa).' },
      { id: 'juizo_digital', rotulo: 'Juízo 100% Digital', tipo: 'config', obrigatorio: false, dica: 'sim ou não. Em branco: sim.' },
      { id: 'tramitacao_agil', rotulo: 'Tramitação ágil', tipo: 'config', obrigatorio: false, dica: 'sim ou não. Em branco: não.' },
      { id: 'chave', rotulo: 'Chave para assinar o envio', tipo: 'segredo', obrigatorio: true, dica: 'No mínimo 16 caracteres, sem espaços.' },
    ],
    teste: 'Aprove uma peça de teste, encaminhe e veja o cenário receber o envio.',
    responsavel: 'O protocolo é feito pela ferramenta do escritório, com o certificado do advogado. O HiAdv só envia o que foi aprovado.',
  },
  {
    id: 'claude', nome: 'Claude', categoria: 'ia', estado: 'disponivel', servico: 'claude', site: 'https://console.anthropic.com',
    resumo: 'IA do Assistente (quesitos, minuta e resumos) aberto nas telas, com a chave e o limite de gasto do próprio escritório.',
    servicos: ['Quesitos, minuta e resumo de documentos e intimações, a pedido, na tela', 'Limite de gasto mensal'],
    comoConectar: ['Crie a conta no console da Anthropic e gere uma chave de API.', 'Cadastre a chave aqui e defina um limite por mês, se quiser.', 'Ligue a integração.'],
    responsavel: 'Tudo o que a IA produz é rascunho para revisão do advogado.',
  },
  {
    id: 'ia_openai', conector: 'ia_openai', nome: 'OpenAI (ChatGPT)', categoria: 'ia', estado: 'disponivel', implementacao: 'nao_testado_conta_real', site: 'https://platform.openai.com',
    resumo: 'IA própria do escritório (Sara e Redatora), com a chave e o gasto do próprio escritório.',
    servicos: ['Conversar com a Sara sobre tarefas e prazos que você pode ver', 'Redatora: rascunho de peças quando a etapa fica completa', 'Só rascunho: nada é enviado ao cliente'],
    comoConectar: ['Gere a chave em platform.openai.com.', 'Cole aqui, teste e ligue. Só uma IA própria fica ligada por vez.'],
    campos: [{ id: 'chave', rotulo: 'Chave da API', tipo: 'segredo', obrigatorio: true }, { id: 'modelo', rotulo: 'Modelo', tipo: 'config', obrigatorio: false, dica: 'Vazio = padrão do HiAdv.' }], teste: 'Lista os modelos da conta (não gasta tokens).',
    responsavel: 'Tudo o que a IA produz é rascunho para revisão do advogado.',
  },
  {
    id: 'ia_anthropic', conector: 'ia_anthropic', nome: 'Anthropic (Claude)', categoria: 'ia', estado: 'disponivel', implementacao: 'nao_testado_conta_real', site: 'https://console.anthropic.com',
    resumo: 'Claude como IA própria do escritório (Sara e Redatora), com a chave do escritório.',
    servicos: ['Conversar com a Sara sobre tarefas e prazos que você pode ver', 'Redatora: rascunho de peças quando a etapa fica completa'],
    comoConectar: ['Gere a chave no console da Anthropic (começa com sk-ant-).', 'Cole aqui, teste e ligue.'],
    campos: [{ id: 'chave', rotulo: 'Chave da API', tipo: 'segredo', obrigatorio: true, padrao: '^sk-ant-' }, { id: 'modelo', rotulo: 'Modelo', tipo: 'config', obrigatorio: false, dica: 'Vazio = padrão do HiAdv.' }], teste: 'Lista os modelos da conta (não gasta tokens).',
    responsavel: 'Tudo o que a IA produz é rascunho para revisão do advogado.',
  },
  {
    id: 'ia_gemini', conector: 'ia_gemini', nome: 'Google Gemini', categoria: 'ia', estado: 'disponivel', implementacao: 'nao_testado_conta_real', site: 'https://aistudio.google.com',
    resumo: 'Gemini como IA própria do escritório (Sara e Redatora), com a chave do escritório.',
    servicos: ['Conversar com a Sara sobre tarefas e prazos que você pode ver', 'Redatora: rascunho de peças quando a etapa fica completa'],
    comoConectar: ['Gere a chave no Google AI Studio.', 'Cole aqui, teste e ligue.'],
    campos: [{ id: 'chave', rotulo: 'Chave da API', tipo: 'segredo', obrigatorio: true }, { id: 'modelo', rotulo: 'Modelo', tipo: 'config', obrigatorio: false, dica: 'Vazio = padrão do HiAdv.' }], teste: 'Lista os modelos da conta (não gasta tokens).',
    responsavel: 'Tudo o que a IA produz é rascunho para revisão do advogado.',
  },
  {
    id: 'ia_compat', conector: 'ia_compat', nome: 'IA compatível com OpenAI (Groq, OpenRouter e outras)', categoria: 'ia', estado: 'disponivel', implementacao: 'nao_testado_conta_real',
    resumo: 'Qualquer provedor com API no formato da OpenAI, pelo endereço base.',
    servicos: ['Conversar com a Sara sobre tarefas e prazos que você pode ver', 'Redatora: rascunho de peças quando a etapa fica completa'],
    comoConectar: ['Pegue no provedor o endereço base (ex.: https://api.groq.com/openai/v1), a chave e o nome do modelo.', 'Cole aqui, teste e ligue.'],
    campos: [{ id: 'chave', rotulo: 'Chave da API', tipo: 'segredo', obrigatorio: true }, { id: 'base_url', rotulo: 'Endereço base', tipo: 'config', obrigatorio: true, dica: 'Começa com https://', padrao: '^https://' }, { id: 'modelo', rotulo: 'Modelo', tipo: 'config', obrigatorio: true }],
    teste: 'Lista os modelos (GET /models).',
    responsavel: 'Tudo o que a IA produz é rascunho para revisão do advogado.',
  },
  {
    id: 'zapsign', nome: 'ZapSign', categoria: 'documentos', estado: 'disponivel', servico: 'zapsign', site: 'https://zapsign.com.br',
    resumo: 'Assinatura do kit do cliente (contrato, procuração e declaração) pelo WhatsApp.',
    servicos: ['Envio do kit preenchido para assinatura', 'Documento assinado salvo na ficha do cliente', 'Envio com um clique ou automático na etapa'],
    comoConectar: ['Na ZapSign, gere o token da API do escritório.', 'Cadastre o token aqui.', 'Escolha o modo de envio e ligue a integração.'],
    responsavel: 'Cada envio é cobrado na conta ZapSign do escritório.',
  },
  {
    id: 'clicksign', nome: 'Clicksign', categoria: 'documentos', estado: 'disponivel', servico: 'clicksign', leituraPendente: true, site: 'https://www.clicksign.com',
    resumo: 'Alternativa à ZapSign para assinar o kit do cliente.',
    servicos: ['Envio do kit preenchido para assinatura', 'Documento assinado salvo na ficha do cliente'],
    comoConectar: ['Na Clicksign, gere o access token da API.', 'Cadastre o token aqui e ligue a integração.'],
    responsavel: 'Cada envio é cobrado na conta Clicksign do escritório.',
  },
  {
    id: 'd4sign', nome: 'D4Sign', categoria: 'documentos', estado: 'disponivel', servico: 'd4sign', leituraPendente: true, site: 'https://d4sign.com.br',
    resumo: 'Alternativa à ZapSign para assinar o kit do cliente.',
    servicos: ['Envio do kit preenchido para assinatura', 'Documento assinado salvo na ficha do cliente'],
    comoConectar: ['Na D4Sign, gere o token da API e a cryptKey.', 'Cadastre os dois aqui, no formato token:cryptKey, e ligue a integração.'],
    responsavel: 'Cada envio é cobrado na conta D4Sign do escritório.',
  },
  {
    id: 'google_drive', nome: 'Google Drive', categoria: 'documentos', estado: 'disponivel', servico: 'google_drive', site: 'https://drive.google.com',
    resumo: 'A pasta de cada cliente ligada à ficha e os rascunhos salvos nela.',
    servicos: ['Abrir arquivos do cliente no Assistente de IA', 'Salvar rascunhos na pasta do cliente'],
    comoConectar: ['Um gestor faz o projeto no Google Cloud (passo a passo enviado pela equipe HiAdv).', 'Ligue aqui e escolha a pasta de clientes.'],
    responsavel: 'O HiAdv só vê os arquivos que o usuário escolhe abrir.',
  },
  {
    id: 'google_agenda', nome: 'Google Agenda', categoria: 'documentos', estado: 'disponivel', site: 'https://calendar.google.com',
    resumo: 'Perícias, audiências e prazos aparecendo na agenda de cada advogado.',
    servicos: ['Compromissos do HiAdv na agenda do Google', 'Atualização automática quando a data muda'],
    comoConectar: ['Cada pessoa liga a própria agenda em Configurações → Agenda no Google.'],
    responsavel: 'É uma cópia: a data que vale é a do HiAdv e a do processo.',
  },
  {
    id: 'asaas', conector: 'asaas', nome: 'Asaas', categoria: 'financeiro', estado: 'disponivel', implementacao: 'nao_testado_conta_real', site: 'https://www.asaas.com',
    resumo: 'Boleto e Pix das parcelas de honorários na conta Asaas do escritório, com baixa automática no Financeiro.',
    servicos: ['Botão "Gerar boleto/Pix" em cada parcela em aberto, com confirmação antes', 'Link da fatura, linha digitável e Pix copia e cola na parcela', 'Pagamento confirmado pelo Asaas dá baixa sozinho no Financeiro', 'O lembrete do WhatsApp leva o link; a equipe revisa e envia', 'Boleto em aberto pode ser cancelado pelo HiAdv', 'Nota fiscal de serviço (NFS-e) da parcela recebida, com confirmação antes, número e PDF na parcela'],
    comoConectar: [
      'No Asaas, em Integrações > Chaves de API, gere a chave (começa com $aact_). Comece pelo sandbox para testar.',
      'Aqui, cole a chave, escreva o ambiente (sandbox ou producao), salve e teste.',
      'Gere o endereço. No Asaas, em Integrações > Webhooks, crie o webhook de cobranças com esse endereço e, no token de autenticação, o código que vem depois de "w=".',
      'Volte aqui e ligue. O CPF ou CNPJ do cliente precisa estar no cadastro.',
      'Para a nota fiscal: no Asaas, preencha as informações fiscais da empresa (Notas fiscais > Configurações). Aqui, preencha o serviço municipal e a alíquota do ISS. No webhook do Asaas, marque também os eventos de notas fiscais.',
    ],
    campos: [
      { id: 'chave', rotulo: 'Chave da API do Asaas', tipo: 'segredo', obrigatorio: true, padrao: '^\\$aact_', dica: 'Começa com $aact_.' },
      { id: 'ambiente', rotulo: 'Ambiente', tipo: 'config', obrigatorio: true, padrao: '^(sandbox|producao)$', dica: 'sandbox (teste) ou producao.' },
      { id: 'nfse_servico_id', rotulo: 'Nota fiscal: ID do serviço municipal', tipo: 'config', obrigatorio: false, padrao: '^[A-Za-z0-9._-]{1,40}$', dica: 'O Asaas mostra em Notas fiscais > Configurações. Na prefeitura do Portal Nacional, use o código abaixo.' },
      { id: 'nfse_servico_codigo', rotulo: 'Nota fiscal: código do serviço', tipo: 'config', obrigatorio: false, padrao: '^[0-9A-Za-z./-]{1,20}$', dica: 'Advocacia costuma ser 17.14 na lista do ISS. Confira com o contador.' },
      { id: 'nfse_servico_nome', rotulo: 'Nota fiscal: nome do serviço', tipo: 'config', obrigatorio: false, dica: 'Ex.: Advocacia.' },
      { id: 'nfse_iss', rotulo: 'Nota fiscal: alíquota do ISS (%)', tipo: 'config', obrigatorio: false, padrao: '^\\d{1,2}([.,]\\d{1,2})?$', dica: 'Ex.: 5 ou 2,5. No Simples Nacional, a do seu anexo.' },
      { id: 'nfse_descricao', rotulo: 'Nota fiscal: descrição padrão', tipo: 'config', obrigatorio: false, dica: 'Ex.: Honorários advocatícios. Dá para mudar em cada nota.' },
      { id: 'nfse_nbs', rotulo: 'Nota fiscal: código NBS (reforma tributária)', tipo: 'config', obrigatorio: false, padrao: '^[0-9.]{9,12}$', dica: 'Exigido em várias prefeituras desde 10/2026. Peça ao contador.' },
    ],
    teste: 'Consulta o saldo da conta (não cria cobrança).',
    responsavel: 'Os valores e as tarifas ficam na conta Asaas do escritório. O Asaas não avisa o cliente sozinho: o link vai pelo lembrete que a equipe envia.',
  },
]

/** Confere os campos antes de enviar (o servidor confere de novo). Devolve o primeiro erro ou null. */
/** Só entra na tela o que funciona de verdade: ferramentas que só guardariam a chave ficam de fora. */
export const CONECTORES: Conector[] = TODOS_CONECTORES.filter((c) => !c.leituraPendente)
export const CATEGORIAS = TODAS_CATEGORIAS.filter((cat) => CONECTORES.some((c) => c.categoria === cat.id))

export function validarCampos(c: Conector, valores: Record<string, string>, temSegredo: boolean): string | null {
  for (const f of c.campos ?? []) {
    const v = (valores[f.id] ?? '').trim()
    if (!v) { if (f.obrigatorio && !(f.tipo === 'segredo' && temSegredo)) return `Preencha: ${f.rotulo}.`; continue }
    if (f.tipo === 'segredo' && (v.length < 16 || /\s/.test(v))) return `${f.rotulo}: não parece válida.`
    if (f.padrao && !new RegExp(f.padrao).test(v)) return `${f.rotulo}: formato inválido.`
  }
  return null
}

export const ESTADO_ROTULO: Record<Estado, string> = { disponivel: 'Disponível', incluso: 'Incluso', sob_contrato: 'Sob contrato' }

/** Filtra por texto (nome, resumo e serviços) e categoria. */
export function filtrarConectores(lista: Conector[], busca: string, categoria: Categoria | 'todas'): Conector[] {
  const n = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const q = n(busca.trim())
  return lista.filter((c) => (categoria === 'todas' || c.categoria === categoria)
    && (!q || n([c.nome, c.resumo, ...c.servicos].join(' ')).includes(q)))
}

/** O que o servidor devolve de cada conector configurado (nunca o segredo). */
export type EstadoConector = {
  conector: IdConector
  ativo: boolean
  config: Record<string, string>
  temSegredo: boolean
  final: string | null
  temWebhook: boolean
  ultimoTesteEm: string | null
  ultimoTesteOk: boolean | null
  ultimoTesteMsg: string | null
  ultimaCapturaEm: string | null
  ultimaCapturaMsg: string | null
}
export type AcaoConector = 'testar' | 'capturar' | 'importar_csv'

export function lerEstadoConector(x: Record<string, unknown>): EstadoConector {
  const s = (v: unknown) => (v == null ? null : String(v))
  return {
    conector: x.conector as IdConector, ativo: !!x.ativo, config: (x.config as Record<string, string>) ?? {}, temSegredo: !!x.tem_segredo,
    final: s(x.final), temWebhook: !!x.tem_webhook, ultimoTesteEm: s(x.ultimo_teste_em),
    ultimoTesteOk: x.ultimo_teste_ok == null ? null : !!x.ultimo_teste_ok, ultimoTesteMsg: s(x.ultimo_teste_msg),
    ultimaCapturaEm: s(x.ultima_captura_em), ultimaCapturaMsg: s(x.ultima_captura_msg),
  }
}

/** Situação em uma palavra para o cartão. */
export function situacao(e: EstadoConector | undefined): 'Conectado' | 'Falhou no teste' | 'Configurado' | 'Desligado' | null {
  if (!e) return null
  if (e.ultimoTesteOk === false) return 'Falhou no teste'
  if (e.ativo) return 'Conectado'
  return e.temSegredo || e.temWebhook || Object.keys(e.config).length ? 'Configurado' : 'Desligado'
}
