#!/usr/bin/env bash
# Testa um script SQL do HiAdv num Postgres temporário, com tabelas de mentira e dados fictícios.
# Uso: bash scripts/testar-sql.sh [hiadvNN]   (sem nada: hiadv73). Precisa de tests/sql/hiadvNN-teste.sql e -verificar.sql.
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
alvo="${1:-hiadv73}"
script="$(ls "$raiz"/docs/sql/"$alvo"-*.sql | head -1)"
"${psql[@]}" -f "$raiz/tests/sql/$alvo-teste.sql"
"${psql[@]}" -f "$script"
"${psql[@]}" -f "$script"   # idempotente: roda de novo
"${psql[@]}" -f "$raiz/tests/sql/$alvo-verificar.sql"
echo "$alvo: tudo certo."
