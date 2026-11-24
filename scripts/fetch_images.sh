#!/bin/bash
# Fetch real laptop photos via image-search and download into public/laptops
mkdir -p /tmp/glmimg /home/z/my-project/public/laptops

declare -A Q=(
  [rog]="ASUS ROG Strix G16 gaming laptop product photo"
  [macbook-pro]="Apple MacBook Pro 14 space black laptop product photo"
  [macbook-air]="Apple MacBook Air M3 laptop product photo"
  [legion]="Lenovo Legion 5 gaming laptop product photo"
  [predator]="Acer Predator Helios Neo 16 gaming laptop product photo"
  [omen]="HP Omen 16 gaming laptop product photo"
  [msi]="MSI Katana 15 gaming laptop product photo"
  [xps]="Dell XPS 15 laptop product photo"
  [razer]="Razer Blade 15 gaming laptop product photo"
  [zenbook]="ASUS Zenbook 14 OLED laptop product photo"
  [swift]="Acer Swift Go 14 laptop product photo"
  [thinkpad]="Lenovo ThinkPad X1 Carbon laptop product photo"
)

for k in "${!Q[@]}"; do
  (
    z-ai image-search -q "${Q[$k]}" -c 4 --no-rank --gl us -o "/tmp/glmimg/$k.json" >/dev/null 2>&1
    url=$(python3 -c "
import json,sys
try:
    d=json.load(open('/tmp/glmimg/$k.json'))
    r=[x for x in d.get('results',[]) if x.get('original_url')]
    print(r[0]['original_url'] if r else '')
except Exception:
    print('')
")
    if [ -n "$url" ]; then
      curl -sL --max-time 60 "$url" -o "/home/z/my-project/public/laptops/$k.jpg"
      echo "$k OK $(stat -c%s /home/z/my-project/public/laptops/$k.jpg 2>/dev/null)"
    else
      echo "$k FAIL no url"
    fi
  ) &
done
wait
echo DONE
ls -la /home/z/my-project/public/laptops/
