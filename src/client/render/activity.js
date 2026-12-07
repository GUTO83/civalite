// Hur ofta scenen ritas (Gustafs önskemål 2026-12-07, för att spara batteri). Scenen ritas för fullt bara när något
// rör sig: kameran, en pjäs som går, en engångsrörelse eller när man rör vid skärmen. Annars ritas den glest, så att
// vatten, viloanimationer och facklor ändå lever lite. Skuggorna räknas om när pjäser rör sig, annars bara ibland.
// wake(sekunder): rita för fullt så länge; moving: pjäser flyttas, så skuggorna räknas om i varje bild.
let awakeUntil = 0, movingUntil = 0;
export function wake(seconds = 0.5, moving = false) {
  const until = performance.now() + seconds * 1000;
  if (until > awakeUntil) awakeUntil = until;
  if (moving && until > movingUntil) movingUntil = until;
}
export const isAwake = () => performance.now() < awakeUntil;
export const isMoving = () => performance.now() < movingUntil;
