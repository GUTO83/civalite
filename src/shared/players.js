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

// Speltempo (Gustafs önskemål 2026-12-13): väljs när spelet skapas och visar hur snabbt dragen väntas komma.
// max = högsta snittid per drag (sekunder) som passar; den som går med i ett spel där ens snitt inte passar får en varning.
export const GAME_TEMPOS = {
  alert: { name: "Var på tå", text: "snitt per drag högst 1 timme", max: 3600 },
  soon: { name: "Så snart du kan", text: "snitt per drag 1 timme till 1 dygn", max: 86400 },
  week: { name: "Ses nästa vecka", text: "snitt per drag över 1 dygn", max: Infinity },
};
export const DEFAULT_TEMPO = "soon";

// Vilket tempo en snittid hör till
export const tempoOf = seconds => Object.keys(GAME_TEMPOS).find(t => seconds <= GAME_TEMPOS[t].max);

// Passar kontots snittid ({ seconds } eller null) spelets tempo? Utan snitt, eller spel utan tempo: passar alltid.
export const tempoFits = (tempo, turnTime) => !GAME_TEMPOS[tempo] || !turnTime || tempoOf(turnTime.seconds) === tempo;
