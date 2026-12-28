#!/bin/bash
# money.sh <linux-x64|osx-arm64|osx-x64>   the app's sign-in and purchase code against a pretend server
set -e
gh release download "$TAG" -p "money-test-$1.tar.gz"; tar xzf "money-test-$1.tar.gz"
if [ "$1" = linux-x64 ]; then
  mkdir -p fake; printf '#!/bin/sh\nprintf "%%s" "$1" > "%s/opened.txt"\n' "$PWD" > fake/xdg-open; chmod +x fake/xdg-open; PATH="$PWD/fake:$PATH" ./money-test "$PWD/opened.txt"; PATH="$PWD/fake:$PATH" ./money-test real "$PWD/opened.txt"
else codesign --force -s - money-test 2>/dev/null; ./money-test; ./money-test real; fi
