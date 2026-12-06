#!/usr/bin/env bash
# Generates a dev CA, a broker certificate for localhost and a client
# certificate for the SSL (:9095) and SASL_SSL (:9096) listeners in
# docker-compose.yml. Skips generation when the files already exist; pass
# --force to replace them.
set -euo pipefail

dir="$(cd "$(dirname "$0")" && pwd)"
out="$dir/out"

if [[ -f "$out/ca.pem" && "${1:-}" != "--force" ]]; then
  exit 0
fi
rm -rf "$out"
mkdir -p "$out"
cd "$out"

ec_key() { openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out "$1" 2>/dev/null; }

ec_key ca.key
openssl req -x509 -new -key ca.key -sha256 -days 3650 -subj "/CN=kpanel dev CA" \
  -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,digitalSignature" \
  -out ca.pem

issue() { # name subject extensions
  ec_key "$1.key"
  openssl req -new -key "$1.key" -subj "$2" -out "$1.csr"
  printf '%s\n' "$3" > "$1.ext"
  openssl x509 -req -in "$1.csr" -CA ca.pem -CAkey ca.key -CAcreateserial \
    -days 825 -sha256 -extfile "$1.ext" -out "$1.pem" 2>/dev/null
  rm "$1.csr" "$1.ext"
}

issue broker "/CN=localhost" "subjectAltName=DNS:localhost,IP:127.0.0.1
extendedKeyUsage=serverAuth,clientAuth
keyUsage=critical,digitalSignature"
issue client "/CN=kpanel-dev" "extendedKeyUsage=clientAuth
keyUsage=critical,digitalSignature"

# The Kafka image reads PKCS12 stores and their passwords from files.
password=kpanel-dev
printf '%s' "$password" > store-password
openssl pkcs12 -export -inkey broker.key -in broker.pem -certfile ca.pem -name broker \
  -passout "pass:$password" -out broker.keystore.p12
# keytool marks the CA as trusted in a way Java reads; the Kafka image has it.
docker run --rm -v "$out:/out" --entrypoint keytool apache/kafka:3.9.0 \
  -importcert -noprompt -alias ca -file /out/ca.pem -storetype PKCS12 \
  -keystore /out/truststore.p12 -storepass "$password" >/dev/null 2>&1
rm -f ca.srl
chmod 644 ./*
echo "Dev TLS files in $out:"
echo "  ca.pem      CA certificate (broker and client)"
echo "  client.pem  client certificate (CN=kpanel-dev)"
echo "  client.key  client private key"
