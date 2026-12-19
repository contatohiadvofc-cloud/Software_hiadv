#!/usr/bin/env bash
# Testa um script SQL do HiAdv num Postgres temporário, com tabelas de mentira e dados fictícios.
# Uso: bash scripts/testar-sql.sh            (hoje: hiadv73)
# Precisa do Postgres 16 instalado (initdb, pg_ctl, psql). Nada vai para o Supabase.
set -euo pipefail
raiz="$(cd "$(dirname "$0")/.." && pwd)"
bin="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
tmp="$(mktemp -d)"
# o Postgres não roda como root: nesse caso usa o usuário postgres
como() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$1"; else bash -c "$1"; fi; }
if [ "$(id -u)" = 0 ]; then chown postgres "$tmp"; fi
trap 'como "$bin/pg_ctl -D $tmp/dados -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT
como "$bin/initdb -D $tmp/dados -U postgres --auth=trust >/dev/null"
como "$bin/pg_ctl -D $tmp/dados -o \"-k $tmp -c listen_addresses=''\" -l $tmp/log start -w >/dev/null"
psql=(psql -h "$tmp" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${psql[@]}" -f "$raiz/tests/sql/hiadv73-teste.sql"
"${psql[@]}" -f "$raiz/docs/sql/hiadv73-api-publica.sql"
"${psql[@]}" -f "$raiz/docs/sql/hiadv73-api-publica.sql"   # idempotente: roda de novo
"${psql[@]}" -f "$raiz/tests/sql/hiadv73-verificar.sql"
echo "hiadv73: tudo certo."
