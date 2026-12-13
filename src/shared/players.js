// Spelarnas namn i lobbyn (samma regel på servern och i webbläsaren)
export const PLAYER_NAME_MAX = 20;

// Rensar ett namn som spelaren skrivit: inga styrtecken, enkla mellanslag, högst PLAYER_NAME_MAX tecken
export function cleanPlayerName(name) {
  return [...String(name ?? "").replace(/[\u0000-\u001f\u007f-\u009f]/g, "").replace(/\s+/g, " ").trim()]
    .slice(0, PLAYER_NAME_MAX).join("").trim();
}

// Snittid per drag som text (Gustafs önskemål 2026-12-13): i timmar, men i dygn när den är över ett dygn
export function formatTurnTime(seconds) {
  const hours = seconds / 3600;
  const [value, unit] = hours > 24 ? [hours / 24, "dygn"] : [hours, "timmar"];
  return `${value.toFixed(1).replace(".", ",")} ${unit}`;
}
