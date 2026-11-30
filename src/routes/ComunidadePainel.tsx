import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import {
  CORES_GRUPO, ICONES_GRUPO, LIMITE_DESC_COMUNIDADE, LIMITE_NOME_COMUNIDADE, OPCOES_SILENCIO, comunidadeRegras, corValida, estaSilenciada, publicoComunidade, silencioTela,
  validarDadosComunidade, type Comunidade, type PreferenciaComunidade,
} from '../data/conversas'
import { Dialog } from '../design/components/Dialog'
import { Button } from '../design/components/Button'
import { Carregando } from '../design/components/Carregando'
import { useToast } from '../design/components/Toast'
import './conversas.css'
import { focarAoMontar } from '../lib/foco'

const iniciaisCom = (n: string) => n.replace(/HiAdv|Mestres|Gestores/g, '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || n.slice(0, 2).toUpperCase()

/** Ações sobre uma ou várias comunidades, com aviso e "Desfazer" (nada some sem volta). */
export function useAcoesComunidade() {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const recarregar = () => qc.invalidateQueries({ queryKey: ['com-lista'] })
  const erro = (e: unknown) => toast((e as Error).message || 'Não deu certo. Tente de novo.', 'danger')
  async function preferir(ids: string[], p: PreferenciaComunidade) {
    try { await Promise.all(ids.map((id) => api.comPreferencia(id, p))); await recarregar() } catch (e) { erro(e); await recarregar() }
  }
  async function sair(itens: Pick<Comunidade, 'id' | 'nome'>[]) {
    const ids = itens.map((c) => c.id)
    try {
      await Promise.all(ids.map((id) => api.comPreferencia(id, { ocultar: true }))); await recarregar()
      toast(ids.length === 1 ? `Você saiu de "${itens[0]!.nome}".` : `Você saiu de ${ids.length} comunidades.`, 'neutral', { rotulo: 'Desfazer', fazer: () => void preferir(ids, { ocultar: false }) })
    } catch (e) { erro(e); await recarregar() }
  }
  async function arquivar(itens: Pick<Comunidade, 'id' | 'nome'>[]) {
    const ids = itens.map((c) => c.id)
    try {
      await Promise.all(ids.map((id) => api.comArquivar(id, true))); await recarregar()
      toast(ids.length === 1 ? `"${itens[0]!.nome}" foi arquivada.` : `${ids.length} comunidades arquivadas.`, 'neutral', {
        rotulo: 'Desfazer', fazer: () => void (async () => { try { await Promise.all(ids.map((id) => api.comArquivar(id, false))); await recarregar() } catch (e) { erro(e) } })(),
      })
    } catch (e) { erro(e); await recarregar() }
  }
  async function restaurar(ids: string[]) {
    try { await Promise.all(ids.map((id) => api.comArquivar(id, false))); await recarregar(); toast('Comunidade restaurada.') } catch (e) { erro(e) }
  }
  return { preferir, sair, arquivar, restaurar }
}

/** Confirmação simples antes de sair ou arquivar. */
export function ConfirmarComunidade({ aberto, titulo, texto, rotulo, perigo = true, aoConfirmar, aoFechar }: { aberto: boolean; titulo: string; texto: string; rotulo: string; perigo?: boolean; aoConfirmar: () => void | Promise<void>; aoFechar: () => void }) {
  const [enviando, setEnviando] = useState(false)
  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) aoFechar() }} title={titulo}>
      <div className="hv-dialog-body" role="alertdialog" aria-label={titulo}>
        <p data-selecionavel="sim">{texto}</p>
        <div className="cv-confirma-bts">
          <Button variant="secondary" onClick={aoFechar}>Cancelar</Button>
          <Button variant={perigo ? 'danger' : 'primary'} loading={enviando} onClick={async () => { setEnviando(true); try { await aoConfirmar() } finally { setEnviando(false); aoFechar() } }}>{rotulo}</Button>
        </div>
      </div>
    </Dialog>
  )
}

export function AvatarComunidade({ c, tam = 44, children }: { c: Pick<Comunidade, 'nome' | 'icone' | 'cor'>; tam?: number; children?: React.ReactNode }) {
  return (
    <span className="cv-av cv-av-com" style={{ width: tam, height: tam, fontSize: tam * 0.36, ...(corValida(c.cor) ? { background: c.cor, color: '#fff' } : {}) }} aria-hidden="true">
      {c.icone ? <span style={{ fontSize: tam * 0.5 }}>{c.icone}</span> : children ?? iniciaisCom(c.nome)}
    </span>
  )
}

/** Dados da comunidade como no WhatsApp: ícone, nome e descrição (editáveis por quem pode), membros, minhas preferências e sair/arquivar. */
export function ComunidadePainel({ c, aberto, aoFechar, aoSair, moderar }: { c: Comunidade; aberto: boolean; aoFechar: () => void; aoSair: () => void; moderar?: () => void }) {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const { perfil } = useSessao()
  const regras = comunidadeRegras(c, perfil?.papel, !!perfil?.code)
  const acoes = useAcoesComunidade()
  const [edit, setEdit] = useState<{ nome: string; descricao: string; icone: string; cor: string } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [confirmar, setConfirmar] = useState<'sair' | 'arquivar' | null>(null)
  const [filtro, setFiltro] = useState('')
  const membros = useQuery({ queryKey: ['com-membros', c.id], queryFn: () => api.comMembros(c.id), enabled: aberto })
  const salvar = useMutation({
    mutationFn: () => api.comEditar(c.id, edit!),
    onSuccess: () => { toast('Comunidade atualizada.'); setEdit(null); setErro(null); qc.invalidateQueries({ queryKey: ['com-lista'] }) },
    onError: (e) => setErro((e as Error).message),
  })
  const f = filtro.trim().toLowerCase()
  const lista = (membros.data ?? []).filter((m) => !f || `${m.nome} ${m.escritorio ?? ''}`.toLowerCase().includes(f))
  const silenciada = estaSilenciada(c.silenciadaAte)

  return (
    <>
      <Dialog open={aberto} onOpenChange={(v) => { if (!v) aoFechar() }} title="Dados da comunidade" variant="painel" aoEsc={() => { if (edit) { setEdit(null); setErro(null); return true } return false }}>
        <div className="gp">
          <header className="gp-topo">
            <span className="gp-avatar" data-custom={(edit ? edit.icone : c.icone) || undefined} style={corValida(edit ? edit.cor : c.cor) ? { background: edit ? edit.cor : c.cor! } : undefined} aria-hidden="true">{(edit ? edit.icone : c.icone) || iniciaisCom(edit ? edit.nome || c.nome : c.nome)}</span>
            {edit ? (
              <form className="cd-form" onSubmit={(e) => { e.preventDefault(); const v = validarDadosComunidade(edit.nome, edit.descricao); if (v) return setErro(v); setErro(null); salvar.mutate() }}>
                <label className="adm-campo"><span>Nome da comunidade</span><input className="hv-input" maxLength={LIMITE_NOME_COMUNIDADE} value={edit.nome} onChange={(e) => setEdit({ ...edit, nome: e.target.value })} aria-invalid={!!erro || undefined} ref={focarAoMontar} /></label>
                <label className="adm-campo"><span>Descrição</span><textarea className="hv-input" rows={3} maxLength={LIMITE_DESC_COMUNIDADE} value={edit.descricao} onChange={(e) => setEdit({ ...edit, descricao: e.target.value })} /></label>
                <small className="gp-contador">{edit.descricao.length}/{LIMITE_DESC_COMUNIDADE}</small>
                <div className="adm-campo"><span>Ícone</span>
                  <div className="gp-icones" role="group" aria-label="Ícone da comunidade">
                    <button type="button" aria-pressed={!edit.icone} aria-label="Usar as iniciais" onClick={() => setEdit({ ...edit, icone: '' })}>{iniciaisCom(edit.nome || c.nome)}</button>
                    {ICONES_GRUPO.map((i) => <button key={i} type="button" aria-pressed={edit.icone === i} aria-label={`Ícone ${i}`} onClick={() => setEdit({ ...edit, icone: i })}>{i}</button>)}
                  </div>
                </div>
                <div className="adm-campo"><span>Cor</span>
                  <div className="gp-icones" role="group" aria-label="Cor da comunidade">
                    <button type="button" className="gp-cor" aria-pressed={!edit.cor} aria-label="Cor padrão" style={{ ['--c' as string]: 'var(--accent)' }} onClick={() => setEdit({ ...edit, cor: '' })}>padrão</button>
                    {CORES_GRUPO.map((k) => <button key={k} type="button" className="gp-cor" aria-pressed={edit.cor === k} aria-label={`Cor ${k}`} style={{ ['--c' as string]: k }} onClick={() => setEdit({ ...edit, cor: k })}>{k}</button>)}
                  </div>
                </div>
                {erro && <p className="hv-error" role="alert">{erro}</p>}
                <div className="cv-confirma-bts">
                  <Button variant="secondary" onClick={() => { setEdit(null); setErro(null) }}>Cancelar</Button>
                  <Button type="submit" loading={salvar.isPending}>Salvar</Button>
                </div>
              </form>
            ) : (
              <>
                <h3 data-selecionavel="sim">{c.nome}{c.oficial && <small className="cv-oficial" title="Comunidade oficial do núcleo HiAdv"> oficial</small>}</h3>
                <p className="muted" data-selecionavel="sim">{publicoComunidade(c)}{c.membros ? ` · ${c.membros} ${c.membros === 1 ? 'pessoa' : 'pessoas'}` : ''}</p>
                {c.descricao && <p data-selecionavel="sim">{c.descricao}</p>}
                {regras.editar
                  ? <Button variant="secondary" size="sm" onClick={() => { setErro(null); setEdit({ nome: c.nome, descricao: c.descricao ?? '', icone: c.icone ?? '', cor: c.cor ?? '' }) }}>Editar nome, descrição e ícone</Button>
                  : c.oficial && <small className="muted">Comunidade oficial do HiAdv: só a gestão edita.</small>}
              </>
            )}
          </header>

          <section className="gp-sec" aria-labelledby={`cpref-${c.id}`}>
            <h4 id={`cpref-${c.id}`}>Minhas preferências</h4>
            <label className="gp-regra"><span><b>Fixar no topo</b><small>{c.fixadaEm ? 'Aparece primeiro na sua lista' : 'Só para você'}</small></span>
              <input type="checkbox" role="switch" aria-label="Fixar comunidade no topo da lista" checked={!!c.fixadaEm} onChange={(e) => void acoes.preferir([c.id], { fixada: e.target.checked })} /></label>
            <div className="gp-regra gp-silencio" role="group" aria-label="Silenciar notificações">
              <span><b>Silenciar notificações</b><small>{silencioTela(c.silenciadaAte)}</small></span>
              <div className="cv-seg">
                {OPCOES_SILENCIO.map((o) => <button key={o.valor} type="button" onClick={() => void acoes.preferir([c.id], { silenciar: o.valor })}>{o.rotulo}</button>)}
                {silenciada && <button type="button" onClick={() => void acoes.preferir([c.id], { silenciar: 'nao' })}>Ligar</button>}
              </div>
            </div>
          </section>

          <section className="gp-sec" aria-labelledby={`cmem-${c.id}`}>
            <h4 id={`cmem-${c.id}`}>Participantes{membros.data ? ` (${membros.data.length})` : ''}</h4>
            {membros.isLoading && <Carregando avatar />}
            {membros.isError && <div className="hv-error" role="alert"><p>Não deu para ver os participantes.</p><Button variant="secondary" size="sm" onClick={() => membros.refetch()}>Tentar novamente</Button></div>}
            {(membros.data?.length ?? 0) > 8 && <input className="hv-input" type="search" placeholder="Buscar participante" aria-label="Buscar participante" value={filtro} onChange={(e) => setFiltro(e.target.value)} />}
            {membros.isSuccess && lista.length === 0 && <p className="muted">{f ? 'Ninguém com esse nome.' : 'Nenhum participante para mostrar.'}</p>}
            <ul className="cv-mod-pessoas">
              {lista.map((m, i) => (
                <li key={`${m.email ?? m.nome}-${i}`}>
                  <span className="cv-av" style={{ width: 32, height: 32, fontSize: 12 }} aria-hidden="true">{iniciaisCom(m.nome)}</span>
                  <span className="cv-mod-nome" data-selecionavel="sim">{m.nome}<small>{[m.escritorio, m.papel === 'master' ? 'Gestor' : null].filter(Boolean).join(' · ') || '—'}{m.silenciadoAte && ' · envio pausado'}</small></span>
                </li>
              ))}
            </ul>
            {regras.gerirMembros && moderar && <button type="button" className="gp-linha" onClick={() => { aoFechar(); moderar() }}>Gerir participantes e entradas (moderação)</button>}
          </section>

          <section className="gp-sec">
            <button type="button" className="gp-linha gp-sair" onClick={() => setConfirmar('sair')}>Sair da comunidade</button>
            {regras.remover && <button type="button" className="gp-linha gp-sair" onClick={() => setConfirmar('arquivar')}>Arquivar comunidade para todos</button>}
          </section>
        </div>
      </Dialog>
      <ConfirmarComunidade aberto={confirmar === 'sair'} titulo="Sair da comunidade" texto={`Sair de "${c.nome}"? Ela some da sua lista. Dá para voltar depois em "Comunidades que saí".`} rotulo="Sair" aoFechar={() => setConfirmar(null)}
        aoConfirmar={async () => { await acoes.sair([c]); aoFechar(); aoSair() }} />
      <ConfirmarComunidade aberto={confirmar === 'arquivar'} titulo="Arquivar comunidade" texto={`Arquivar "${c.nome}" para todos os participantes? As mensagens ficam guardadas e a gestão pode restaurar.`} rotulo="Arquivar" aoFechar={() => setConfirmar(null)}
        aoConfirmar={async () => { await acoes.arquivar([c]); aoFechar(); aoSair() }} />
    </>
  )
}
