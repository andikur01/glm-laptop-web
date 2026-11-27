#!/bin/bash
# Ensure the Next.js dev server is up; start it if the port is closed.
cd /home/z/my-project
if ! curl -s -o /dev/null --max-time 2 http://localhost:3000/; then
  setsid nohup bun run dev > /dev/null 2>&1 < /dev/null &
  for i in $(seq 1 40); do
    if curl -s -o /dev/null --max-time 2 http://localhost:3000/; then
      echo "dev server up (started)"
      exit 0
    fi
    sleep 1
  done
  echo "dev server FAILED to start"
  exit 1
fi
echo "dev server already up"
