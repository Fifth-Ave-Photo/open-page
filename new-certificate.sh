#!/bin/bash
# Makes a new Developer ID Application certificate for Open Page, then builds and signs the app with it.
# Use this when the old certificate's keychain password is lost. It does not touch your keychains.
# If it stops, run it again: it carries on where it left off.
cd "$(dirname "$0")" || exit 1
stop() { echo; echo "STOPPED: $1"; echo "Copy this message into the chat."; exit 1; }
TEAM=V2ED7TMETG
DIR="${OPENPAGE_SIGNING:-$HOME/OpenPage-signing}"; SSL=/usr/bin/openssl
DOWNLOADS="${OPENPAGE_DOWNLOADS:-$HOME/Downloads}"
mkdir -p "$DIR" && chmod 700 "$DIR" || stop "could not create $DIR."
umask 077
if [ -f "$DIR/OpenPage.p12" ]; then exec /bin/bash ./sign-mac.sh; fi

if [ ! -f "$DIR/private.key" ] || [ ! -f "$DIR/UPLOAD-TO-APPLE.certSigningRequest" ]; then
  echo "Make up a NEW password for the new signing key (8 or more characters)."
  echo "Write it down: you need it for every Mac release. Nothing shows while you type."
  while :; do
    read -r -s -p "New password: " KEYPASS || stop "no password was given."; echo
    read -r -s -p "Same password again: " AGAIN; echo
    [ "${#KEYPASS}" -ge 8 ] || { echo "That is too short. Try again."; continue; }
    [ "$KEYPASS" = "$AGAIN" ] && break; echo "They don't match. Try again."
  done
  export KEYPASS
  "$SSL" genrsa 2048 2>/dev/null | "$SSL" rsa -aes256 -passout env:KEYPASS -out "$DIR/private.key" 2>/dev/null
  "$SSL" req -new -sha256 -key "$DIR/private.key" -passin env:KEYPASS -subj "/CN=Open Page signing/C=US" -out "$DIR/UPLOAD-TO-APPLE.certSigningRequest" || stop "could not make the certificate request."
else
  read -r -s -p "The password you made up for the signing key: " KEYPASS; echo; export KEYPASS
fi
PUB=$("$SSL" rsa -in "$DIR/private.key" -passin env:KEYPASS -pubout 2>/dev/null)
[ -n "$PUB" ] || stop "that is not the password you made up for the signing key."

find_cer() {   # the certificate Apple made from our request, if it has been downloaded
  for F in "$DOWNLOADS"/*.cer; do
    [ -f "$F" ] || continue
    [ "$("$SSL" x509 -inform DER -in "$F" -noout -pubkey 2>/dev/null)" = "$PUB" ] && { echo "$F"; return; }
  done
}
CER=$(find_cer)
if [ -z "$CER" ]; then
  echo
  echo "Two windows will open: Apple's site, and a folder with the file UPLOAD-TO-APPLE."
  echo "  1. Sign in as the Account Holder for Metropolis Entertainment Services, Inc."
  echo "  2. Choose 'Developer ID Application', then Continue. If it asks, choose the G2 Sub-CA."
  echo "  3. Upload UPLOAD-TO-APPLE.certSigningRequest from the folder, then Continue."
  echo "  4. Click Download. Save it in your Downloads folder."
  if [ -z "$OPENPAGE_TEST" ]; then
    open "https://developer.apple.com/account/resources/certificates/add"; open -R "$DIR/UPLOAD-TO-APPLE.certSigningRequest"
  fi
  while [ -z "$CER" ]; do
    read -r -p "Press Return here after you have downloaded it: " _ || stop "the new certificate is not in your Downloads folder."
    CER=$(find_cer); [ -n "$CER" ] || echo "I can't find the new certificate in your Downloads folder yet."
  done
fi
SUBJECT=$("$SSL" x509 -inform DER -in "$CER" -noout -subject)
case "$SUBJECT" in *"Developer ID Application"*"$TEAM"*) ;; *) stop "this is the wrong kind of certificate, or the wrong company: $SUBJECT";; esac
"$SSL" x509 -inform DER -in "$CER" -out "$DIR/certificate.pem" || stop "could not read the certificate."
CHAIN=()
if curl -fsSL -o "$DIR/g2.cer" https://www.apple.com/certificateauthority/DeveloperIDG2CA.cer && "$SSL" x509 -inform DER -in "$DIR/g2.cer" -out "$DIR/g2.pem" 2>/dev/null; then CHAIN=(-certfile "$DIR/g2.pem"); fi
"$SSL" pkcs12 -export -inkey "$DIR/private.key" -passin env:KEYPASS -in "$DIR/certificate.pem" "${CHAIN[@]}" -name "Open Page signing" -passout env:KEYPASS -out "$DIR/tmp.p12" || stop "could not put the certificate and key together."
mv "$DIR/tmp.p12" "$DIR/OpenPage.p12"
echo "The new certificate is ready. Keep a safe copy of the folder $DIR and its password."
exec /bin/bash ./sign-mac.sh
