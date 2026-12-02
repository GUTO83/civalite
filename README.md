# Civalite

Ett strategispel i webbläsaren, inspirerat av Civilization, för 2–4 spelare som gör sina drag när det passar dem.
3D-grafik i lågpolygonstil med [three.js](https://threejs.org). Partierna sparas i Supabase (projektet `civalite`).

Spelet: https://guto83.github.io/civalite/

## Struktur

```
index.html              sidan (startsida, nytt spel, spelvy)
src/shared/             regler och kartgenerator – körs både i webbläsaren och på servern
  hex.js                hexmatematik (axiella koordinater)
  rng.js                seedad slump och brus
  mapgen.js             kartgenerator: former, storlekar, startplatser
  game.js               spelets tillstånd och regler: skapa/starta parti, synlighet, förflyttning, turer
  civs.js               civilisationer (Sverige, England, Ryssland, Rom)
src/client/             webbläsaren
  main.js               växlar mellan sidorna
  api.js                anrop till servern (anonym inloggning via Supabase)
  newgame.js            valen för nytt spel
  gameview.js           spelvyn
  render/               3D: scen, terräng och moln, modeller för enheter och städer
supabase/functions/game/ servern (Edge Function): partier, lobby, förflyttning och turbyte
```

Servern är den enda som läser och skriver tabellerna, och den skickar bara det en spelare
får se (fog of war). Den driftsätts med `src/shared` bredvid sig, så att reglerna är samma kod.

Ingen byggprocess: filerna körs direkt som ES-moduler.

## Köra lokalt

Starta valfri statisk webbserver i mappen, till exempel:

```
npx serve .
```

och öppna adressen den skriver ut.
