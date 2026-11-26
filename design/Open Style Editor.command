#!/bin/zsh
cd -- "${0:A:h}/.." || exit 1
editor=http://127.0.0.1:5327/style-editor.html
if curl --silent --fail "$editor" >/dev/null; then
  open "$editor"
else
  python3 scripts/style-editor.py &
  editor_pid=$!
  for attempt in {1..40}; do
    if curl --silent --fail "$editor" >/dev/null; then
      open "$editor"
      break
    fi
    sleep 0.1
  done
  wait "$editor_pid"
fi
