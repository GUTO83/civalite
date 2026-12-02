# Civalite

Ett strategispel i webbläsaren, inspirerat av Civilization, för 2–4 spelare som gör sina drag när det passar dem.
3D-grafik i lågpolygonstil med [three.js](https://threejs.org). Partier ska sparas i Supabase.

## Struktur

```
index.html              sidan (startsida, nytt spel, spelvy)
src/shared/             regler och kartgenerator – körs både i webbläsaren och på servern
  hex.js                hexmatematik (axiella koordinater)
  rng.js                seedad slump och brus
  mapgen.js             kartgenerator: former, storlekar, startplatser
  game.js               spelets tillstånd: skapa parti, synlighet
src/client/             webbläsaren
  main.js               växlar mellan sidorna
  newgame.js            valen för nytt spel
  gameview.js           spelvyn
  render/               3D: scen, terräng och moln, modeller för enheter och städer
```

Ingen byggprocess: filerna körs direkt som ES-moduler.

## Köra lokalt

Starta valfri statisk webbserver i mappen, till exempel:

```
npx serve .
```

och öppna adressen den skriver ut.
