#!/bin/sh
# Kör alla regeltester (kräver Node 18+). Fel ger "bad"/"fails"/"errs"/"leaks" > 0 eller avbryter
# med ett felmeddelande. Utan flagga skrivs bara tester med fel ut, plus en slutrad;
# med -v skrivs allt ut.
cd "$(dirname "$0")" || exit 1
VERBOSE=0; [ "$1" = "-v" ] && VERBOSE=1
FEL=0; ANTAL=0
for t in grid-och-kartor runt-jorden floder-och-sjoar poler uppspelning boning produktion resurser forrad byggnader arbetare forskning strid anfallsbesked distans forskansning vagar rorelse vagval utrustning granser turstart relationer overlata forstora fastning ansprak platsbyte ockupation sate anspraksgrans matbrist kustvatten kustfiske gransvarning kontrollzon utflyttning turlogg kanot moderboning hamn galar resursmangd hamnlandning sikt stenmur lakning kicka ansprakslut uppdatering hamnsida byrakrati sjovag stadsord boningsruta teknologitrad civs startavstand murar enhetsnamn kontinenter egenboning boningsmat dackskytt enhetstak handel murbracka fastningshalsa dator bibliotek byte spjutbonus balans skada priser hoplit resurskalla tillvaxt enheter moduler oppna-spel; do
  ANTAL=$((ANTAL + 1))
  UT=$(node "$t.mjs" 2>&1); KOD=$?
  if [ "$VERBOSE" = 1 ]; then echo "== $t"; echo "$UT"; fi
  [ "$VERBOSE" = 0 ] && echo "$UT" | grep "HOPPAR ÖVER"   # t.ex. ingen webbläsare: syns alltid
  if [ $KOD -ne 0 ] || echo "$UT" | grep -qE "(bad|fails|errs|leaks):? *[1-9]"; then
    FEL=$((FEL + 1))
    if [ "$VERBOSE" = 0 ]; then echo "== $t (FEL)"; echo "$UT" | tail -20; fi
  fi
done
if [ $FEL -eq 0 ]; then echo "Alla $ANTAL tester OK"; else echo "$FEL av $ANTAL tester har fel"; exit 1; fi
