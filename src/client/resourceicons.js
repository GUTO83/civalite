// Ikoner för resurserna (boningsfönstret): enkla platta bilder i resursens färg, 24×24
const SVG = body => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
export const RESOURCE_ICONS = {
  // stock med årsringar
  wood: SVG(`<rect x="3" y="8" width="15" height="9" rx="1.5" fill="#a0703f"/>
    <ellipse cx="18" cy="12.5" rx="3.2" ry="4.5" fill="#d9a86a"/><ellipse cx="18" cy="12.5" rx="1.6" ry="2.3" fill="none" stroke="#a0703f" stroke-width="1"/>`),
  // kärve
  wheat: SVG(`<path d="M12 22V9M12 15l-4-5M12 15l4-5" stroke="#c99a2e" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <g fill="#e0bd4f"><ellipse cx="12" cy="5.5" rx="2" ry="3.4"/><ellipse cx="7.4" cy="8.4" rx="1.8" ry="3" transform="rotate(-35 7.4 8.4)"/>
    <ellipse cx="16.6" cy="8.4" rx="1.8" ry="3" transform="rotate(35 16.6 8.4)"/></g>`),
  // hjorthuvud med horn
  deer: SVG(`<path d="M8 3v4l-3-2M8 7l4 3 4-3M16 3v4l3-2" stroke="#c9a273" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path d="M9 10h6l-1.2 8.5a1.8 1.8 0 01-3.6 0z" fill="#9a6a3e"/><circle cx="12" cy="18.6" r="1.2" fill="#3a2718"/>`),
  // staplade stenar
  stone: SVG(`<ellipse cx="9" cy="17" rx="6" ry="3.6" fill="#8d8a82"/><ellipse cx="16.5" cy="17.5" rx="4.5" ry="3" fill="#a7a39a"/>
    <ellipse cx="12" cy="10.5" rx="4.6" ry="3.4" fill="#bdb9b0"/>`),
  // kantig flintskärva
  flint: SVG(`<path d="M12 2.5l6.5 7.5-3 11.5H8.5L5.5 10z" fill="#3f454d"/><path d="M12 2.5l-1.5 9 5 10" stroke="#6b737d" stroke-width="1.1" fill="none"/>`),
  // fisk
  horse: SVG(`<path d="M6 21.5l2-7.5c-1-3 .5-7 4-9l1.5-2.5 1 2.6c2.6.6 5 2.6 6 5.4l-2 1.6-2.6-1-1.4 2 1.5 8.4z" fill="#8a5a36"/><path d="M12.3 5.5c-1.6 2-2.4 4.4-2.2 7" stroke="#3d2a1b" stroke-width="1.6" fill="none" stroke-linecap="round"/>`),
  // kohuvud (boskap), samma form som Boskapsskötsel (Gustafs val 2026-12-22)
  cattle: SVG(`<path d="M8 8.5C3.5 9 1 6.5 2 2c1 3 3.2 4 7 4zM16 8.5c4.5.5 7-2 6-6.5-1 3-3.2 4-7 4z" fill="#a8734c"/>
      <path d="M7.5 10.5L3 11c.8 2 2.6 3 5 2.6zM16.5 10.5l4.5.5c-.8 2-2.6 3-5 2.6z" fill="#a8734c"/>
      <path d="M7 7.5Q12 4 17 7.5L15.5 17c1.2.8 1 4.5-3.5 4.5S7.3 17.8 8.5 17z" fill="#a8734c"/>
      <g fill="#2a1b12"><circle cx="9.8" cy="11" r="1.1"/><circle cx="14.2" cy="11" r="1.1"/><circle cx="10.5" cy="18.5" r="1"/><circle cx="13.5" cy="18.5" r="1"/></g>`),
  // två staplade tackor i bronsmedaljens färg (koppar)
  copper: SVG(`<path d="M3.5 20.5l1.6-4.5h7.8l1.6 4.5z" fill="#76471d"/><path d="M10 20.5l1.6-4.5h7.8l1.6 4.5z" fill="#905923"/>
    <path d="M6.6 15l1.6-4.5h7.6l1.6 4.5z" fill="#9d7043"/><path d="M8.2 10.5h7.6" stroke="#aa8961" stroke-width="1"/>`),
  fish: SVG(`<path d="M3 12c3-4.5 8.5-5.5 13-2.5l4.5-3v11l-4.5-3C11.5 17.5 6 16.5 3 12z" fill="#c9d6de"/><circle cx="7.5" cy="11.2" r="1" fill="#2a3640"/>`),
};
// Resurser i allmänhet: en korg med stock, sten och fisk (Gustafs val efter provbilder 2026-12-23), med samma
// luft till vänster som hammaren, så att symbolerna står i linje i boningens fönster
export const RESOURCES_ICON = SVG(`<g transform="translate(2.54 2.2) scale(.864)"><g transform="translate(1.150 0) scale(.9)"><g transform="translate(7.2 13.4) rotate(-32) scale(1)"><rect x="-2.1" y="-10.500" width="4.200" height="12" fill="#8f5d33"/><path d="M-.7-8v7M.9-6.500v6" stroke="#6e4524" stroke-width=".7"/><ellipse cx="0" cy="-10.500" rx="2.100" ry="1.250" fill="#dcae72"/><ellipse cx="0" cy="-10.500" rx=".95" ry=".55" fill="none" stroke="#8f5d33" stroke-width=".5"/></g><g transform="translate(17.3 13.4) rotate(24) scale(1.05)"><path d="M-2.600 1C-3-3-1.500-5.500-.7-7L-3-10.800c1.700.3 2.500.8 3 1.500.5-.7 1.300-1.200 3-1.500L.7-7C1.500-5.500 3-3 2.600 1z" fill="#cfe0ea"/><path d="M-1.300-3.200q1.300 1 2.600 0M-1.700-.9q1.700 1.200 3.400 0" fill="none" stroke="#8fa9b8" stroke-width=".7"/></g><g transform="translate(12.5 13.2) rotate(0) scale(0.95)"><path d="M-4.300 1l.7-4.600 3-2.400 3.400 1.400L4.300 1z" fill="#b4bac0"/><path d="M-3.600-3.600L0-2.200l2.800-2.400M0-2.200V1" fill="none" stroke="#7f868d" stroke-width=".8"/></g></g><path d="M2.900 14.700h18.200l-1.900 8H4.800z" fill="#c48f4c"/><path d="M3.900 17.300h16.200M4.500 20h15M8.700 14.700l.6 8M12 14.700v8M15.300 14.700l-.6 8" stroke="#7d5526" stroke-width=".9" fill="none"/><rect x="1.500" y="11.200" width="21" height="3.100" rx="1.100" fill="#dba85f"/></g>`);
