// One drawn icon set for the whole page, so every device shows the same thing.
// Lines are stroked in the current text colour; anything with class "f" is filled with it.

const HEART = 'M12 21s-7.5-4.6-9.6-9.4C.9 8 3 4 6.8 4c2.1 0 3.9 1.1 5.2 3 1.3-1.9 3.1-3 5.2-3 3.8 0 5.9 4 4.4 7.6C19.5 16.4 12 21 12 21z';
const FACE = '<circle cx="12" cy="12" r="9.2"/>';
const EYES = '<circle class="f" cx="8.8" cy="10.2" r="1.25"/><circle class="f" cx="15.2" cy="10.2" r="1.25"/>';
const SMILE = '<path d="M8 14.3c1 1.8 2.4 2.6 4 2.6s3-.8 4-2.6"/>';
const FROWN = '<path d="M8.3 16.6c.9-1.6 2.2-2.3 3.7-2.3s2.8.7 3.7 2.3"/>';

const ICONS = {
  // Pop-ups
  sparkle: '<path class="f" d="M11 3l2 6.5L19.5 11.5 13 13.5l-2 6.5-2-6.5L2.5 11.5 9 9.5z"/><path class="f" d="M19 2l.8 2.2L22 5l-2.2.8L19 8l-.8-2.2L16 5l2.2-.8z"/>',
  alert: '<path d="M12 3.5v10" stroke-width="3.6"/><circle class="f" cx="12" cy="19.5" r="2"/>',
  hand: '<path d="M7 12.5V6.5a1.5 1.5 0 0 1 3 0V11m0 0V4.5a1.5 1.5 0 0 1 3 0V11m0 0V5.5a1.5 1.5 0 0 1 3 0V12m0 0V8.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.2a6 6 0 0 1-4.6-2.2l-3.6-4.4a1.5 1.5 0 0 1 2.3-1.9L7 13.6"/>',
  flame: '<path class="f" d="M12 2c1 3.5 5 5.5 5 10.5a5 5 0 0 1-10 0c0-1.8.7-3 1.6-4 .3 1.4 1 2.2 1.9 2.5C10 8 10.5 4.5 12 2z"/>',
  spin: '<path d="M20.5 12a8.5 8.5 0 1 1-2.8-6.3"/><path d="M20.5 3.5v5h-5"/>',
  anger: '<path stroke-width="2.8" d="M9 4v3a2 2 0 0 1-2 2H4M15 4v3a2 2 0 0 0 2 2h3M9 20v-3a2 2 0 0 0-2-2H4M15 20v-3a2 2 0 0 1 2-2h3"/>',
  heart: `<path class="f" d="${HEART}"/>`,
  zzz: '<path stroke-width="2.4" d="M4 6h7l-7 8h7M14.5 12.5h5.5l-5.5 6.5h5.5"/>',
  burst: '<path class="f" d="M12 1l2.6 5.6L20.5 4l-1.9 6 5.4 2-5.4 2.3 2 5.7-5.9-2.4L12 23l-2.7-5.4L3.4 20l2-5.7L0 12l5.4-2L3.5 4l5.9 2.6z"/>',
  party: '<path class="f" d="M3 21l4.8-12.5 7.7 7.7z"/><path d="M13.5 4.5l1 2M18.5 3v3M19.5 9.5l2.5-1M17 13h3.5M10.5 3.5l.5 1.5"/>',
  music: '<path d="M9 18V5.5l11-2.3V16"/><circle class="f" cx="6.3" cy="18" r="2.8"/><circle class="f" cx="17.3" cy="16" r="2.8"/>',

  // Reaction buttons
  landing: '<path stroke-width="2.4" d="M12 2.5v10.5M7 8.5l5 5 5-5"/><path d="M3 20.5h18M6.5 17.5l-2.5-2.5M17.5 17.5l2.5-2.5"/>',
  rocket: '<path d="M12 2.5c3 2.5 4.5 6 4.5 9.8V16h-9v-3.7c0-3.8 1.5-7.3 4.5-9.8z"/><circle class="f" cx="12" cy="9.3" r="1.7"/><path d="M7.5 12.5l-3 3v3.3l3-1.6M16.5 12.5l3 3v3.3l-3-1.6M10 19l2 3 2-3"/>',
  happy: FACE + EYES + SMILE,
  love: `${FACE}<path class="f" transform="translate(6.2 7.3) scale(.22)" d="${HEART}"/><path class="f" transform="translate(12.5 7.3) scale(.22)" d="${HEART}"/>${SMILE}`,
  think: `${FACE}${EYES}<path d="M13.6 7.3l3.2-.9M9.5 15.8h4.5"/>`,
  surprised: `${FACE}${EYES}<circle cx="12" cy="15.6" r="1.9"/>`,
  wink: `${FACE}<circle class="f" cx="8.8" cy="10.2" r="1.250"/><path d="M13.8 10.2h3"/>${SMILE}`,
  sad: `${FACE}${EYES}${FROWN}`,
  angry: `${FACE}<path d="M7.3 8.2l3.2 1.6M16.7 8.2l-3.2 1.6"/><circle class="f" cx="8.8" cy="11.6" r="1.2"/><circle class="f" cx="15.2" cy="11.6" r="1.2"/>${FROWN}`,
  sleepy: `${FACE}<path d="M7.3 11h3M13.7 11h3M10.5 15.6h3"/>`,
};
ICONS.wave = ICONS.hand;
ICONS.celebrate = ICONS.party;
ICONS.dance = ICONS.music;
ICONS.flyby = ICONS.rocket;

// Colours for the pop-ups that float off the character. Anything not listed takes the accent colour.
export const TINT = {
  heart: '#ff5fa2', anger: '#ff4d3d', alert: '#ffd23e', sparkle: '#ffe27a', zzz: '#8fd0ff', burst: '#ffb02e',
  party: '#ffc04d', music: '#7fe3c0', wink: '#ffd23e', hand: '#ffd9a8',
};

export function icon(name) {
  const body = ICONS[name];
  if (!body) return '';
  return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}
