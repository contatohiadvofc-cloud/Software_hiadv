import { RECURSOS_POR_PLANO, planoMinimo } from '../../src/data/planos'
import { PLANOS } from '../../src/data/adesao'

test('preços de 01/12/2026', () => {
  expect(PLANOS.map((p) => p.preco)).toEqual([99.9, 184.5, 328.79, 524.5])
})
test('cada plano contém o anterior', () => {
  expect(RECURSOS_POR_PLANO.pro.every((r) => RECURSOS_POR_PLANO.premium.includes(r))).toBe(true)
  expect(RECURSOS_POR_PLANO.premium.every((r) => RECURSOS_POR_PLANO.supremo.includes(r))).toBe(true)
})
test('plano mínimo de cada recurso', () => {
  expect(planoMinimo('intimacoes_conectadas')).toBe('pro')
  expect(planoMinimo('calculadoras')).toBe('premium')
  expect(planoMinimo('assinatura')).toBe('premium')
  expect(planoMinimo('identificador')).toBe('senior')
  expect(planoMinimo('sara')).toBeNull()
  expect(planoMinimo('automacoes')).toBe('senior')
  expect(planoMinimo('atendimentos')).toBe('pro')
  expect(planoMinimo('whatsapp')).toBe('premium')
  expect(planoMinimo('captacao')).toBe('senior')
  expect(planoMinimo('chatbot')).toBe('senior')
  expect(planoMinimo('leitor_inss')).toBe('premium')
  expect(RECURSOS_POR_PLANO.pro).toContain('atendimentos')
  expect(RECURSOS_POR_PLANO.senior).not.toContain('sara')
  expect(planoMinimo('ia')).toBe('premium')
  expect(RECURSOS_POR_PLANO.supremo).toEqual(expect.arrayContaining(['ia', 'sara']))
})

import { avisoAssinatura } from '../../src/data/central'
test('aviso de mensalidade só a partir de 3 dias corridos de atraso', () => {
  const base = { plano: 'pro' as const, situacao: 'ativo' as const, testeAte: null, pagoAte: '2026-12-10', recursos: [] }
  expect(avisoAssinatura(base, new Date(2026, 11, 12))).toBeNull()
  expect(avisoAssinatura(base, new Date(2026, 11, 13))).toMatch(/venceu em 10\/12/)
})

import { PACOTE_IA, RECURSO_DO_CONECTOR, ondeEsta } from '../../src/data/planos'
test('integrações por plano: Júnior básicas + Escavador, JUDIT e Asaas, Pleno metade, Sênior todas', () => {
  const de = (p: 'pro' | 'premium' | 'senior') => Object.keys(RECURSO_DO_CONECTOR).filter((c) => RECURSOS_POR_PLANO[p].includes(RECURSO_DO_CONECTOR[c]))
  // Asaas do escritório a partir do Júnior (decisão do Felipe, 18/12/2026): vem com o financeiro básico.
  expect(de('pro').sort()).toEqual(['asaas', 'cnj', 'csv_intimacoes', 'djen_oab', 'email_intimacoes', 'escavador', 'google_agenda', 'judit'])
  expect(de('premium')).toEqual(expect.arrayContaining(['escavador', 'judit', 'webhook_intimacoes', 'zapsign', 'asaas']))
  expect(de('premium')).not.toContain('clicksign')
  const ia = Object.keys(RECURSO_DO_CONECTOR).filter((c) => PACOTE_IA.recursos.includes(RECURSO_DO_CONECTOR[c]))
  expect(de('senior').length + ia.length).toBe(Object.keys(RECURSO_DO_CONECTOR).length)
  expect(ondeEsta('sara')).toBe('Pacote Sara')
  expect(ondeEsta('ia')).toBe('Pleno')
  expect(PACOTE_IA.preco).toBe(139.99)
})

import { agentesPorEtapa } from '../../src/data/planos'
test('agentes por etapa: Júnior 1, Pleno 3, Sênior sem limite', () => {
  expect(agentesPorEtapa(RECURSOS_POR_PLANO.pro)).toBe(1)
  expect(agentesPorEtapa(RECURSOS_POR_PLANO.premium)).toBe(3)
  expect(agentesPorEtapa(RECURSOS_POR_PLANO.senior)).toBeNull()
})

test('Júnior: financeiro básico e Escavador/JUDIT; êxito e misto só do Pleno em diante', () => {
  expect(RECURSOS_POR_PLANO.pro).toEqual(expect.arrayContaining(['financeiro', 'intimacoes_avancadas']))
  expect(RECURSOS_POR_PLANO.pro).not.toContain('financeiro_exito')
  expect(RECURSOS_POR_PLANO.pro).not.toContain('relatorios')
  expect(planoMinimo('financeiro')).toBe('pro')
  expect(planoMinimo('financeiro_exito')).toBe('premium')
  expect(planoMinimo('intimacoes_avancadas')).toBe('pro')
})
