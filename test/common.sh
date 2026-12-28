# Shared by the Mac and the Linux test. Set by the caller: LOG (what the pet did), and the functions move, click, scroll, shot.
bad=0; mkdir -p out; export PURRR_SOR_LOG="$PWD/out/pet.log"; rm -f "$PURRR_SOR_LOG"; touch "$PURRR_SOR_LOG"
ok() { if [ "$1" = 0 ]; then echo "ok    $2"; else echo "FAIL  $2"; bad=$((bad+1)); fi; }
# did <words> <what it means> [since line]   looks for it in what the pet wrote since mark
mark() { M=$(wc -l < "$PURRR_SOR_LOG" 2>/dev/null || echo 0); }
did() { for i in $(seq 1 ${3:-20}); do tail -n +$((M+1)) "$PURRR_SOR_LOG" 2>/dev/null | grep -q "$1" && { ok 0 "$2"; return; }; sleep 0.2; done; ok 1 "$2"; }
usage() { ps -axo pid,pcpu,rss,comm | grep -i "[P]urrr-sor" ; }
