#!/bin/bash
# Retry failed image fetches sequentially with broader queries
declare -A Q=(
  [macbook-air]="MacBook Air M3 midnight laptop"
  [macbook-pro]="MacBook Pro 14 black laptop"
  [legion]="Lenovo Legion gaming laptop"
  [predator]="_skip"
  [omen]="HP Omen gaming laptop"
  [msi]="_skip"
  [razer]="Razer Blade gaming laptop"
  [zenbook]="ASUS Zenbook OLED laptop"
  [swift]="Acer Swift laptop"
  [thinkpad]="ThinkPad X1 Carbon laptop"
  [rog]="_skip"
  [xps]="_skip"
)

for k in "${!Q[@]}"; do
  q="${Q[$k]}"
  [ "$q" = "_skip" ] && continue
  if [ -s "/home/z/my-project/public/laptops/$k.jpg" ]; then continue; fi
  z-ai image-search -q "$q" -c 5 --no-rank --gl us -o "/tmp/glmimg/$k.json" >/dev/null 2>&1
  url=$(python3 -c "
import json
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
    echo "$k FAIL"
  fi
  sleep 2
done
echo DONE
ls -la /home/z/my-project/public/laptops/
