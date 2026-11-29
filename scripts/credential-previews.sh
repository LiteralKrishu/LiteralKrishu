#!/bin/sh
# Rebuilds the hover previews on /credentials and /achievements into public/images/credentials/<id>.webp.
# Drive files only work when shared "Anyone with the link"; private ones are skipped and reported.
# Needs curl, cwebp, Chrome, Node.js and ImageMagick. Run: sh scripts/credential-previews.sh
set -u
cd "$(dirname "$0")/.."
out=public/images/credentials
tmp=$(mktemp -d)
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p "$out"

for id in $(grep -o 'driveCertificate("[^"]*")' app/data/portfolio.ts | cut -d'"' -f2 | sort -u); do
  if curl -sfL "https://drive.google.com/thumbnail?id=$id&sz=w1200" -o "$tmp/$id.png" &&
     file -b --mime-type "$tmp/$id.png" | grep -q '^image/png'; then
    cwebp -quiet -q 80 -resize 960 0 "$tmp/$id.png" -o "$out/$id.webp"
  else
    echo "skipped Drive $id: not public"
  fi
done

for id in $(grep -o 'unstop.com/api/certificate/[0-9a-f-]*' app/data/portfolio.ts | cut -d/ -f4 | sort -u); do
  # The certificate page is fixed at 1024x700 plus 15px/10px body padding.
  "$chrome" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$tmp/chrome" \
    --window-size=1054,720 --virtual-time-budget=3000 --screenshot="$tmp/$id.png" \
    "https://unstop.com/api/certificate/$id" >/dev/null 2>&1
  cwebp -quiet -q 80 -resize 960 0 "$tmp/$id.png" -o "$out/$id.webp" || echo "skipped Unstop $id"
done

rm -rf "$tmp"

node scripts/credential-shelf.mjs
