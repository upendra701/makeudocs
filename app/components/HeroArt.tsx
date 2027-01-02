/** A finished assignment on top of a passport photo sheet. Decoration only. */
export function HeroArt() {
  return (
    <svg aria-hidden="true" viewBox="0 0 460 400" className="mx-auto hidden w-full max-w-md lg:block">
      <defs>
        <g id="hero-photo">
          <rect width="52" height="67" fill="#fff" stroke="#94a3b8" />
          <rect x="4" y="4" width="44" height="59" fill="#bfdbfe" />
          <circle cx="26" cy="27" r="10" fill="#1e3a8a" />
          <path d="M9 63c1-14 8-21 17-21s16 7 17 21z" fill="#1e3a8a" />
        </g>
      </defs>

      <g transform="translate(196 40) rotate(7)">
        <rect width="250" height="165" rx="3" fill="#fff" stroke="#cbd5e1" />
        <g transform="translate(12 12)"><use href="#hero-photo" x="0" y="0" /><use href="#hero-photo" x="58" y="0" /><use href="#hero-photo" x="116" y="0" /><use href="#hero-photo" x="174" y="0" /><use href="#hero-photo" x="0" y="74" /><use href="#hero-photo" x="58" y="74" /><use href="#hero-photo" x="116" y="74" /><use href="#hero-photo" x="174" y="74" /></g>
      </g>

      <g transform="translate(40 66) rotate(-4)">
        <rect x="5" y="7" width="226" height="312" rx="4" fill="#1e3a8a" opacity=".12" />
        <rect width="226" height="312" rx="4" fill="#fff" stroke="#cbd5e1" />
        <path d="M26 36h112" stroke="#0f172a" strokeWidth="11" strokeLinecap="round" />
        <path d="M26 62h70" stroke="#94a3b8" strokeWidth="6" strokeLinecap="round" />
        <path d="M26 94h174M26 110h174M26 126h138" stroke="#cbd5e1" strokeWidth="6" strokeLinecap="round" />
        <rect x="26" y="148" width="174" height="84" fill="#eff6ff" />
        <path d="M44 218v-22M72 218v-38M100 218v-30M128 218v-50M156 218v-42M184 218v-58" stroke="#2563eb" strokeWidth="13" />
        <path d="M26 256h174M26 272h174M26 288h94" stroke="#cbd5e1" strokeWidth="6" strokeLinecap="round" />
      </g>

      <g transform="translate(206 282)">
        <rect width="216" height="66" rx="12" fill="#0f172a" />
        <circle cx="35" cy="33" r="15" fill="#22c55e" />
        <path d="m28 33 5 5 9-10" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <text x="62" y="29" fill="#fff" fontSize="15" fontWeight="600">Assignment.pdf</text>
        <text x="62" y="48" fill="#cbd5e1" fontSize="13">Ready to submit</text>
      </g>
    </svg>
  );
}
