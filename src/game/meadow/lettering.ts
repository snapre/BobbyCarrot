// Original brush lettering in a 100-unit cap height. Each stamp has its own
// angle and pressure. Small tapered marks fan out along the cut of the brush.
const letters = {
  B: 'M0 8Q44 -6 66 6C95 20 81 38 63 46C105 50 96 84 65 94Q44 101 5 98L4 28L0 29Z M30 23L30 41Q52 37 52 27Q52 20 30 23Z M30 59L30 78C74 76 72 52 30 59Z',
  O: 'M38 3C73 -8 99 13 95 49C92 86 69 103 39 100C12 100 -4 77 2 49Q9 10 38 3Z M34 37C27 55 30 76 44 77C58 79 67 61 66 44C65 17 43 18 34 37Z',
  Y: 'M-3 9L27 0Q37 19 47 33L77 -2L101 9Q78 39 58 58L46 100L18 96L30 55Q10 34 -3 9Z',
  C: 'M97 16L78 40C56 21 32 27 30 55C30 80 58 84 79 64L96 82C65 117 -4 107 1 53Q4 10 43 2Q74 -4 97 16Z',
  A: 'M-4 93Q13 43 36 1L70 4Q83 43 103 95L73 100L67 80L31 82L25 99Z M40 60L61 58L51 29Z',
  R: 'M0 4Q63 -6 78 14C92 33 84 55 61 62Q77 75 98 85L77 103L31 70L32 98L3 99Z M30 25L30 48C69 43 66 19 30 25Z',
  T: 'M-2 5L108 0L107 28L68 30L65 99L35 98L37 30L0 32Z',
};

// Tiny slits follow the travel of each stroke and expose the paper behind it.
const grain = {
  B: 'M8 94L7 45L10 70Z M17 5Q78 -3 79 24Q72 2 17 5Z M47 52Q90 46 87 72Q87 49 47 52Z M23 81L36 82L20 84Z M7 7L19 6L7 9Z',
  O: 'M5 65Q8 7 47 4Q15 10 5 65Z M89 55Q82 95 42 97Q79 92 89 55Z M24 56Q26 25 48 20Q27 29 24 56Z',
  Y: 'M7 13Q19 34 36 44Q20 37 7 13Z M64 46L92 12L80 30Z M30 90L35 59L34 79Z',
  C: 'M5 63Q1 8 53 6Q8 11 5 63Z M31 82Q56 95 85 77Q59 99 31 82Z M78 27L89 16L84 24Z',
  A: 'M6 84L39 9L18 61Z M64 9Q72 37 91 82Q80 50 64 9Z M31 71L49 69L42 71Z',
  R: 'M8 93L6 18L10 58Z M22 7Q81 0 81 35Q78 4 22 7Z M48 64L83 91L66 81Z',
  T: 'M2 10L91 4L56 8Z M40 88L42 21L44 56Z M62 69L61 94L59 81Z',
};

export function gameWordmark(): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 640 200');
  svg.setAttribute('aria-label', 'Bobby Carrot');
  svg.setAttribute('role', 'img');

  let seed = 67;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function bristles(x: number, y: number, width: number, angle = 0) {
    let tips = '';
    for (let i = 0; i < width; i += 1 + Math.floor(rand() * 3)) {
      const reach = Math.floor(rand() * 11);
      tips += `M${i} -8l${rand() < 0.6 ? -2 : 0} ${8 + reach}l${2 + Math.floor(rand() * 6)} -${8 + reach}Z`;
    }
    return `<path transform="translate(${x} ${y}) rotate(${angle})" d="${tips}"/>`;
  }
  const stroke = {
    B: () => bristles(5, 97, 22),
    Y: () => bristles(18, 95, 27, 9) + bristles(97, 8, 16, 210),
    A: () => bristles(-2, 92, 26, 12) + bristles(74, 98, 28, -9),
    R: () => bristles(3, 98, 29) + bristles(79, 101, 21, -44),
    C: () => bristles(80, 37, 24, -52) + bristles(94, 81, 21, -134),
    T: () => bristles(35, 98, 28) + bristles(106, 26, 24, -90),
    O: () => '<path d="M0 61Q-6 1 55 0Q2 4 0 61Z M1 70Q-2 28 23 15Q2 39 1 70Z M55 98Q103 87 97 31Q104 88 55 98Z"/>',
  };
  function stamp(letter: keyof typeof letters, x: number, y: number, turn: number, w: number, h: number) {
    return `<g transform="translate(${x} ${y}) scale(${w} ${h}) rotate(${turn} 50 50)">
      <path fill-rule="evenodd" d="${letters[letter]} ${grain[letter]}"/>${stroke[letter]()}</g>`;
  }
  svg.innerHTML = `<g fill="#382635">
    ${stamp('B', 49, 7, -6, 1.1, 0.845)}
    ${stamp('O', 160, 6, 1, 1.04, 0.875)}
    ${stamp('B', 272, 4, 3, 1.08, 0.865)}
    ${stamp('B', 382, 4, -4, 1.07, 0.855)}
    ${stamp('Y', 476, 8, 1, 1.13, 0.855)}
  </g><g fill="#c54868">
    ${stamp('C', 1, 106, -6, 0.98, 0.89)}
    ${stamp('A', 111, 109, -1, 0.935, 0.833)}
    ${stamp('R', 218, 108, 3, 0.935, 0.828)}
    ${stamp('R', 318, 106, -3, 0.92, 0.846)}
    ${stamp('O', 418, 105, 5, 0.996, 0.88)}
    ${stamp('T', 520, 98, 2, 1.03, 0.9)}
  </g>`;
  return svg;
}
