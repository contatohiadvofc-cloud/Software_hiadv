import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  acoesSelecaoConversas, casaBusca, extensaoPerigosa, filtrarConversas, listaComunidades, ordenarHistorico, semAcento, validarArquivo, validarEtiquetas, validarNota,
  type Comunidade, type Conversa,
} from '../../src/data/conversas'
import { conversasDemo } from '../../src/data/conversasDemo'
import { criarPressionar } from '../../src/lib/pressionarSegurar'
import { ChamadaMotor } from '../../src/lib/chamadaMotor'
import { canalFalso, instalarMidia } from './helpers-webrtc'

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('C-010 busca sem acento', () => {
  it('ignora acento e caixa nos dois lados', () => {
    expect(semAcento('Júlia Previdenciário')).toBe('julia previdenciario')
    expect(casaBusca('Júlia Reis', 'julia')).toBe(true)
    expect(casaBusca('Mestres Previdenciários', 'PREVIDENCIARIO')).toBe(true)
    expect(casaBusca('Ana', 'jul')).toBe(false)
  })
  it('termo vazio casa com tudo, alvo vazio não casa com termo', () => {
    expect(casaBusca('qualquer', '   ')).toBe(true)
    expect(casaBusca(null, 'a')).toBe(false)
  })
})

describe('C-034 / C-038 anexos', () => {
  it('bloqueia programas e scripts, inclusive com ponto ou espaço no fim', () => {
    for (const n of ['setup.exe', 'x.BAT', 'a.js', 'app.apk', 'truque.pdf.exe', 'fim.exe. ']) expect(extensaoPerigosa(n)).toBe(true)
    for (const n of ['laudo.pdf', 'foto.jpg', 'exe', 'planilha.xlsx', 'audio.webm']) expect(extensaoPerigosa(n)).toBe(false)
  })
  it('mensagem cita o arquivo', () => {
    expect(validarArquivo({ name: 'cnis.pdf', size: 26 * 1024 * 1024, type: 'application/pdf' })).toContain('"cnis.pdf" passa de 25 MB')
    expect(validarArquivo({ name: 'virus.exe', size: 10, type: 'application/octet-stream' })).toContain('bloqueados por segurança')
    expect(validarArquivo({ name: 'vazio.txt', size: 0, type: 'text/plain' })).toBe('"vazio.txt" está vazio.')
    expect(validarArquivo({ size: 10, type: 'application/pdf' })).toBeNull()
  })
})

const conv = (o: Partial<Conversa>): Conversa => ({ id: 'x', tipo: 'direta', titulo: null, membros: [], ultima: null, naoLidas: 0, ultimaEm: '2026-11-01T00:00:00Z', ...o })

describe('C-018 lista de conversas', () => {
  const l = [conv({ id: 'eq', tipo: 'equipe' }), conv({ id: 'd', naoLidas: 2 }), conv({ id: 'g', tipo: 'grupo' }), conv({ id: 'arq', arquivadaEm: '2026-11-02T00:00:00Z', naoLidas: 1 })]
  it('filtros: arquivadas só no filtro próprio', () => {
    expect(filtrarConversas(l, 'todas').map((c) => c.id)).toEqual(['eq', 'd', 'g'])
    expect(filtrarConversas(l, 'nao-lidas').map((c) => c.id)).toEqual(['d'])
    expect(filtrarConversas(l, 'grupos').map((c) => c.id)).toEqual(['eq', 'g'])
    expect(filtrarConversas(l, 'arquivadas').map((c) => c.id)).toEqual(['arq'])
    expect(filtrarConversas(l, 'todas', (c) => c.id === 'g').map((c) => c.id)).toEqual(['g'])
  })
  it('seleção: a conversa da equipe não pode ser apagada; estados de fixar/silenciar/arquivar', () => {
    expect(acoesSelecaoConversas([l[0]!, l[1]!]).apagar).toBe(false)
    expect(acoesSelecaoConversas([l[1]!]).apagar).toBe(true)
    expect(acoesSelecaoConversas([]).fixar).toBe(false)
    const a = acoesSelecaoConversas([conv({ fixadaEm: 'x', silenciadaAte: 'sempre', arquivadaEm: 'y' })])
    expect(a).toMatchObject({ todasFixadas: true, todasSilenciadas: true, todasArquivadas: true })
  })
})

describe('C-041 comunidades por atividade', () => {
  const com = (id: string, ultimaEm: string, o: Partial<Comunidade> = {}) => ({ id, nome: id, ordem: 0, ultimaEm, fixadaEm: null, ocultaEm: null, arquivadaEm: null, ...o })
  it('fixadas no topo; depois a com mensagem mais recente', () => {
    const l = [com('velha', '2026-11-01'), com('nova', '2026-11-20'), com('fixa', '2026-10-01', { fixadaEm: '2026-11-02' })]
    expect(listaComunidades(l).map((c) => c.id)).toEqual(['fixa', 'nova', 'velha'])
  })
})

describe('C-025 ficha do contato', () => {
  it('valida etiquetas e notas', () => {
    expect(validarEtiquetas([{ nome: 'Perito', cor: '#2563eb' }])).toBeNull()
    expect(validarEtiquetas([{ nome: 'INSS', cor: '#2563eb' }, { nome: 'inss', cor: '#0f766e' }])).toContain('repetida')
    expect(validarEtiquetas([{ nome: '', cor: '#2563eb' }])).toContain('de 1 a 24')
    expect(validarEtiquetas([{ nome: 'X', cor: 'vermelho' }])).toContain('cor')
    expect(validarEtiquetas(Array.from({ length: 9 }, (_, i) => ({ nome: `e${i}`, cor: '#2563eb' })))).toContain('até 8')
    expect(validarNota('  ')).toBe('Escreva a nota.')
    expect(validarNota('x'.repeat(1001))).toContain('1000')
    expect(validarNota('ok')).toBeNull()
  })
  it('histórico do mais recente para o mais antigo', () => {
    expect(ordenarHistorico([{ quando: '2026-01-01' }, { quando: '2026-03-01' }]).map((x) => x.quando)).toEqual(['2026-03-01', '2026-01-01'])
  })
  it('demo: etiquetas, nota, arquivar, bloquear e histórico', async () => {
    const api = conversasDemo()
    const [ext] = (await api.contatoLista()).filter((c) => c.tipo === 'externo')
    await api.contatoEtiquetas({ id: ext!.id }, [{ nome: 'Perito', cor: '#2563eb' }])
    await api.contatoNotaSalvar({ id: ext!.id }, 'Atende às terças')
    await api.contatoArquivar(ext!.id, true)
    await api.contatoBloquear(ext!.id, true)
    const depois = (await api.contatoLista()).find((c) => c.id === ext!.id)!
    expect(depois.etiquetas).toEqual([{ nome: 'Perito', cor: '#2563eb' }])
    expect(depois.arquivadoEm).toBeTruthy(); expect(depois.bloqueadoEm).toBeTruthy()
    const f = await api.contatoNotas({ id: ext!.id })
    expect(f.notas[0]!.texto).toBe('Atende às terças')
    expect(f.historico.map((h) => h.oque)).toEqual(expect.arrayContaining(['bloqueou o contato', 'arquivou o contato', 'escreveu uma nota interna', 'mudou as etiquetas']))
    await api.contatoNotaApagar(f.notas[0]!.id)
    expect((await api.contatoNotas({ id: ext!.id })).notas).toHaveLength(0)
  })
  it('demo: pessoa da equipe ganha cadastro ao receber etiqueta; não dá para bloquear', async () => {
    const api = conversasDemo()
    const id = await api.contatoEtiquetas({ email: 'marcos@silvaprado.exemplo.br' }, [{ nome: 'Perícias', cor: '#0f766e' }])
    expect((await api.contatoLista()).find((c) => c.id === id)?.tipo).toBe('equipe')
    await expect(api.contatoBloquear(id, true)).rejects.toThrow('externos')
  })
})

describe('C-012 apagar mensagem deixa o registro', () => {
  it('a mensagem fica, sem conteúdo, marcada como apagada', async () => {
    const api = conversasDemo()
    const m = await api.chatEnviar('cv-prev', 'apagar esta', null, null)
    await api.chatApagar(m.id)
    const achada = (await api.chatMensagens('cv-prev')).find((x) => x.id === m.id)!
    expect(achada.texto).toBeNull(); expect(achada.apagadaEm).toBeTruthy()
  })
  it('arquivar conversa (demo) não some com mensagem nova', async () => {
    const api = conversasDemo()
    await api.chatArquivar('cv-prev', true)
    await api.chatEnviar('cv-prev', 'nova', null, null)
    expect((await api.chatLista()).find((c) => c.id === 'cv-prev')?.arquivadaEm).toBeTruthy()
    await api.chatArquivar('cv-prev', false)
    expect((await api.chatLista()).find((c) => c.id === 'cv-prev')?.arquivadaEm).toBeNull()
  })
})

describe('C-017 segurar a mensagem', () => {
  it('depois do segurar, o menu do sistema não repete a ação e o clique seguinte é engolido', () => {
    vi.useFakeTimers()
    const fn = vi.fn()
    const p = criarPressionar(fn)
    p.baixar(0, 0); vi.advanceTimersByTime(460)
    expect(fn).toHaveBeenCalledTimes(1)
    expect(p.jaSegurou()).toBe(true)
    expect(p.engolirClique()).toBe(true)
    expect(p.jaSegurou()).toBe(false)
  })
})

describe('C-009 privacidade: microfone/câmera não ficam ligados', () => {
  it('saiu da chamada antes do navegador entregar o microfone: as faixas são paradas na hora', async () => {
    const midia = instalarMidia()
    const m = new ChamadaMotor(canalFalso() as never, { email: 'a@x', nome: 'Ana' }, () => {})
    const indo = m.iniciar(true)
    m.sair()
    await indo
    expect(m.saiu).toBe(true)
    expect(midia.mic.paradas).toBeGreaterThan(0)
    expect(midia.cam.paradas).toBeGreaterThan(0)
    expect(m.local).toBeNull()
  })
  it('sair da chamada para microfone e câmera', async () => {
    const midia = instalarMidia()
    const m = new ChamadaMotor(canalFalso() as never, { email: 'a@x', nome: 'Ana' }, () => {})
    await m.iniciar(true)
    m.sair()
    expect(midia.mic.paradas).toBeGreaterThan(0); expect(midia.cam.paradas).toBeGreaterThan(0)
  })
})
