import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useApi } from '../lib/contexto'
import { iniciais, LIMITE_APELIDO, LIMITE_EMAIL, LIMITE_OBS_CONTATO, linkWhatsApp, telefoneTela, validarContato, type Contato, type Conversa, type PessoaEquipe } from '../data/conversas'
import { Dialog } from '../design/components/Dialog'
import { Button } from '../design/components/Button'
import { useToast } from '../design/components/Toast'
import { PreferenciasConversa } from './PreferenciasConversa'
import './conversas.css'
import { focarAoMontar } from '../lib/foco'
import { mascaraTelefone } from '../data/mascaras'

/** Dados do contato de uma conversa direta: apelido, telefone, e-mail e observações (valem para o escritório), mais as preferências de quem vê. */
export function ContatoDialog({ conversa, pessoa, contato, nomes, aberto, aoFechar, aoApagar }: {
  conversa: Conversa; pessoa: PessoaEquipe; contato?: Contato; nomes: Map<string, string>; aberto: boolean; aoFechar: () => void; aoApagar: () => void
}) {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const exibido = nomes.get(pessoa.email) ?? pessoa.nome
  const [editando, setEditando] = useState(false)
  const [foco, setFoco] = useState<'nome' | 'telefone' | 'emailContato' | 'obs'>('nome')
  const editar = (c: typeof foco) => { setFoco(c); setEditando(true) }
  const [f, setF] = useState({ nome: exibido, telefone: contato?.telefone ? telefoneTela(contato.telefone) : '', emailContato: contato?.emailContato ?? '', obs: contato?.obs ?? '' })
  const [erro, setErro] = useState<string | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const salvar = useMutation({
    mutationFn: () => api.contatoSalvar({ tipo: 'equipe', email: pessoa.email, nome: f.nome.trim(), telefone: f.telefone.trim() || undefined, emailContato: f.emailContato.trim() || undefined, obs: f.obs.trim() }),
    onSuccess: () => { toast('Contato salvo.'); qc.invalidateQueries({ queryKey: ['contatos'] }); setEditando(false) },
    onError: (e) => setErro((e as Error).message),
  })
  const apagar = useMutation({
    mutationFn: () => api.chatPreferencia(conversa.id, { ocultar: true }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['chat-lista'] }); aoApagar() },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  function enviar(e: FormEvent) {
    e.preventDefault()
    const m = validarContato(f, false); if (m) return setErro(m)
    setErro(null); salvar.mutate()
  }
  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) { setEditando(false); setErro(null); setConfirmar(false); aoFechar() } }} title="Dados do contato" variant="painel" aoEsc={() => { if (editando) { setEditando(false); setErro(null); return true } if (confirmar) { setConfirmar(false); return true } return false }}>
      <div className="gp">
        <header className="cd-dados">
          <span className="gp-avatar" aria-hidden="true">{iniciais(exibido)}</span>
          {editando ? (
            <form className="cd-form" noValidate onSubmit={enviar}>
              <label className="adm-campo"><span>Nome que a equipe vê</span><input className="hv-input" maxLength={LIMITE_APELIDO} ref={foco === 'nome' ? focarAoMontar : undefined} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder={pessoa.nome} /></label>
              <label className="adm-campo"><span>Telefone (opcional)</span><input className="hv-input" inputMode="tel" autoComplete="off" ref={foco === 'telefone' ? focarAoMontar : undefined} value={f.telefone} maxLength={16} onChange={(e) => setF({ ...f, telefone: mascaraTelefone(e.target.value) })} placeholder="(49) 99999-0000" /></label>
              <label className="adm-campo"><span>E-mail de contato (opcional)</span><input className="hv-input" type="email" ref={foco === 'emailContato' ? focarAoMontar : undefined} maxLength={LIMITE_EMAIL} value={f.emailContato} onChange={(e) => setF({ ...f, emailContato: e.target.value })} /></label>
              <label className="adm-campo"><span>Observações (opcional)</span><textarea className="hv-input" rows={3} ref={foco === 'obs' ? focarAoMontar : undefined} maxLength={LIMITE_OBS_CONTATO} value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} /><span className="gp-contador">{f.obs.length}/{LIMITE_OBS_CONTATO}</span></label>
              <p className="muted">O nome vale para toda a equipe do escritório. O cadastro original ({pessoa.nome}) continua igual.</p>
              {erro && <p className="hv-error" role="alert">{erro}</p>}
              <div className="rh-acoes"><Button variant="secondary" onClick={() => { setEditando(false); setErro(null) }}>Cancelar</Button><Button type="submit" loading={salvar.isPending}>Salvar</Button></div>
            </form>
          ) : (
            <>
              <h3>{exibido}</h3>
              {exibido !== pessoa.nome && <p className="muted">Cadastro: {pessoa.nome}</p>}
              <div className="cd-linhas">
                <div><small>E-mail do cadastro</small><span>{pessoa.email}</span></div>
                <button type="button" className="cd-linha" title="Editar" onClick={() => editar('telefone')}><small>Telefone</small><span data-vazio={!contato?.telefone || undefined}>{contato?.telefone ? telefoneTela(contato.telefone) : 'Não informado'}</span></button>
                {contato?.telefone && <div><small>WhatsApp</small><a href={linkWhatsApp(contato.telefone)} target="_blank" rel="noopener noreferrer">Abrir conversa no WhatsApp</a></div>}
                <button type="button" className="cd-linha" title="Editar" onClick={() => editar('emailContato')}><small>E-mail de contato</small><span data-vazio={!contato?.emailContato || undefined}>{contato?.emailContato || 'Não informado'}</span></button>
                <button type="button" className="cd-linha" title="Editar" onClick={() => editar('obs')}><small>Observações</small><span data-vazio={!contato?.obs || undefined}>{contato?.obs || 'Nenhuma observação'}</span></button>
              </div>
              <Button variant="secondary" size="sm" onClick={() => editar('nome')}>Editar contato</Button>
            </>
          )}
        </header>
        <PreferenciasConversa conversa={conversa} />
        <section className="gp-sec">
          {confirmar ? (
            <div className="rh-confirma gp-confirma" role="alertdialog" aria-label="Confirmar">
              <span>Apagar esta conversa da sua lista? Ela volta se chegar mensagem nova. Para o colega nada muda.</span>
              <Button variant="secondary" size="sm" onClick={() => setConfirmar(false)}>Cancelar</Button>
              <Button variant="danger" size="sm" loading={apagar.isPending} onClick={() => apagar.mutate()}>Apagar</Button>
            </div>
          ) : <button type="button" className="gp-linha gp-sair" onClick={() => setConfirmar(true)}>Apagar conversa</button>}
        </section>
      </div>
    </Dialog>
  )
}
