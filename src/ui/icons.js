'use strict';
(function () {
/* Stroke icons (24px grid). Each value is the inner SVG markup. */
const ICON_PATHS = {
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  box: '<path d="M12 2.8l8.5 4.7v9L12 21.2l-8.5-4.7v-9z"/><path d="M3.5 7.5L12 12l8.5-4.5M12 12v9.2"/>',
  code: '<path d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15"/>',
  chip: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/><path d="M9.5 3v3.5M14.5 3v3.5M9.5 17.5V21M14.5 17.5V21M3 9.5h3.5M3 14.5h3.5M17.5 9.5H21M17.5 14.5H21"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>',
  doc: '<path d="M6.5 3h7.5l4 4v14h-11.5z"/><path d="M14 3v4h4M9.5 12h5M9.5 16h5"/>',
  all: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  mods: '<path d="M12 3l8 4.5-8 4.5-8-4.5z"/><path d="M4 12l8 4.5 8-4.5M4 16.5L12 21l8-4.5"/>',
  install: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M4.5 19.5h15"/>',
  folder: '<path d="M3.5 6.5a1.5 1.5 0 0 1 1.5-1.5h4.2l2 2.2H19a1.5 1.5 0 0 1 1.5 1.5v9.3A1.5 1.5 0 0 1 19 19.5H5a1.5 1.5 0 0 1-1.5-1.5z"/>',
  shield: '<path d="M12 3l7.5 3v5.5c0 4.5-3.2 8.2-7.5 9.5-4.3-1.3-7.5-5-7.5-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.1"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.6-4.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  external: '<path d="M14 4.5h5.5V10M19.5 4.5L11 13"/><path d="M17.5 14v4.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1H10"/>',
  open: '<path d="M3.5 6.5a1.5 1.5 0 0 1 1.5-1.5h4.2l2 2.2H19a1.5 1.5 0 0 1 1.5 1.5v1.8"/><path d="M3.5 18.5l2.6-7.2a1.5 1.5 0 0 1 1.4-1h13.2l-2.8 8.2H3.5z"/>',
  pencil: '<path d="M4.5 19.5l1-4L16 5a2 2 0 0 1 3 3L8.5 18.5z"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.3v.1"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4.2h-4.2"/>',
  crystal: '<path d="M12 2.5l5 6.5-5 12.5L7 9z"/><path d="M7 9h10M12 2.5V21.5"/>',
  tactics: '<path d="M12 3l8.5 5v8L12 21l-8.5-5V8z"/><path d="M3.5 8L12 13l8.5-5M12 13v8"/><path d="M7.7 5.5L16.3 10.5"/>',
  play: '<path d="M8 5.5v13l10-6.5z"/>',
  heart: '<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>',
  soundOn: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  soundOff: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  palette: '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.3 0 2-.9 2-1.9 0-1.3-1.2-1.7-1.2-2.9 0-1 .8-1.7 1.8-1.7h2.3a3.6 3.6 0 0 0 3.6-3.6C20.5 6.6 16.7 3.5 12 3.5z"/><circle cx="7.7" cy="11.2" r="1.2"/><circle cx="10.2" cy="7.6" r="1.2"/><circle cx="14.6" cy="7.6" r="1.2"/>',
  wrench: '<path d="M14.6 4.2a4.6 4.6 0 0 0-5.8 5.8L3.7 15.1a1.9 1.9 0 0 0 2.7 2.7l5.1-5.1a4.6 4.6 0 0 0 5.8-5.8l-2.9 2.9-2.4-.5-.5-2.4z"/>',
  shirt: '<path d="M8.5 3.5L4 6v4.2l2.5.8V20.5h11V11l2.5-.8V6l-4.5-2.5c-.6 1.4-1.9 2.3-3.5 2.3S9.1 4.9 8.5 3.5z"/>',
  up: '<path d="M6.5 14.5L12 9l5.5 5.5"/>',
  down: '<path d="M6.5 9.5L12 15l5.5-5.5"/>',
  order: '<path d="M8 5v14M5 8l3-3 3 3M16 19V5M13 16l3 3 3-3"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
};

const GEM = '<svg class="ic" width="SZ" height="SZ" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="gemA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4c4"/><stop offset=".5" stop-color="#e8c869"/><stop offset="1" stop-color="#a77d1f"/></linearGradient><linearGradient id="gemB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3d985"/><stop offset="1" stop-color="#8a6416"/></linearGradient></defs><path d="M12 1.8l5.4 7L12 22.2 6.6 8.8z" fill="url(#gemA)"/><path d="M12 1.8l5.4 7H12z" fill="#fff6d0" opacity=".55"/><path d="M12 8.8h5.4L12 22.2z" fill="url(#gemB)" opacity=".85"/><path d="M6.6 8.8h10.8M12 1.8v20.4" stroke="#6b4c0e" stroke-width=".6" opacity=".5"/><path d="M12 1.8l5.4 7L12 22.2 6.6 8.8z" fill="none" stroke="#fff1b8" stroke-width=".7" opacity=".7"/></svg>';

function icon(name, size = 18, extra = '') {
  if (name === 'gem') return GEM.replace(/SZ/g, Math.round(size * 1.2));
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${ICON_PATHS[name] || ''}</svg>`;
}

/* The FFX-2 style selection cursor, sharpened. */
function cursorArrow(cls = '') {
  return `<svg class="cursor ${cls}" width="15" height="11" viewBox="0 0 22 16" aria-hidden="true"><defs><linearGradient id="cg" x1="0" x2="1"><stop offset="0" stop-color="#fff6c4"/><stop offset=".55" stop-color="#e8c869"/><stop offset="1" stop-color="#b8902c"/></linearGradient></defs><path d="M0 1.2L22 8 0 14.8 5.6 8z" fill="url(#cg)"/></svg>`;
}

/* Patreon mark (circle + bar). */
const PATREON_MARK = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="15" cy="9.5" r="6.5" fill="#fff"/><rect x="2.5" y="3" width="3.6" height="18" fill="#fff"/></svg>';

/* Flags (20×14), simplified for small sizes. */
const FLAGS = {
  en: '<svg class="flag" width="20" height="14" viewBox="0 0 60 42" aria-hidden="true"><clipPath id="fuk"><rect width="60" height="42" rx="4"/></clipPath><g clip-path="url(#fuk)"><rect width="60" height="42" fill="#012169"/><path d="M0 0L60 42M60 0L0 42" stroke="#fff" stroke-width="9"/><path d="M0 0L60 42M60 0L0 42" stroke="#C8102E" stroke-width="3.5"/><path d="M30 0V42M0 21H60" stroke="#fff" stroke-width="13"/><path d="M30 0V42M0 21H60" stroke="#C8102E" stroke-width="7.5"/></g></svg>',
  ja: '<svg class="flag" width="20" height="14" viewBox="0 0 60 42" aria-hidden="true"><rect width="60" height="42" rx="4" fill="#fff"/><circle cx="30" cy="21" r="12.6" fill="#BC002D"/></svg>',
  zh: '<svg class="flag" width="20" height="14" viewBox="0 0 60 42" aria-hidden="true"><rect width="60" height="42" rx="4" fill="#DE2910"/><g fill="#FFDE00"><path d="M10.5 5.2l2.1 6.4h6.7l-5.4 3.9 2.1 6.4-5.5-4-5.4 4 2-6.4-5.4-3.9h6.7z"/><circle cx="22" cy="4.8" r="1.6"/><circle cx="25.5" cy="9.3" r="1.6"/><circle cx="25.5" cy="15.2" r="1.6"/><circle cx="22" cy="19.6" r="1.6"/></g></svg>',
  de: '<svg class="flag" width="20" height="14" viewBox="0 0 60 42" aria-hidden="true"><clipPath id="fde"><rect width="60" height="42" rx="4"/></clipPath><g clip-path="url(#fde)"><rect width="60" height="14" fill="#000"/><rect y="14" width="60" height="14" fill="#DD0000"/><rect y="28" width="60" height="14" fill="#FFCE00"/></g></svg>',
  es: '<svg class="flag" width="20" height="14" viewBox="0 0 60 42" aria-hidden="true"><clipPath id="fes"><rect width="60" height="42" rx="4"/></clipPath><g clip-path="url(#fes)"><rect width="60" height="42" fill="#AA151B"/><rect y="10.5" width="60" height="21" fill="#F1BF00"/></g></svg>',
  ko: '<svg class="flag" width="20" height="14" viewBox="0 0 60 42" aria-hidden="true"><clipPath id="fko"><rect width="60" height="42" rx="4"/></clipPath><g clip-path="url(#fko)"><rect width="60" height="42" fill="#fff"/><g transform="translate(30 21) rotate(33.69)"><circle r="10.5" fill="#0047A0"/><path d="M-10.5 0A10.5 10.5 0 0 1 10.5 0A5.25 5.25 0 0 0 0 0A5.25 5.25 0 0 1 -10.5 0Z" fill="#CD2E3A"/></g><g fill="#000"><g transform="translate(14.61 10.74) rotate(303.69)"><rect x="-6.0" y="-4.00" width="12" height="2.0"/><rect x="-6.0" y="-1.00" width="12" height="2.0"/><rect x="-6.0" y="2.00" width="12" height="2.0"/></g><g transform="translate(45.39 31.26) rotate(123.69)"><rect x="-6.0" y="-4.00" width="5.50" height="2.0"/><rect x="0.50" y="-4.00" width="5.50" height="2.0"/><rect x="-6.0" y="-1.00" width="5.50" height="2.0"/><rect x="0.50" y="-1.00" width="5.50" height="2.0"/><rect x="-6.0" y="2.00" width="5.50" height="2.0"/><rect x="0.50" y="2.00" width="5.50" height="2.0"/></g><g transform="translate(45.39 10.74) rotate(56.31)"><rect x="-6.0" y="-4.00" width="5.50" height="2.0"/><rect x="0.50" y="-4.00" width="5.50" height="2.0"/><rect x="-6.0" y="-1.00" width="12" height="2.0"/><rect x="-6.0" y="2.00" width="5.50" height="2.0"/><rect x="0.50" y="2.00" width="5.50" height="2.0"/></g><g transform="translate(14.61 31.26) rotate(236.31)"><rect x="-6.0" y="-4.00" width="12" height="2.0"/><rect x="-6.0" y="-1.00" width="5.50" height="2.0"/><rect x="0.50" y="-1.00" width="5.50" height="2.0"/><rect x="-6.0" y="2.00" width="12" height="2.0"/></g></g></g></svg>',
  fr: '<svg class="flag" width="20" height="14" viewBox="0 0 60 42" aria-hidden="true"><clipPath id="ffr"><rect width="60" height="42" rx="4"/></clipPath><g clip-path="url(#ffr)"><rect width="20" height="42" fill="#002654"/><rect x="20" width="20" height="42" fill="#fff"/><rect x="40" width="20" height="42" fill="#ED2939"/></g></svg>',
  pt: '<svg class="flag" width="20" height="14" viewBox="0 0 60 42" aria-hidden="true"><clipPath id="fpt"><rect width="60" height="42" rx="4"/></clipPath><clipPath id="fptc"><circle cx="30" cy="21" r="9.5"/></clipPath><g clip-path="url(#fpt)"><rect width="60" height="42" fill="#009C3B"/><path d="M6 21 30 4.5 54 21 30 37.5z" fill="#FFDF00"/><circle cx="30" cy="21" r="9.5" fill="#002776"/><path d="M19 18.6Q30 15.2 41 22.6" stroke="#fff" stroke-width="2.4" fill="none" clip-path="url(#fptc)"/></g></svg>',
  ru: '<svg class="flag" width="20" height="14" viewBox="0 0 60 42" aria-hidden="true"><clipPath id="fru"><rect width="60" height="42" rx="4"/></clipPath><g clip-path="url(#fru)"><rect width="60" height="14" fill="#fff"/><rect y="14" width="60" height="14" fill="#0039A6"/><rect y="28" width="60" height="14" fill="#D52B1E"/></g></svg>',
};

window.MJIcons = { icon, cursorArrow, PATREON_MARK, FLAGS };
})();
