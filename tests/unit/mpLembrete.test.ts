import { describe, it, expect } from 'vitest'
import { lembreteDoDia } from '../../src/mp/lembrete'
import { validarChaveConversapp, validarLembretes } from '../../src/data/lembretes'

// Horários com fuso explícito; o ambiente de teste roda em America/Sao_Paulo ou UTC: a conta é em dias de calendário locais.
const agora = new Date('2026-12-18T12:00:00')
const em = (dias: number, h = 14) => { const d = new Date(agora); d.setDate(d.getDate() + dias); d.setHours(h, 30, 0, 0); return d.toISOString() }
const pericia = (dias: number, h?: number) => ({ tipo: 'Perícia', quando: em(dias, h), local: 'Agência do INSS de Joaçaba' })

describe('Meu Processo: lembrete do compromisso', () => {
  it('7 dias antes: "Falta 1 semana", com o que levar', () => {
    const l = lembreteDoDia([pericia(7)], agora)!
    expect(l.marco).toBe('semana')
    expect(l.titulo).toBe('Falta 1 semana para a sua perícia')
    expect(l.levar).toContain('Documento com foto (RG ou CNH)')
  })
  it('entre 2 e 6 dias: conta os dias', () => {
    expect(lembreteDoDia([pericia(3)], agora)!.titulo).toBe('Faltam 3 dias para a sua perícia')
  })
  it('véspera e no dia mostram a hora', () => {
    expect(lembreteDoDia([pericia(1)], agora)).toMatchObject({ marco: 'amanha', titulo: expect.stringMatching(/^Amanhã é a sua perícia, às \d\d:\d\d$/) })
    expect(lembreteDoDia([{ tipo: 'Audiência', quando: em(0, 16), local: null }], agora)).toMatchObject({ marco: 'hoje', titulo: expect.stringMatching(/^Hoje é a sua audiência/) })
  })
  it('mais de 7 dias, já passou ou sem compromisso: nada', () => {
    expect(lembreteDoDia([pericia(8)], agora)).toBeNull()
    expect(lembreteDoDia([pericia(0, 8)], agora)).toBeNull()
    expect(lembreteDoDia([], agora)).toBeNull()
  })
  it('com dois compromissos, lembra o mais próximo', () => {
    expect(lembreteDoDia([pericia(6), { tipo: 'Audiência', quando: em(2), local: null }], agora)!.compromisso.tipo).toBe('Audiência')
  })
})

describe('Configurações: lembretes pelo WhatsApp', () => {
  it('exige o nome do modelo da Meta e a confirmação para ligar', () => {
    expect(validarLembretes({ whatsapp: true, modelo: 'lembrete_compromisso', idioma: 'pt_BR', confirmo: false, provedor: 'meta', canal: '' })).toMatch(/Confirme/)
    expect(validarLembretes({ whatsapp: true, modelo: 'Lembrete Compromisso', idioma: 'pt_BR', confirmo: true, provedor: 'meta', canal: '' })).toMatch(/nome do modelo/)
    expect(validarLembretes({ whatsapp: true, modelo: 'lembrete_compromisso', idioma: 'pt_BR', confirmo: true, provedor: 'meta', canal: '' })).toBeNull()
    expect(validarLembretes({ whatsapp: true, modelo: 'lembrete_compromisso', idioma: 'pt_BR', confirmo: true, provedor: 'conversapp', canal: '' })).toMatch(/número/)
    expect(validarLembretes({ whatsapp: true, modelo: 'lembrete_compromisso', idioma: 'pt_BR', confirmo: true, provedor: 'conversapp', canal: '+5549988170000' })).toBeNull()
    expect(validarLembretes({ whatsapp: true, modelo: 'lembrete_compromisso', idioma: 'pt_BR', confirmo: true, provedor: 'conversapp', canal: 'bdfc75a9-c741' })).toBeNull()
    expect(validarChaveConversapp('curta')).toMatch(/inteira/)
    expect(validarChaveConversapp('')).toBeNull()
    expect(validarLembretes({ whatsapp: false, modelo: 'lembrete_compromisso', idioma: 'pt_BR', confirmo: false, provedor: 'meta', canal: '' })).toBeNull()
  })
})
