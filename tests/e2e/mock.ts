import type { Page, Route } from '@playwright/test'

/** Supabase simulado para os testes de tela: só dados fictícios. */
export type Cenario = {
  processo?: Record<string, unknown>
  senha?: string
  papel?: string
  areas?: Array<{ area: string; nome: string; ordem: number }> | 'sem-funcao'
  publicacoes?: Array<Record<string, unknown> & { publicacao: boolean }>
  /** Decisões da fila de triagem (hiadv76); sem a chave, a RPC responde como se o script não tivesse rodado. */
  decisoesPub?: Array<Record<string, unknown>>
  /** hiadv77: sem a lista, a função responde 404 (SQL não aplicado). */
  carteira?: Array<Record<string, unknown>>
  oabs?: string[]
  lancamentos?: Array<Record<string, unknown>>
  /** Resposta de hiadv_fin_cobrancas (Asaas do escritório). Sem ela, o banco responde vazio. */
  finCobrancas?: Record<string, unknown>
  /** hiadv70: categorias, DRE, meses fechados, notas e exportação. Sem eles, o banco responde vazio. */
  finCategorias?: Array<Record<string, unknown>> | 'sem-funcao'
  finDre?: Array<Record<string, unknown>>
  finFechamentos?: Array<Record<string, unknown>>
  finNotas?: Record<string, unknown>
  finExportar?: Array<Record<string, unknown>>
  documento?: Record<string, unknown>
  relatorio?: Record<string, unknown>
  honorarios?: Array<Record<string, unknown>>
  escritorios?: Array<{ id: string; nome: string; atual: boolean }>
  areasPorEscritorio?: Record<string, Array<{ area: string; nome: string; ordem: number }>>
  tarefas?: Array<Record<string, unknown>>
  falharSeuDia?: number // quantas vezes a lista de tarefas responde 500 antes de funcionar
  expirarEm?: string // nome da RPC que responde 401
  busca?: Array<Record<string, unknown>>
  etapas?: Array<Record<string, unknown>>
  casos?: Array<Record<string, unknown>>
  recusarMover?: boolean
  detalhe?: Record<string, unknown>
  /** hiadv51: resposta de caso_linha_do_tempo e de tarefa_tipos_lista */
  linhaDoTempo?: Record<string, unknown>
  tiposTarefa?: Array<Record<string, unknown>>
  /** hiadv87: resposta de casos_quadro_cartao ({ itens, casos }). Sem ela, a função 'não existe' e vale o cartão de sempre. */
  cartaoQuadro?: Record<string, unknown>
  /** hiadv87: linhas de escritorio_cartao. Sem elas, a tabela 'não existe'. */
  cartaoSalvo?: Array<Record<string, unknown>>
  /** hiadv81: resposta de etapas_lista ({ gestor, areas }). Sem ela, a função 'não existe' e vale fluxo_status. */
  etapasLista?: Record<string, unknown>
  /** hiadv62: resposta de tarefa_sequencias_lista */
  sequencias?: Array<Record<string, unknown>>
  camposArea?: Array<Record<string, unknown>>
  recusarCampos?: string
  camposCasos?: Array<{ id: string; campos: Record<string, unknown> }>
  clientes?: Array<Record<string, unknown>>
  /** Resposta do RPC hiadv_clientes_buscar (hiadv28); sem ela o RPC "não existe". */
  clientesBusca?: Array<Record<string, unknown>>
  /** hiadv64: itens de hiadv_lixeira e resposta de hiadv_auditoria; sem lixeira as RPCs "não existem". */
  lixeira?: Array<Record<string, unknown>>
  auditoria?: Record<string, unknown>
  casosArquivados?: Array<Record<string, unknown>>
  casosCliente?: Array<Record<string, unknown>>
  processos?: Array<Record<string, unknown>>
  pericias?: Array<Record<string, unknown>>
  audienciasLista?: Array<Record<string, unknown>>
  biblioteca?: Array<Record<string, unknown>>
  versoesWiki?: Array<Record<string, unknown>>
  integracoes?: Array<Record<string, unknown>>
  conectores?: Array<Record<string, unknown>>
  agentes?: Array<Record<string, unknown>>
  limiteAgentes?: number | null
  leadMensagens?: Array<Record<string, unknown>>
  chatbot?: Record<string, unknown> | null
  mensagensEtapa?: Array<{ etapa: string; texto: string }>
  recusarAgente?: string
  atencao?: Array<Record<string, unknown>>
  regras?: Record<string, unknown>
  duplicados?: Array<Record<string, unknown>>
  carga?: Array<Record<string, unknown>>
  falhas?: Array<Record<string, unknown>>
  /** login da equipe: 'primeiro_acesso' simula quem ainda não criou a senha pessoal */
  loginEquipe?: 'ok' | 'primeiro_acesso' | 'bloqueado' | 'fora'
  pacotes?: Array<Record<string, unknown>>
  leads?: Array<Record<string, unknown>>
  funil?: Record<string, unknown>
  horas?: Array<Record<string, unknown>>
  portal?: Record<string, unknown> | null
  portalAtivo?: boolean
  adesoes?: Array<Record<string, unknown>>
  meusRecursos?: Record<string, unknown> | null
  central?: Array<Record<string, unknown>>
  centralDetalhe?: Record<string, unknown>
  ia?: Record<string, unknown>
  indicacoes?: Array<Record<string, unknown>>
  vagas?: number
  rhVagas?: Record<string, unknown>[]
  rhCandidatos?: Record<string, unknown>[]
  rhPublica?: Record<string, unknown> | null
  rhErroEnvio?: string
  inssLinha?: unknown[]
  inssPainel?: unknown[]
  /** hiadv88: cota do Monitor GERID (undefined = servidor sem o SQL) */
  geridCota?: Record<string, unknown>
  /** hiadv55: menções recebidas (mencoes_minhas) */
  mencoes?: Array<Record<string, unknown>>
  minutas?: Array<Record<string, unknown>>
  rhResposta?: Record<string, unknown> | null
  /** Controladoria de acessos: matriz da pessoa logada (undefined = servidor sem o SQL hiadv26) e a equipe do ADM. */
  permissoes?: Record<string, unknown> | null
  acessosEquipe?: Array<Record<string, unknown>>
  /** hiadv68: resposta de distribuicao_obter e motivos dos atendimentos. */
  distribuicao?: Record<string, unknown>
  leadsDistribuicao?: Array<{ id: string; distribuicao: string }>
  /** Galeria de automações prontas (hiadv72); undefined = servidor sem o SQL. */
  automacoes?: Record<string, unknown>
  simulacao?: Record<string, unknown>
  recusarLigar?: string
  /** Horário de acesso (hiadv65): o que a pessoa logada recebe e a configuração do escritório. undefined = sem o SQL. */
  meuHorario?: Record<string, unknown> | null
  expediente?: Record<string, unknown>
  /** API pública (hiadv73): chaves do escritório. undefined = servidor sem o SQL (a seção some). */
  apiChaves?: Array<Record<string, unknown>>
  apiChamadas?: Array<Record<string, unknown>>
}

function b64url(o: object) {
  return Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
}
const TOKEN = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: 'u1', email: 'ana@silvaprado.exemplo.br', role: 'authenticated', exp: 4102444800 })}.assinatura`
const USER = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'ana@silvaprado.exemplo.br', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }

export async function simularSupabase(page: Page, c: Cenario = {}) {
  const estado = { funcao: [] as Array<Record<string, unknown>>, senhaCriada: false, atual: c.escritorios?.find((e) => e.atual)?.id ?? 'esc-1', falhas: c.falharSeuDia ?? 0, chamadasBusca: 0, movidos: [] as Array<Record<string, unknown>>, salvos: [] as Array<Record<string, unknown>>, tarefasMudadas: [] as Array<Record<string, unknown>>, tarefasCriadas: [] as Array<Record<string, unknown>>, beneficios: [] as Array<Record<string, unknown>>, gates: [] as Array<Record<string, unknown>>, rpcs: [] as Array<{ nome: string; corpo: Record<string, unknown> }>, uploads: [] as string[], lotes: undefined as Array<Record<string, unknown> & { id: string; pode_desfazer: boolean; desfeito_em: string | null }> | undefined }
  const feitas = new Set<string>()
  const pv = { chamados: [] as Record<string, unknown>[], feitos: {} as Record<string, { em: string; por: string }>, cobrancas: [] as Record<string, unknown>[] }
  const json = (r: Route, corpo: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(corpo) })

  await page.route('**/*.supabase.co/**', async (r) => {
    const req = r.request()
    const url = new URL(req.url())
    const p = url.pathname
    if (p.endsWith('/auth/v1/token')) {
      const corpo = req.postDataJSON() as { password?: string }
      if (corpo.password !== (c.senha ?? 'certa')) return json(r, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400)
      return json(r, { access_token: TOKEN, token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'r1', user: USER })
    }
    if (p.endsWith('/functions/v1/Consutar_processos')) {
      const b = (req.postDataJSON() ?? {}) as Record<string, unknown>
      estado.funcao.push(b)
      if (c.loginEquipe === 'fora') return json(r, { erro: 'fora' }, 503)
      if (b.equipeEntrar) {
        if (c.loginEquipe === 'primeiro_acesso' && !estado.senhaCriada) return json(r, { ok: false, motivo: 'primeiro_acesso' })
        if (c.loginEquipe === 'bloqueado') return json(r, { ok: false, motivo: 'bloqueado' })
        return json(r, b.senha === (c.senha ?? 'certa') ? { ok: true } : { ok: false, motivo: 'senha', restam: 4 })
      }
      if (b.equipeNovaSenha) {
        if (b.mestra !== 'mestra-ficticia') return json(r, { ok: false, motivo: 'mestra', restam: 4 })
        estado.senhaCriada = true; c.senha = String(b.nova); return json(r, { ok: true })
      }
      return json(r, { ok: false, motivo: 'indisponivel' })
    }
    if (p.endsWith('/functions/v1/conectores')) {
      const b = (req.postDataJSON() ?? {}) as Record<string, unknown>
      estado.rpcs.push({ nome: 'fn:conectores', corpo: b })
      if (b.acao === 'asaas_cobrar') return json(r, { ok: true, mensagem: 'Boleto e Pix gerados no Asaas.' })
      if (b.acao === 'asaas_cancelar') return json(r, { ok: true, mensagem: 'Boleto cancelado no Asaas.' })
      if (b.acao === 'asaas_nota') return json(r, { ok: true, mensagem: 'Nota agendada no Asaas. O número chega quando a prefeitura autorizar.' })
      if (b.acao === 'asaas_nota_cancelar') return json(r, { ok: true, mensagem: 'Cancelamento pedido. A prefeitura confirma em seguida.' })
      return json(r, b.acao === 'testar' ? { ok: false, mensagem: 'A chave foi recusada pelo provedor.' } : { ok: true, inseridas: 1, sem_processo: 0, duplicadas: 0 })
    }
    if (p.endsWith('/functions/v1/cobranca')) {
      const b = (req.postDataJSON() ?? {}) as Record<string, unknown>
      estado.rpcs.push({ nome: 'fn:cobranca', corpo: b })
      const cb = pv.cobrancas.find((x) => x.id === b.cobranca)
      if (cb) Object.assign(cb, { status: 'emitida', link_fatura: 'https://sandbox.asaas.com/i/teste', linha_digitavel: '23793.38128 60000.000003 00000.000400 1 99990000032879', pix_copia: '00020126pixficticio' })
      return json(r, { ok: true })
    }
    if (p.endsWith('/functions/v1/ia')) {
      const b = (req.postDataJSON() ?? {}) as Record<string, unknown>
      estado.rpcs.push({ nome: 'funcao_ia', corpo: b })
      return json(r, c.ia ?? { ok: true, texto: 'Rascunho de teste.' })
    }
    if (p.endsWith('/auth/v1/user')) return json(r, USER)
    if (p.endsWith('/auth/v1/logout')) return r.fulfill({ status: 204 })
    if (p.includes('/rpc/')) {
      const nome = p.split('/rpc/')[1]
      if (c.expirarEm === nome) return json(r, { code: 'PGRST301', message: 'JWT expired' }, 401)
      if (nome === 'minhas_areas') {
        if (c.areas === 'sem-funcao') return json(r, { code: 'PGRST202', message: 'Could not find the function public.minhas_areas' }, 404)
        return json(r, c.areasPorEscritorio?.[estado.atual] ?? c.areas ?? [{ area: 'trabalhista', nome: 'Trabalhista', ordem: 10 }])
      }
      if (nome === 'rh_vaga_lista') return json(r, c.rhVagas ?? [])
      if (nome === 'hiadv_inss_chave_situacao') return json(r, { ativa: false })
      if (nome === 'hiadv_inss_chave_gerar') { estado.rpcs.push({ nome, corpo: {} }); return json(r, 'f'.repeat(64)) }
      if (nome === 'hiadv_inss_linha') return json(r, c.inssLinha ?? [])
      if (nome === 'hiadv_inss_painel') return json(r, c.inssPainel ?? [])
      if (nome === 'hiadv_gerid_cota') return c.geridCota ? json(r, c.geridCota) : json(r, { code: 'PGRST202', message: 'Could not find the function public.hiadv_gerid_cota' }, 404)
      if (nome === 'mencoes_minhas') return json(r, c.mencoes ?? [])
      if (nome === 'mencao_registrar' || nome === 'mencao_lida' || nome === 'mencoes_lidas_todas') {
        const corpo = (req.postDataJSON() ?? {}) as Record<string, unknown>
        estado.rpcs.push({ nome, corpo })
        if (nome === 'mencao_lida') { const m = c.mencoes?.find((x) => x.id === corpo.p_id); if (m) m.lida_em ??= '2026-12-18T05:00:00Z' }
        return json(r, { ok: true, avisados: nome === 'mencao_registrar' ? 1 : undefined })
      }
      if (nome.startsWith('hiadv_chamado') || nome.startsWith('hiadv_implantacao') || nome.startsWith('hiadv_cobranca') || ['hiadv_contratar', 'hiadv_gerid_contratar', 'hiadv_minhas_cobrancas', 'hiadv_central_cobrancas', 'hiadv_central_posvenda'].includes(nome)) {
        const b = (req.postDataJSON() ?? {}) as Record<string, unknown>
        estado.rpcs.push({ nome, corpo: b })
        const agora = new Date().toISOString()
        if (nome === 'hiadv_chamados_lista') return json(r, pv.chamados)
        if (nome === 'hiadv_chamado_abrir') { pv.chamados.unshift({ id: `ch-${pv.chamados.length + 1}`, escritorio: 'esc-1', escritorio_nome: 'Escritório Teste', assunto: b.p_assunto, categoria: b.p_categoria, status: 'aberto', aberto_por: 'gestor@exemplo.br', criado_em: agora, prazo_resposta: new Date(Date.now() + 6 * 3600e3).toISOString(), mensagens: [{ autor: 'gestor@exemplo.br', hiadv: false, texto: b.p_texto, em: agora }] }); return json(r, { ok: true }) }
        if (nome === 'hiadv_chamado_responder') { const ch = pv.chamados.find((x) => x.id === b.p_id) as { mensagens: unknown[]; status: string } | undefined; ch?.mensagens.push({ autor: 'deividy@hiadv', hiadv: true, texto: b.p_texto, em: agora }); if (ch) ch.status = 'respondido'; return json(r, { ok: true }) }
        if (nome === 'hiadv_chamado_resolver') { const ch = pv.chamados.find((x) => x.id === b.p_id) as { status: string } | undefined; if (ch) ch.status = 'resolvido'; return json(r, { ok: true }) }
        if (nome === 'hiadv_implantacao_ver') return json(r, { ok: true, feitos: pv.feitos, agenda: null })
        if (nome === 'hiadv_implantacao_marcar') { if (b.p_feito) pv.feitos[String(b.p_item)] = { em: agora, por: 'gestor@exemplo.br' }; else delete pv.feitos[String(b.p_item)]; return json(r, { ok: true }) }
        if (nome === 'hiadv_cobranca_dados_ver') return json(r, null)
        if (nome === 'hiadv_contratar') { const id = `cb-${pv.cobrancas.length + 1}`; pv.cobrancas.unshift({ id, escritorio: 'esc-1', descricao: 'HiAdv Sênior · mensalidade de 12/2026', valor: 328.79, vencimento: '2026-12-10', status: 'rascunho' }); return json(r, { ok: true, cobranca: id, vencimento: '2026-12-10', valor: 328.79 }) }
        if (nome === 'hiadv_gerid_contratar') {
          const corpo = (req.postDataJSON() ?? {}) as { p_faixa?: number }
          estado.rpcs.push({ nome, corpo })
          if (c.geridCota) { c.geridCota.faixa = corpo.p_faixa; c.geridCota.cota = Number(c.geridCota.base) + Number(corpo.p_faixa) }
          const id = `cb-${pv.cobrancas.length + 1}`
          pv.cobrancas.unshift({ id, escritorio: 'esc-1', descricao: 'HiAdv Monitor GERID +100 protocolos · 12/2026', valor: 29.9, vencimento: '2026-12-28', status: 'rascunho' })
          return json(r, { ok: true, cobranca: id, vencimento: '2026-12-28', valor: 29.9 })
        }
        if (nome === 'hiadv_minhas_cobrancas') return json(r, pv.cobrancas)
        if (nome === 'hiadv_central_cobrancas') return json(r, pv.cobrancas.map((x) => ({ cobranca: x, escritorio_nome: 'Escritório Teste' })))
        if (nome === 'hiadv_cobranca_config') return json(r, c.papel === 'code' ? { ambiente: 'sandbox', tem_chave: false, tem_webhook: false } : null)
        if (nome === 'hiadv_central_posvenda') return json(r, [{ id: 'esc-1', nome: 'Escritório Teste', plano: 'senior', situacao: 'teste', teste_ate: '2026-12-31', pago_ate: null, implantacao_feitos: Object.keys(pv.feitos).length, implantacao_inicio: null, implantacao_concluida: null, chamados_abertos: pv.chamados.filter((x) => (x as { status: string }).status === 'aberto').length, chamados_atrasados: 0, cobranca_aberta: pv.cobrancas[0] ?? null, tem_dados_cobranca: true, ultimo_acesso: agora }])
        return json(r, { ok: true })
      }
      if (nome === 'hiadv_minutas') return json(r, (c.minutas ?? []).filter((m) => m.status !== 'descartada'))
      if (nome === 'hiadv_minuta_salvar' || nome === 'hiadv_minuta_aprovar' || nome === 'hiadv_minuta_protocolo_manual' || nome === 'hiadv_minuta_descartar') {
        const corpo = (req.postDataJSON() ?? {}) as Record<string, string>
        estado.rpcs.push({ nome, corpo })
        const m = (c.minutas ?? []).find((x) => x.id === corpo.p_id)
        if (m && nome === 'hiadv_minuta_salvar') { m.texto = corpo.p_texto; m.status = 'rascunho' }
        if (m && nome === 'hiadv_minuta_aprovar') m.status = 'aprovada'
        if (m && nome === 'hiadv_minuta_protocolo_manual') { m.status = 'protocolada'; m.protocolo_numero = corpo.p_numero }
        if (m && nome === 'hiadv_minuta_descartar') m.status = 'descartada'
        return json(r, { ok: true })
      }
      if (nome === 'hiadv_minuta_protocolo') return json(r, { ok: false, erro: 'Conecte a automação de protocolo em Integrações, ou protocole à mão.' })
      if (nome === 'hiadv_inss_vincular') { estado.rpcs.push({ nome, corpo: {} }); return json(r, { ok: true }) }
      if (nome === 'rh_vaga_salvar') { estado.rpcs.push({ nome, corpo: (req.postDataJSON() ?? {}) as Record<string, unknown> }); return json(r, { ok: true, id: 'vg-nova' }) }
      if (nome === 'rh_vaga_status' || nome === 'rh_candidatura_atualizar' || nome === 'rh_candidatura_apagar') { estado.rpcs.push({ nome, corpo: (req.postDataJSON() ?? {}) as Record<string, unknown> }); return json(r, { ok: true }) }
      if (nome === 'rh_candidaturas_da_vaga') return json(r, c.rhCandidatos ?? [])
      if (nome === 'rh_entrevista_salvar' || nome === 'rh_proposta_salvar' || nome === 'rh_resposta_enviar') { estado.rpcs.push({ nome, corpo: (req.postDataJSON() ?? {}) as Record<string, unknown> }); return json(r, { ok: true }) }
      if (nome === 'rh_resposta_ver') return json(r, c.rhResposta ?? null)
      if (nome === 'rh_vaga_publica') return json(r, c.rhPublica ?? null)
      if (nome === 'rh_candidatura_enviar') { estado.rpcs.push({ nome, corpo: (req.postDataJSON() ?? {}) as Record<string, unknown> }); return json(r, c.rhErroEnvio ? { ok: false, erro: c.rhErroEnvio } : { ok: true }) }
      if (nome === 'hiadv_sou_code') return json(r, (c.papel ?? 'master') === 'code')
      if (nome === 'hiadv_escritorios_disponiveis') return json(r, (c.escritorios ?? []).map((e) => ({ ...e, atual: e.id === estado.atual })))
      if (nome === 'hiadv_trocar_escritorio') { estado.atual = (req.postDataJSON() as { p_escritorio: string }).p_escritorio; return json(r, { ok: true }) }
      // hiadv28 (auditoria B): sem c.clientesBusca, simula o SQL ainda não aplicado (o app cai no select antigo).
      if (nome === 'hiadv_clientes_buscar') {
        if (!c.clientesBusca) return json(r, { code: 'PGRST202', message: 'Could not find the function public.hiadv_clientes_buscar' }, 404)
        estado.rpcs.push({ nome, corpo: (req.postDataJSON() ?? {}) as Record<string, unknown> }); return json(r, c.clientesBusca)
      }
      if (['tarefa_editar', 'hiadv_tarefa_arquivar', 'hiadv_cliente_arquivar', 'hiadv_caso_arquivar', 'hiadv_cliente_editar', 'hiadv_horas_editar', 'hiadv_cliente_codigo'].includes(nome)) {
        estado.rpcs.push({ nome, corpo: (req.postDataJSON() ?? {}) as Record<string, unknown> }); return json(r, { ok: true })
      }
      if (nome === 'busca_geral') { estado.chamadasBusca++; return json(r, c.busca ?? []) }
      if (nome === 'pericias_lista') return json(r, c.pericias ?? [])
      if (nome === 'audiencias_lista') return json(r, c.audienciasLista ?? [])
      if (nome === 'casos_quadro') return json(r, c.casos ?? [])
      if (nome === 'caso_status') {
        if (c.recusarMover) return json(r, { code: 'P0001', message: 'Só o jurídico move nesta etapa.' }, 400)
        estado.movidos.push(req.postDataJSON() as Record<string, unknown>); return json(r, { ok: true })
      }
      if (nome === 'tarefa_atualizar') {
        const v = req.postDataJSON() as { p_id: string; p_status: string }
        estado.tarefasMudadas.push(v); if (v.p_status === 'feita') feitas.add(v.p_id); else feitas.delete(v.p_id)
        return json(r, { ok: true })
      }
      if (nome === 'tarefa_criar') { estado.tarefasCriadas.push(req.postDataJSON() as Record<string, unknown>); return json(r, { id: 'novo' }) }
      const registrar = () => { const corpo = (req.postDataJSON() ?? {}) as Record<string, unknown>; estado.rpcs.push({ nome, corpo }); return corpo }
      if (nome === 'caso_relato_salvar') { registrar(); return json(r, { ok: true, alterado: true }) }
      if (nome === 'caso_protocolar') { registrar(); return json(r, { ok: true }) }
      if (nome === 'caso_exigencia') { const b = registrar(); return json(r, { ok: true, tarefa: 't-ex', interno: '2026-11-27', fatal: b.p_prazo_fatal, status: null }) }
      if (nome === 'caso_mudar_via') { registrar(); return json(r, { ok: true, id: 'k1-novo' }) }
      if (nome === 'biblioteca_salvar') { registrar(); return json(r, { ok: true, id: 'novo' }) }
      if (nome === 'biblioteca_retirar') { registrar(); return json(r, { ok: true }) }
      if (nome === 'wiki_organizar' || nome === 'wiki_restaurar') { registrar(); return json(r, { ok: true }) }
      if (nome === 'wiki_versoes') { registrar(); return json(r, c.versoesWiki ?? []) }
      if (nome === 'integracoes_listar') return json(r, c.integracoes ?? [])
      if (nome === 'conectores_listar') return json(r, c.conectores ?? [])
      if (nome === 'conector_salvar' || nome === 'conector_ativar' || nome === 'conector_remover') {
        const b = registrar()
        if (nome === 'conector_salvar') { const atual = (c.conectores ??= []).find((x) => x.conector === b.p_conector); const novo = { conector: b.p_conector, ativo: false, config: b.p_config, tem_segredo: !!b.p_segredo || !!atual?.tem_segredo, final: b.p_segredo ? String(b.p_segredo).slice(-4) : atual?.final ?? null }; if (atual) Object.assign(atual, novo); else c.conectores!.push(novo) }
        if (nome === 'conector_ativar') { const a = (c.conectores ?? []).find((x) => x.conector === b.p_conector); if (a) a.ativo = b.p_ativo }
        if (nome === 'conector_remover') c.conectores = (c.conectores ?? []).filter((x) => x.conector !== b.p_conector)
        return json(r, { ok: true })
      }
      if (nome === 'conector_webhook_gerar') { registrar(); return json(r, { ok: true, token: 'f'.repeat(48) }) }
      if (nome === 'integracao_salvar') { registrar(); return json(r, { ok: true }) }
      if (nome === 'integracao_chave_salvar') { const b = registrar(); return json(r, { ok: true, chave_final: String(b.p_chave).slice(-4) }) }
      if (nome === 'integracao_chave_remover') { registrar(); return json(r, { ok: true }) }
      if (nome === 'agentes_listar') return json(r, c.agentes ?? [])
      if (nome === 'hiadv_agentes_por_etapa') return json(r, c.limiteAgentes ?? null)
      if (nome === 'hiadv_mensagens_etapa') return json(r, c.mensagensEtapa ?? [])
      if (nome === 'hiadv_mensagem_etapa_salvar') { registrar(); return json(r, { ok: true }) }
      if (nome === 'hiadv_chatbot_roteiro') return json(r, c.chatbot ?? null)
      if (nome === 'hiadv_chatbot_ativar') { const b = registrar() as { p_ativo: boolean }; if (c.chatbot) c.chatbot = { ...c.chatbot, ativo: b.p_ativo }; return json(r, { ok: true }) }
      if (nome === 'hiadv_chatbot_salvar') { const b = registrar() as { p_roteiro: Record<string, unknown> }; c.chatbot = b.p_roteiro; return json(r, { ok: true }) }
      if (nome === 'hiadv_lead_mensagens') return json(r, c.leadMensagens ?? [])
      if (nome === 'hiadv_leads_importar') {
        const b = registrar() as { p_linhas: Array<Record<string, unknown>> }
        const lista = c.leads ?? (c.leads = [])
        for (const l of b.p_linhas) lista.unshift({ id: `ld-imp-${lista.length + 1}`, ...l, origem: l.origem || 'Planilha', etapa: 'novo', criado_em: '2026-11-21T12:00:00Z' })
        return json(r, { ok: true, importados: b.p_linhas.length, duplicados: 0, erros: [] })
      }
      if (nome === 'atencao_listar') return json(r, c.atencao ?? [])
      if (nome === 'pacotes_listar') return json(r, c.pacotes ?? [])
      if (nome === 'pacote_adicionar') { registrar(); return json(r, { ok: true, adicionados: 14 }) }
      if (nome === 'duplicidades_listar') return json(r, c.duplicados ?? [])
      if (nome === 'duplicidade_ignorar') { registrar(); return json(r, { ok: true }) }
      if (nome === 'carga_equipe') return json(r, c.carga ?? [])
      if (nome === 'falhas_listar') return json(r, c.falhas ?? [])
      if (nome === 'falha_resolver') { registrar(); return json(r, { ok: true }) }
      if (nome === 'preparo_criar') { registrar(); return json(r, { ok: true, ja: false, tarefa: 't-prep', prazo: '2026-11-23' }) }
      if (nome === 'regras_obter') return json(r, c.regras ?? { parado_dias: 10, preparo_dias: 5, fatal_alerta_dias: 2, parado_ignorar: [] })
      if (nome === 'regras_salvar') { const b = registrar(); return json(r, (b as { p: object }).p) }
      if (nome === 'agente_configurar') { registrar(); return json(r, c.recusarAgente ? { ok: false, erro: c.recusarAgente } : { ok: true }) }
      if (nome === 'caso_beneficio_salvar') { const v = req.postDataJSON() as { p: object }; estado.beneficios.push(v); return json(r, { ok: true, alterados: Object.keys(v.p).length }) }
      if (nome === 'caso_gate') { estado.gates.push(req.postDataJSON() as Record<string, unknown>); return json(r, { ok: true }) }
      if (nome === 'hiadv_relatorio') { registrar(); return json(r, c.relatorio ?? null) }
      if (nome === 'hiadv_documento_dados') { registrar(); return json(r, c.documento ?? { cliente: { nome: 'Bruno Teixeira', cpf: '52998224725' }, caso: null, escritorio: { nome: 'Silva & Prado', cidade: 'Joinville/SC', oabs: [] }, advogado: { nome: 'Ana Prado', oab: 'OAB/SC 00.101' } }) }
      if (nome === 'hiadv_cliente_dados_salvar') { registrar(); return json(r, { ok: true }) }
      if (nome === 'hiadv_fin_lista') { registrar(); return json(r, c.lancamentos ?? []) }
      if (nome === 'hiadv_fin_cobrancas') { registrar(); return json(r, c.finCobrancas ?? null) }
      if (nome === 'hiadv_fin_categorias') return c.finCategorias === 'sem-funcao' ? json(r, { code: 'PGRST202', message: 'Could not find the function public.hiadv_fin_categorias' }, 404) : json(r, c.finCategorias ?? [])
      if (nome === 'hiadv_fin_dre') { registrar(); return json(r, c.finDre ?? []) }
      if (nome === 'hiadv_fin_fechamentos') return json(r, c.finFechamentos ?? [])
      if (nome === 'hiadv_fin_notas') return json(r, c.finNotas ?? null)
      if (nome === 'hiadv_fin_exportar') { registrar(); return json(r, c.finExportar ?? []) }
      if (nome === 'hiadv_fin_fechar_previa') { registrar(); return json(r, { recebido: 1500, pago: 920, pendentes: 1, fechado: false, pode: true }) }
      if (nome === 'hiadv_fin_fechar' || nome === 'hiadv_fin_reabrir' || nome === 'hiadv_fin_categoria_salvar') { registrar(); return json(r, { ok: true }) }
      if (nome === 'hiadv_fin_baixar' || nome === 'hiadv_fin_lancar' || nome === 'hiadv_honorario_criar') { registrar(); return json(r, { ok: true, id: 'novo' }) }
      if (nome === 'hiadv_honorario_exito') { const b = registrar() as { p_valor_recebido: number }; return json(r, { ok: true, valor: Math.round(b.p_valor_recebido * 30) / 100 }) }
      if (nome === 'hiadv_honorarios_cliente') { registrar(); return json(r, c.honorarios ?? []) }
      if (nome === 'hiadv_processo') { registrar(); return c.processo ? json(r, c.processo) : r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: 'Processo não encontrado.' }) }) }
      if (nome === 'hiadv_publicacoes') { const b = registrar() as { p_so_publicacoes: boolean }; return json(r, (c.publicacoes ?? []).filter((x) => !b.p_so_publicacoes || x.publicacao)) }
      if (nome === 'hiadv_carteira_processos') { registrar(); return c.carteira ? json(r, c.carteira) : r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.hiadv_carteira_processos without parameters in the schema cache' }) }) }
      if (nome === 'hiadv_publicacoes_decisoes') { registrar(); return c.decisoesPub ? json(r, c.decisoesPub) : r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'function not found' }) }) }
      if (nome === 'hiadv_publicacao_decidir') {
        const b = registrar() as { p_id: number; p_decisao: string | null; p_motivo: string | null }
        c.decisoesPub = (c.decisoesPub ?? []).filter((d) => d.id !== b.p_id)
        if (b.p_decisao) c.decisoesPub.push({ id: b.p_id, decisao: b.p_decisao, motivo: b.p_motivo, decidido_por: 'ana@silvaprado.exemplo.br', decidido_por_nome: 'Ana Prado', decidido_em: new Date().toISOString() })
        return json(r, { ok: true })
      }
      if (nome === 'hiadv_oabs') return json(r, { oabs: c.oabs ?? [], da_equipe: [] })
      if (nome === 'hiadv_oabs_salvar') { const b = registrar() as { p_oabs: string[] }; c.oabs = b.p_oabs; return json(r, { ok: true, oabs: b.p_oabs }) }
      if (nome === 'hiadv_prazo') { registrar(); return json(r, { ok: true, publicacao: '2026-11-23', fim: '2026-12-15', cobertura_ate: '2028-01-20', pulados: [{ dia: '2026-12-08', nome: 'Dia da Justiça' }] }) }
      if (nome === 'area_ativar') {
        const b = registrar() as { p_area: string; p_ativa: boolean }
        const lista = (c.areas && c.areas !== 'sem-funcao' ? c.areas : (c.areas = [{ area: 'trabalhista', nome: 'Trabalhista', ordem: 10 }])) as Array<{ area: string; nome: string; ordem: number }>
        const i = lista.findIndex((a) => a.area === b.p_area)
        const nomes: Record<string, string> = { civel: 'Cível', bancario: 'Bancário', penal: 'Penal', trabalhista: 'Trabalhista' }
        if (b.p_ativa && i < 0) lista.push({ area: b.p_area, nome: nomes[b.p_area] ?? b.p_area, ordem: 99 })
        if (!b.p_ativa && i >= 0) lista.splice(i, 1)
        return json(r, { ok: true })
      }
      if (nome === 'hiadv_cliente_criar') { const b = registrar() as { p: { cpf?: string } }; return json(r, { ok: true, id: b.p.cpf === '529.982.247-25' ? 'c1' : 'c-novo', ja: b.p.cpf === '529.982.247-25' }) }
      if (nome === 'hiadv_caso_criar') { registrar(); return json(r, { ok: true, id: 'k-novo' }) }
      if (nome === 'hiadv_migracao_importar') {
        const b = registrar() as { p_tipo: string; p_itens: Array<Record<string, string>>; p_simular: boolean }
        const linhas = b.p_itens.map((x) => ({ linha: Number(x.linha), nome: x.nome ?? x.titulo ?? '', resultado: x.erro ? 'erro' : 'novo', motivo: x.erro ?? null }))
        const erros = linhas.filter((l) => l.resultado === 'erro').length
        const lote = b.p_simular || erros === linhas.length ? null : `lote-${(estado.lotes ??= []).length + 1}`
        if (lote) estado.lotes!.unshift({ id: lote, tipo: b.p_tipo, quem: 'ana@silvaprado.exemplo.br', criado_em: '2026-12-18T12:00:00Z', desfeito_em: null, criados: linhas.length - erros, pode_desfazer: true })
        return json(r, { ok: true, simulado: b.p_simular, novos: linhas.length - erros, existentes: 0, erros, linhas, lote })
      }
      if (nome === 'hiadv_migracao_lotes') return json(r, estado.lotes ?? [])
      if (nome === 'hiadv_migracao_desfazer') {
        const b = registrar() as { p_lote: string }
        const l = (estado.lotes ?? []).find((x) => x.id === b.p_lote); if (l) { l.pode_desfazer = false; l.desfeito_em = '2026-12-18T12:05:00Z' }
        return json(r, { ok: true })
      }
      if (nome === 'hiadv_clientes_importar') {
        const b = registrar() as { p_itens: Array<{ nome: string }>; p_simular: boolean }
        const linhas = b.p_itens.map((x, i) => ({ linha: i + 1, nome: x.nome, resultado: x.nome.length < 2 ? 'erro' : 'novo', motivo: x.nome.length < 2 ? 'Nome em branco ou curto demais.' : null }))
        const erros = linhas.filter((l) => l.resultado === 'erro').length
        return json(r, { ok: true, simulado: b.p_simular, novos: linhas.length - erros, existentes: 0, erros, linhas })
      }
      if (nome === 'hiadv_leads') return json(r, c.leads ?? [])
      if (nome === 'hiadv_leads_distribuicao') return json(r, c.leadsDistribuicao ?? [])
      if (nome === 'distribuicao_obter') return json(r, { ok: true, ...(c.distribuicao ?? {}) })
      if (nome === 'distribuicao_salvar') { const b = registrar() as { p: Record<string, unknown> }; return json(r, { ok: true, ...(c.distribuicao ?? {}), configurado: true, modo: b.p.modo, retorno_dias: b.p.retorno_dias, expediente: b.p.expediente, agora: { email: 'ana@silvaprado.exemplo.br', motivo: b.p.modo } }) }
      if (nome === 'hiadv_funil_indicadores') {
        const pedido = (req.postDataJSON() ?? {}) as Record<string, unknown>
        return json(r, { ok: true, dias: pedido.p_dias, desde: null, etapas: [], geral: { entraram: 0, contratou: 0, perdido: 0, mediana_dias_cliente: null }, ...(c.funil ?? {}) })
      }
      if (nome === 'hiadv_lead_salvar') {
        const b = registrar() as { p_id: string | null; p: Record<string, unknown> }
        const lista = c.leads ?? (c.leads = [])
        if (b.p_id) Object.assign(lista.find((x) => x.id === b.p_id) ?? {}, b.p)
        else lista.unshift({ id: `ld-${lista.length + 1}`, ...b.p, telefone: String(b.p.telefone ?? '').replace(/\D/g, '') || null, etapa: 'novo', criado_em: '2026-11-21T12:00:00Z' })
        return json(r, { ok: true, id: b.p_id ?? 'ld-novo' })
      }
      if (nome === 'hiadv_lead_etapa') {
        const b = registrar() as { p_id: string; p_etapa: string; p_motivo: string | null }
        const l = (c.leads ?? []).find((x) => x.id === b.p_id); if (l) { l.etapa = b.p_etapa; l.motivo_perda = b.p_motivo }
        return json(r, { ok: true })
      }
      if (nome === 'hiadv_lead_converter') {
        const b = registrar() as { p_id: string }
        const l = (c.leads ?? []).find((x) => x.id === b.p_id); if (l) l.etapa = 'contratou'
        return json(r, { ok: true, cliente: 'c1', caso: 'k-novo' })
      }
      if (nome === 'hiadv_horas_cliente') return json(r, c.horas ?? [])
      if (nome === 'hiadv_horas_lancar') {
        const b = registrar() as { p: { minutos: number; descricao: string; dia: string } }
        ;(c.horas ?? (c.horas = [])).unshift({ id: `h${(c.horas ?? []).length + 1}`, email: 'ana@silvaprado.exemplo.br', nome: 'Ana Prado', descricao: b.p.descricao || null, dia: b.p.dia, minutos: b.p.minutos, minha: true })
        return json(r, { ok: true, id: 'h-novo' })
      }
      if (nome === 'hiadv_horas_remover') { const b = registrar() as { p_id: string }; c.horas = (c.horas ?? []).filter((h) => h.id !== b.p_id); return json(r, { ok: true }) }
      if (nome === 'hiadv_portal_gerar') { registrar(); c.portalAtivo = true; return json(r, { ok: true, token: 'f'.repeat(64), expira_em: '2027-02-19T12:00:00Z' }) }
      if (nome === 'hiadv_portal_situacao') return json(r, c.portalAtivo ? { ativo: true, expira_em: '2027-02-19T12:00:00Z', acessos: 2, ultimo_acesso: null } : { ativo: false })
      if (nome === 'hiadv_portal_revogar') { registrar(); c.portalAtivo = false; return json(r, { ok: true }) }
      if (nome === 'hiadv_portal') { const b = registrar() as { p_token: string }; return json(r, c.portal && b.p_token === 'f'.repeat(64) ? { ok: true, ...c.portal } : { ok: false }) }
      if (nome === 'hiadv_escritorio_contato') return json(r, { nome: 'Silva & Prado Advocacia', cidade: 'Joinville', whatsapp: '4733330000' })
      if (nome === 'hiadv_escritorio_contato_salvar') { registrar(); return json(r, { ok: true }) }
      if (nome === 'hiadv_agenda_link_existe') return json(r, false)
      if (nome === 'agenda_compromisso_criar') { registrar(); return json(r, { ok: true, id: 'novo' }) }
      if (nome === 'hiadv_agenda_link_gerar') { registrar(); return json(r, { ok: true, token: 'e'.repeat(64) }) }
      if (nome === 'hiadv_adesao_vagas') return json(r, c.vagas ?? 20)
      if (nome === 'hiadv_adesao_enviar') { const b = registrar() as { p: { plano: string; consentimento: boolean } }; return json(r, b.p.consentimento ? { ok: true, id: 'ad-1', lista: b.p.plano === 'supremo' || b.p.plano === 'senior' } : { ok: false, erro: 'Marque que concorda com o uso dos dados para o contato.' }) }
      if (nome === 'hiadv_indicacao_link') return json(r, { ok: true, codigo: 'ANA7K2Q' })
      if (nome === 'hiadv_indicacoes') return json(r, c.indicacoes ?? [])
      if (nome === 'hiadv_adesoes') return json(r, c.adesoes ?? [])
      if (nome === 'hiadv_ia_uso_mes') return json(r, { usados: 2, limite: 300 })
      if (nome === 'hiadv_exportar') { const b = (req.postDataJSON() ?? {}) as { p_tabela?: string; p_pagina?: number }; estado.rpcs.push({ nome, corpo: b as Record<string, unknown> }); return json(r, { linhas: b.p_tabela === 'clientes' && !b.p_pagina ? [{ id: 'c1', nome: 'Bruno Teixeira' }] : [], tamanho: 2000 }) }
      if (nome === 'ia_avaliar' || nome === 'ia_orientacao_salvar' || nome === 'ia_orientacao_ativa' || nome === 'ia_feedback_recusar') { estado.rpcs.push({ nome, corpo: (req.postDataJSON() ?? {}) as Record<string, unknown> }); return json(r, { ok: true, id: 9 }) }
      if (nome === 'ia_aprendizado') return json(r, { pendentes: [{ id: 5, quem: 'ana@exemplo.com', acao: 'quesitos', pedido: 'Quesitos de joelho', comoQueria: 'Numere os quesitos no formato 1 -, 2 - e use no máximo 15.', em: '2026-11-25T14:00:00Z' }], orientacoes: [], resumo: { uteis: 3, naoUteis: 1 } })
      if (nome === 'hiadv_config_google') return json(r, { client_id: null, api_key: null, app_id: null, drive_ligado: false })
      if (nome === 'hiadv_minhas_permissoes') return json(r, c.permissoes === undefined ? null : { ativo: true, permissoes: c.permissoes })
      if (nome === 'hiadv_acessos_equipe') { registrar(); return json(r, c.acessosEquipe ?? []) }
      if (nome === 'api_chaves_listar') return c.apiChaves === undefined ? json(r, { code: 'PGRST202', message: 'Could not find the function public.api_chaves_listar' }, 404) : json(r, c.apiChaves)
      if (nome === 'api_registro_listar') return json(r, c.apiChamadas ?? [])
      if (nome === 'api_chave_criar') {
        const b = registrar()
        const chave = 'hiadv_live_' + 'a1'.repeat(24)
        c.apiChaves?.unshift({ id: `k${(c.apiChaves?.length ?? 0) + 1}`, nome: b.p_nome, prefixo: chave.slice(0, 15), escopos: b.p_escopos, criado_por: 'gestor@exemplo.br', criado_em: new Date().toISOString(), expira_em: null, revogada_em: null, ultimo_uso_em: null, chamadas_30d: 0 })
        return json(r, { ok: true, id: 'k-novo', chave })
      }
      if (nome === 'api_chave_revogar') {
        const b = registrar()
        const k = c.apiChaves?.find((x) => x.id === b.p_id); if (k) k.revogada_em = new Date().toISOString()
        return json(r, { ok: true })
      }
      if (nome === 'hiadv_meu_horario') return json(r, c.meuHorario ?? null)
      if (nome === 'hiadv_expediente_ver') return json(r, c.expediente ?? { expediente: { ligado: false, dias: [1, 2, 3, 4, 5], inicio: '08:00', fim: '18:00', fuso: 'America/Sao_Paulo' }, livres: [] })
      if (nome === 'hiadv_expediente_salvar' || nome === 'hiadv_acesso_livre_horario') { registrar(); return json(r, { ok: true }) }
      if (nome === 'hiadv_acesso_salvar' || nome === 'hiadv_acesso_convidar' || nome === 'hiadv_acesso_ativo') { registrar(); return json(r, { ok: true }) }
      if (nome === 'hiadv_meus_recursos') return json(r, c.meusRecursos ?? null)
      if (nome === 'hiadv_central_escritorios') return json(r, c.central ?? [])
      if (nome === 'hiadv_central_escritorio') return json(r, c.centralDetalhe ?? { ajustes: [], recursos: [], pessoas: [], historico: [] })
      if (nome === 'hiadv_central_assinatura' || nome === 'hiadv_central_ajuste' || nome === 'hiadv_pessoa_ajuste') { registrar(); return json(r, { ok: true }) }
      if (nome === 'hiadv_central_painel') return json(r, { inicio: '2026-11-01', fim: '2026-11-30', recebido: 397.5, previsto: 595.4, em_atraso: 0, dias: Array.from({ length: 30 }, (_, i) => ({ dia: i + 1, recebido: i === 4 ? 397.5 : 0, previsto: 0 })) })
      if (nome === 'hiadv_central_pagamentos') return json(r, [])
      if (nome === 'hiadv_central_pagamento') { registrar(); return json(r, { ok: true, proximo_vencimento: '2026-12-20' }) }
      if (nome === 'hiadv_central_motivo') { registrar(); return json(r, null) }
      if (nome === 'hiadv_central_novo') { registrar(); return json(r, { ok: true, id: 'esc-novo' }) }
      if (nome === 'hiadv_adesao_atualizar' || nome === 'hiadv_adesao_plano') { registrar(); return json(r, { ok: true }) }
      if (nome === 'caso_detalhe') return json(r, c.detalhe ?? null)
      if (nome === 'caso_linha_do_tempo') return json(r, c.linhaDoTempo ?? null)
      if (nome === 'hiadv_caso_contrato_fechar') { estado.rpcs.push({ nome, corpo: (req.postDataJSON() ?? {}) as Record<string, unknown> }); return json(r, { ok: true, mudou: true }) }
      if (nome === 'tarefa_tipos_lista') return json(r, c.tiposTarefa ?? null)
      if (nome === 'etapas_lista') return c.etapasLista ? json(r, c.etapasLista) : json(r, { code: 'PGRST202', message: 'Could not find the function public.etapas_lista' }, 404)
      if (nome === 'etapa_salvar') { estado.rpcs.push({ nome, corpo: (req.postDataJSON() ?? {}) as Record<string, unknown> }); return json(r, { ok: true, status: 'nova' }) }
      if (nome === 'casos_quadro_cartao') return c.cartaoQuadro ? json(r, c.cartaoQuadro) : json(r, { code: 'PGRST202', message: 'Could not find the function public.casos_quadro_cartao' }, 404)
      if (nome === 'cartao_salvar') { estado.rpcs.push({ nome, corpo: (req.postDataJSON() ?? {}) as Record<string, unknown> }); return json(r, { ok: true }) }
      if (nome === 'etapas_ordenar' || nome === 'etapa_ocultar' || nome === 'etapa_excluir') { estado.rpcs.push({ nome, corpo: (req.postDataJSON() ?? {}) as Record<string, unknown> }); return json(r, { ok: true }) }
      if (nome === 'tarefa_sequencias_lista') return json(r, c.sequencias ?? null)
      if (nome === 'tarefa_sequencia_salvar') { estado.rpcs.push({ nome, corpo: (req.postDataJSON() ?? {}) as Record<string, unknown> }); return json(r, { ok: true, id: 'sq-novo' }) }
      if (nome === 'caso_aplicar_sequencia') {
        const corpo = (req.postDataJSON() ?? {}) as { p_passos?: unknown[] }
        estado.rpcs.push({ nome, corpo: corpo as Record<string, unknown> })
        return json(r, { ok: true, criadas: corpo.p_passos?.length ?? 0, repetidas: 0 })
      }
      if (nome === 'tarefa_definir_tipo' || nome === 'tarefa_vincular_caso' || nome === 'tarefa_tipo_salvar') { estado.rpcs.push({ nome, corpo: (req.postDataJSON() ?? {}) as Record<string, unknown> }); return json(r, { ok: true }) }
      if (nome === 'automacoes_listar') return c.automacoes ? json(r, c.automacoes) : json(r, { code: 'PGRST202', message: 'Could not find the function public.automacoes_listar' }, 404)
      if (nome === 'automacao_simular') { estado.rpcs.push({ nome, corpo: (req.postDataJSON() ?? {}) as Record<string, unknown> }); return json(r, c.simulacao ?? { ok: true, total: 0, itens: [], parametros: {} }) }
      if (nome === 'automacao_salvar') { estado.rpcs.push({ nome, corpo: (req.postDataJSON() ?? {}) as Record<string, unknown> }); return json(r, c.recusarLigar ? { ok: false, erro: c.recusarLigar } : { ok: true }) }
      if (nome === 'automacoes_rodar') { estado.rpcs.push({ nome, corpo: (req.postDataJSON() ?? {}) as Record<string, unknown> }); return json(r, { ok: true, criou: 0 }) }
      if (nome === 'hiadv_lixeira' || nome === 'hiadv_lixeira_restaurar' || nome === 'hiadv_auditoria') {
        if (!c.lixeira) return json(r, { code: 'PGRST202', message: `Could not find the function public.${nome}` }, 404)
        const corpo = registrar()
        if (nome === 'hiadv_lixeira') return json(r, c.lixeira)
        if (nome === 'hiadv_lixeira_restaurar') { c.lixeira = c.lixeira.filter((i) => !(i.tipo === corpo.p_tipo && i.id === corpo.p_id)); return json(r, { ok: true }) }
        return json(r, c.auditoria ?? { ok: true, itens: [], pessoas: [], tipos: [] })
      }
      if (nome === 'caso_campos_salvar') {
        const corpo = req.postDataJSON() as Record<string, unknown>
        if (c.recusarCampos) return json(r, { ok: false, erro: c.recusarCampos })
        estado.salvos.push(corpo); return json(r, { ok: true, alterados: Object.keys(corpo.p_campos as object).length })
      }
      return json(r, null)
    }
    if (p.endsWith('/rest/v1/equipe') && !(req.headers()['accept'] ?? '').includes('vnd.pgrst.object') && url.searchParams.get('select')?.includes('email')) {
      return json(r, [{ email: 'ana@silvaprado.exemplo.br', nome: 'Ana Prado' }, { email: 'rafael@silvaprado.exemplo.br', nome: 'Rafael Souza' }])
    }
    if (p.endsWith('/rest/v1/equipe')) {
      // como no banco real: a equipe só lê as colunas liberadas (acesso_code não está entre elas)
      const pedidas = (url.searchParams.get('select') ?? '').split(',').map((x) => x.trim())
      if (pedidas.some((x) => !['nome', 'papel', 'escritorio_id', 'email', 'areas', 'admin', 'criado_em'].includes(x))) return json(r, { code: '42501', message: 'permission denied for table equipe' }, 401)
      const linha = { nome: 'Ana Prado', papel: c.papel ?? 'master', escritorio_id: estado.atual }
      return json(r, (req.headers()['accept'] ?? '').includes('vnd.pgrst.object') ? linha : [linha])
    }
    if (p.endsWith('/rest/v1/escritorios')) {
      const nome = c.escritorios?.find((e) => e.id === estado.atual)?.nome ?? 'Silva & Prado Advocacia'
      return json(r, (req.headers()['accept'] ?? '').includes('vnd.pgrst.object') ? { nome } : [{ nome }])
    }
    if (p.endsWith('/rest/v1/tarefas')) {
      if (estado.falhas > 0) { estado.falhas--; return json(r, { message: 'erro' }, 500) }
      return json(r, (c.tarefas ?? []).filter((t) => !feitas.has(t.id as string)))
    }
    if (p.endsWith('/rest/v1/audiencias')) return json(r, [])
    if (p.endsWith('/rest/v1/casos') && url.searchParams.has('arquivado_em') && !url.searchParams.has('cliente_id')) return json(r, c.casosArquivados ?? [])
    if (p.endsWith('/rest/v1/casos')) return json(r, url.searchParams.has('cliente_id') ? c.casosCliente ?? [] : c.camposCasos ?? [])
    if (p.endsWith('/rest/v1/processos')) return json(r, c.processos ?? [])
    if (p.endsWith('/rest/v1/clientes')) {
      const lista = c.clientes ?? []
      const id = url.searchParams.get('id')?.replace('eq.', '')
      const nome = url.searchParams.get('nome')?.replace(/^ilike\.\*?%?|%$|\*$/g, '').replace(/%/g, '').toLowerCase()
      const fil = id ? lista.filter((x) => x.id === id) : nome ? lista.filter((x) => String(x.nome).toLowerCase().includes(nome)) : lista
      return json(r, (req.headers()['accept'] ?? '').includes('vnd.pgrst.object') ? fil[0] ?? null : fil)
    }
    if (p.endsWith('/rest/v1/biblioteca')) return json(r, c.biblioteca ?? [])
    if (p.includes('/storage/v1/object/curriculos/')) { estado.uploads.push('curriculos/' + p.split('/storage/v1/object/curriculos/')[1]); return json(r, { Key: 'ok' }) }
    if (p.includes('/storage/v1/object/biblioteca/')) { estado.uploads.push(p.split('/storage/v1/object/biblioteca/')[1]); return json(r, { Key: 'ok' }) }
    if (p.endsWith('/rest/v1/area_campos')) return json(r, c.camposArea ?? [])
    if (p.endsWith('/rest/v1/escritorio_cartao')) return c.cartaoSalvo ? json(r, c.cartaoSalvo) : json(r, { code: '42P01', message: 'relation "public.escritorio_cartao" does not exist' }, 404)
    if (p.endsWith('/rest/v1/fluxo_status')) return json(r, c.etapas ?? [])
    return json(r, [])
  })
  return estado
}

export async function entrar(page: Page, senha = 'certa') {
  await page.goto('/login')
  // o login estático (pintura rápida) é trocado pelo app; só preenche depois da troca
  await page.locator('[data-estatico]').waitFor({ state: 'detached' })
  await page.getByLabel('E-mail').fill('ana@silvaprado.exemplo.br')
  await page.getByLabel('Senha', { exact: true }).fill(senha)
  await page.getByRole('button', { name: 'Entrar' }).click()
  // espera o login terminar (sem isso, um page.goto logo depois corta a sessão e volta ao /login)
  if (senha === 'certa') await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 10000 }).catch(() => {})
}
