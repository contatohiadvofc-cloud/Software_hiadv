# Ponte DJEN no Oracle Cloud (gratuito)

## Por que existe
Desde 20/11/2026 a função `Consutar_processos` roda a cada 30 minutos, mas o DJEN devolve vazio para os 228 processos. A causa provável é que o DJEN recusa pedidos de servidores fora do Brasil. A ponte é um servidor pequeno em São Paulo que faz a consulta e devolve o resultado ao HiAdv. Ela não guarda dados.

Arquivos:
- `infra/djen-relay/servidor.mjs`: a ponte. Usa só Node 20, sem bibliotecas, e aceita só GET em `/comunicacao` com token.
- `docs/funcoes/Consutar_processos-v14-index.ts`: a função nova. Passa pela ponte quando `DJEN_RELAY_URL` existe e, quando o DJEN falha, grava "falhou" e mostra um aviso em vez de "0 publicações".

## 1. Conta Oracle (feita pelo Felipe ou pelo Deividy)
1. Crie a conta em oracle.com/cloud/free. O cartão é pedido só para verificação, e no plano Always Free não há cobrança.
2. **Região inicial: Brazil East (São Paulo).** Ela não pode ser trocada depois.
3. Use o e-mail do HiAdv, não um pessoal, e ative a verificação em duas etapas.

## 2. Máquina
1. Compute › Instances › Create, com Ubuntu 24.04. Escolha a forma "Always Free eligible" (VM.Standard.E2.1.Micro ou Ampere A1 com 1 OCPU e 6 GB).
2. Gere e baixe a chave SSH. Ela fica com os fundadores e nunca vai para o repositório.
3. Em Networking › Security List, libere a entrada TCP 80 e 443. A porta 22 fica liberada só para o seu IP, se possível.

## 3. Endereço
No Cloudflare, crie o registro `A` com nome `djen` (`djen.hiadv.com.br`) apontando para o IP público da máquina, com a **nuvem cinza (somente DNS)**, conforme a regra do CLAUDE.md.

## 4. Instalação (pelo SSH)
```bash
sudo apt update && sudo apt install -y curl debian-keyring debian-archive-keyring apt-transport-https
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt install -y nodejs
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
sudo iptables -I INPUT 6 -p tcp --dport 80 -j ACCEPT && sudo iptables -I INPUT 6 -p tcp --dport 443 -j ACCEPT && sudo netfilter-persistent save
sudo mkdir -p /opt/djen && sudo nano /opt/djen/servidor.mjs   # colar o conteúdo de infra/djen-relay/servidor.mjs
openssl rand -hex 32   # este é o DJEN_RELAY_TOKEN: guarde no cofre de senhas
```

`/etc/systemd/system/djen.service`:
```ini
[Unit]
Description=Ponte DJEN HiAdv
After=network-online.target
[Service]
Environment=DJEN_RELAY_TOKEN=COLE_O_TOKEN_AQUI
ExecStart=/usr/bin/node /opt/djen/servidor.mjs
Restart=always
DynamicUser=yes
[Install]
WantedBy=multi-user.target
```

`/etc/caddy/Caddyfile` (o HTTPS é emitido sozinho):
```
djen.hiadv.com.br {
  reverse_proxy 127.0.0.1:8787
}
```

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now djen && sudo systemctl reload caddy
curl https://djen.hiadv.com.br/saude    # deve responder {"ok":true}
curl -H "Authorization: Bearer SEU_TOKEN" "https://djen.hiadv.com.br/comunicacao?numeroOab=30297&ufOab=SC&itensPorPagina=1&pagina=1"
```
Se a segunda chamada trouxer itens, a causa está confirmada e a ponte resolve.

## 5. Ligar no HiAdv
1. No painel do Supabase (Edge Functions › Secrets), os gestores cadastram `DJEN_RELAY_URL=https://djen.hiadv.com.br` e `DJEN_RELAY_TOKEN`. O token nunca é colado em conversa nem no repositório.
2. Publicar a função v14: primeiro no projeto de teste, depois em produção, com autorização.
3. Conferir em `processos.fontes`: `djen` deve voltar a ter números, e não "0" ou "falhou".

## Cuidados
- **Máquina ociosa:** a Oracle pode recuperar instâncias Always Free paradas por 7 dias seguidos. A consulta a cada 30 minutos mantém algum uso. Se a ponte cair, a v14 mostra o aviso de falha no app e as integrações (e-mail, webhook, Escavador/JUDIT) seguem como alternativa.
- **Atualizações de segurança:** `sudo apt install unattended-upgrades`.
- **Dados:** a ponte só repassa e não grava consultas. O registro guarda apenas data, status e tamanho da resposta.
