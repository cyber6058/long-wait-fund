// Draws an animal's face from its own listing fields, so a new entry gets a picture with no upload and no image service.
const COAT = {
  black: ['#2b2d36', '#4a4d59', '#6b6f7d'], white: ['#f7f5f0', '#e3ddd2', '#f3d9cf'], brown_tan: ['#b57a45', '#8c5a2f', '#e9cda6'],
  grey: ['#8f98a6', '#6d7684', '#c9cfd8'], orange: ['#e5953f', '#c26f1f', '#f9dcb2'], patterned: ['#c9a57a', '#4a3b33', '#f4e8d6'],
};
export function portrait(a) {
  const [base, dark, light] = COAT[a.coat] || COAT.patterned, old = a.age_months > 84, young = a.age_months < 6, dog = a.species !== 'cat';
  const ey = young ? 53 : 51, er = young ? 5.6 : 4.4, line = a.coat === 'white' ? '#b9b0a1' : dark, eye = a.coat === 'black' ? '#f0c96a' : '#26222a';
  const muzzle = old ? '#efece6' : light, pat = a.coat === 'patterned', p = [];
  if (dog) {
    const up = ['shepherd_herding', 'husky_working'].includes(a.breed) || (a.breed === 'small_toy');
    const long = ['hound', 'retriever'].includes(a.breed);
    if (up) p.push(`<path d="M27 42 L23 11 Q36 14 45 30Z M73 42 L77 11 Q64 14 55 30Z" fill="${dark}"/><path d="M30 34 L28 19 Q35 22 39 30Z M70 34 L72 19 Q65 22 61 30Z" fill="${light}" opacity=".55"/>`);
    p.push(`<path d="M50 20 C70 20 78 36 77 52 C76 70 66 84 50 84 C34 84 24 70 23 52 C22 36 30 20 50 20Z" fill="${base}"/>`);
    if (pat) p.push(`<path d="M52 20 C70 20 78 36 77 52 C77 58 75 62 71 63 C60 62 54 50 53 38Z" fill="${dark}"/>`);
    p.push(`<path d="M50 24 C54 36 53 46 60 56 C68 60 66 82 50 82 C34 82 32 60 40 56 C47 46 46 36 50 24Z" fill="${muzzle}" opacity="${old || pat || a.coat === 'black' ? .92 : .75}"/>`);
    if (!up) { const L = long ? 70 : 54; p.push(`<path d="M33 24 C20 20 11 34 13 ${L - 8} C14 ${L + 4} 24 ${L + 3} 26 ${L - 8} C28 44 32 36 38 29Z M67 24 C80 20 89 34 87 ${L - 8} C86 ${L + 4} 76 ${L + 3} 74 ${L - 8} C72 44 68 36 62 29Z" fill="${dark}"/>`); }
    p.push(`<path d="M42.5 61 Q50 56.5 57.5 61 Q56 68 50 69 Q44 68 42.5 61Z" fill="#26222a"/><path d="M50 69 V73 M50 73 Q45 78 40 75 M50 73 Q55 78 60 75" stroke="#26222a" stroke-width="2" fill="none" stroke-linecap="round"/>`);
  } else {
    p.push(`<path d="M24 46 L22 13 Q36 18 46 30Z M76 46 L78 13 Q64 18 54 30Z" fill="${base}"/><path d="M28 36 L27 21 Q35 25 40 31Z M72 36 L73 21 Q65 25 60 31Z" fill="#e8a79a"/>`);
    p.push(`<path d="M50 25 C72 25 82 40 81 55 C80 73 66 82 50 82 C34 82 20 73 19 55 C18 40 28 25 50 25Z" fill="${base}"/>`);
    if (pat) p.push(`<path d="M50 25 C72 25 82 40 81 55 C80 60 77 62 73 61 C60 58 54 42 50 25Z" fill="${dark}"/><path d="M22 44 C28 32 38 27 46 26 C44 36 36 46 22 50Z" fill="#dd8f45"/>`);
    if (['orange', 'grey', 'brown_tan'].includes(a.coat)) p.push(`<path d="M50 28 V39 M41 29 L43 38 M59 29 L57 38 M21 56 L31 58 M22 65 L32 64 M79 56 L69 58 M78 65 L68 64" stroke="${dark}" stroke-width="3.2" stroke-linecap="round"/>`);
    p.push(`<ellipse cx="43" cy="68" rx="9.5" ry="7.5" fill="${muzzle}"/><ellipse cx="57" cy="68" rx="9.5" ry="7.5" fill="${muzzle}"/><path d="M46 61 H54 L50 66Z" fill="#c9706a"/><path d="M50 66 Q49 72 44 71 M50 66 Q51 72 56 71" stroke="#26222a" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M33 66 L13 63 M33 70 L14 73 M67 66 L87 63 M67 70 L86 73" stroke="${line}" stroke-width="1.3" stroke-linecap="round"/>`);
  }
  for (const x of dog ? [36.5, 63.5] : [35.5, 64.5]) {
    if (!dog) p.push(`<ellipse cx="${x}" cy="${ey}" rx="${er + 1.8}" ry="${er + .8}" fill="${a.coat === 'black' ? '#f0c96a' : '#d9d98a'}"/><ellipse cx="${x}" cy="${ey}" rx="${young ? 3.6 : 2.2}" ry="${er}" fill="#26222a"/>`);
    else p.push(`<circle cx="${x}" cy="${ey}" r="${er}" fill="${a.coat === 'black' || pat && x > 50 ? '#f0c96a' : eye}"/><circle cx="${x}" cy="${ey}" r="${er * .62}" fill="#26222a"/>`);
    p.push(`<circle cx="${x + 1.5}" cy="${ey - 1.8}" r="1.3" fill="#fff"/>`);
  }
  return `<svg width="100" height="100" viewBox="0 0 100 100" aria-hidden="true" focusable="false">${p.join('')}</svg>`;
}
