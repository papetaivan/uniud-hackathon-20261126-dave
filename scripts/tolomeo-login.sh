#!/bin/bash
# Asks for the ToloMEO account and writes it to .env.local for the PMS connector; the password is not echoed
set -e
cd "$(dirname "$0")/.."

read -r -p "Email ToloMEO: " username
read -r -s -p "Password: " password
echo

printf 'TOLOMEO_USERNAME=%s\nTOLOMEO_PASSWORD=%s' "$username" "$password" > .env.local
chmod 600 .env.local
echo "Salvato in .env.local"