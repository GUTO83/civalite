#!/bin/sh
# Kör alla regeltester (kräver Node 18+). Varje test skriver ut sina siffror; fel ger "bad"/"fails"/"errs" > 0
# eller avbryter med ett felmeddelande.
cd "$(dirname "$0")" || exit 1
for t in grid-och-kartor runt-jorden floder-och-sjoar poler uppspelning boning produktion resurser forrad byggnader arbetare forskning strid anfallsbesked distans forskansning vagar rorelse utrustning granser turstart relationer overlata forstora fastning ansprak; do
  echo "== $t"
  node "$t.mjs" || exit 1
done
