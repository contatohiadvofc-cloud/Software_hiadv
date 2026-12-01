import { expect, test } from 'vitest'
import { MODELO_PLANILHA, lerPlanilhaAtendimentos } from '../../src/data/atendimentos'

test('lê o modelo da planilha', () => {
  const r = lerPlanilhaAtendimentos(MODELO_PLANILHA)
  expect(r.erros).toEqual([])
  expect(r.linhas).toEqual([{ nome: 'Maria Exemplo', telefone: '(49) 99999-0000', origem: 'Instagram', assunto: 'Acidente de moto em 2024' }])
})
test('aceita vírgula, aspas, BOM e nomes de coluna parecidos', () => {
  const r = lerPlanilhaAtendimentos('﻿Cliente,WhatsApp,Observações\n"Souza, João",49988887777,"Disse ""urgente"""\n')
  expect(r.linhas[0]).toEqual({ nome: 'Souza, João', telefone: '49988887777', origem: '', assunto: 'Disse "urgente"' })
})
test('aponta erros por linha e telefone repetido', () => {
  const r = lerPlanilhaAtendimentos('nome;telefone\nA;123\nAna;49999990000\nBia;5549999990000\n')
  expect(r.linhas.map((l) => l.nome)).toEqual(['Ana'])
  expect(r.erros).toEqual([{ linha: 2, erro: 'Informe o nome.' }, { linha: 4, erro: 'Telefone repetido na planilha.' }])
})
test('sem coluna nome ou vazia', () => {
  expect(lerPlanilhaAtendimentos('telefone\n49999990000').erros[0].erro).toMatch(/coluna "nome"/)
  expect(lerPlanilhaAtendimentos('').erros[0].erro).toBe('Planilha vazia.')
})
