// The floating objects of the page, drawn in SVG with gradients so they read as soft 3D without image files.

export function PaperPlane({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 120 96" aria-hidden="true">
      <path fill="#6cc0f5" d="M4 44 116 4 74 90 52 62Z" />
      <path fill="#2b86d6" d="M52 62 116 4 56 82Z" />
      <path fill="#1c67ad" d="M52 62 56 82 68 72Z" />
      <path fill="#a9ddff" d="M4 44 116 4 52 62Z" />
    </svg>
  );
}

export function Trail({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 520 220" fill="none" aria-hidden="true">
      <path
        d="M2 214 120 142c60 18 70-4 92-44s78-12 118-40c38-28 20-58-6-50s-12 58 46 48 92-20 146-42"
        stroke="#a8dcf5"
        strokeWidth="7"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** A red speech bubble with a heart. */
export function Heart({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 120 112" aria-hidden="true">
      <defs>
        <linearGradient id="lp-heart" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff5a52" />
          <stop offset="1" stopColor="#b80f18" />
        </linearGradient>
      </defs>
      <path fill="#8d0a12" d="M30 12h62a22 22 0 0 1 22 22v34a22 22 0 0 1-22 22H76l-12 18-12-18H30A22 22 0 0 1 8 68V34a22 22 0 0 1 22-22Z" />
      <path fill="url(#lp-heart)" d="M28 4h60a22 22 0 0 1 22 22v34a22 22 0 0 1-22 22H72L60 100 48 82H28A22 22 0 0 1 6 60V26A22 22 0 0 1 28 4Z" />
      <path fill="#fff" d="M58 64C40 53 34 45 34 36c0-13 17-17 24-5 7-12 24-8 24 5 0 9-6 17-24 28Z" />
    </svg>
  );
}

/** A printed receipt, curled a little: the logo's own shape as an object. */
export function ReceiptObject({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 120 150" aria-hidden="true">
      <defs>
        <linearGradient id="lp-slip" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#c6c9d0" />
        </linearGradient>
      </defs>
      <path fill="url(#lp-slip)" d="M14 8 26 18 38 8l12 10L62 8l12 10L86 8l12 10 12-10v134l-12-10-12 10-12-10-12 10-12-10-12 10-12-10-12 10Z" />
      <g stroke="#aab0bb" strokeWidth="6" strokeLinecap="round">
        <path d="M32 42h60M32 60h42M32 78h52M32 96h30" />
      </g>
      <path stroke="#1f2733" strokeWidth="9" strokeLinecap="round" d="M32 118h56" />
    </svg>
  );
}

export function Shield({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 160 184" aria-hidden="true">
      <defs>
        <linearGradient id="lp-shield-rim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d9fbe9" />
          <stop offset="0.45" stopColor="#6fd3a4" />
          <stop offset="1" stopColor="#3f8f73" />
        </linearGradient>
        <linearGradient id="lp-shield-face" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor="#4fe39b" />
          <stop offset="1" stopColor="#0f8a54" />
        </linearGradient>
      </defs>
      <path fill="#2c6b57" d="M84 14 152 40v48c0 46-28 76-68 92-40-16-68-46-68-92V40Z" />
      <path fill="url(#lp-shield-rim)" d="M76 4 144 30v48c0 46-28 76-68 92-40-16-68-46-68-92V30Z" />
      <path fill="#f4fffa" d="M76 24 126 43v35c0 34-20 57-50 70-30-13-50-36-50-70V43Z" />
      <path fill="url(#lp-shield-face)" d="M76 37 114 52v27c0 26-15 44-38 55-23-11-38-29-38-55V52Z" />
      <path fill="none" stroke="#0b3d29" strokeWidth="7" d="M64 80V70a12 12 0 0 1 24 0v10" />
      <rect x="57" y="78" width="38" height="32" rx="8" fill="#0b3d29" />
      <circle cx="76" cy="92" r="5" fill="#4fe39b" />
      <path stroke="#4fe39b" strokeWidth="5" strokeLinecap="round" d="M76 94v7" />
    </svg>
  );
}

/** A small shop with a striped awning, standing on a disc: the centre of the branches section. */
export function ShopObject({ className }: { className?: string }) {
  const stripes = [0, 1, 2, 3, 4, 5];
  return (
    <svg className={className} viewBox="0 0 320 300" aria-hidden="true">
      <defs>
        <linearGradient id="lp-ground" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6fd08a" />
          <stop offset="1" stopColor="#2f8f55" />
        </linearGradient>
        <linearGradient id="lp-wall" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d5d9e2" />
        </linearGradient>
        <linearGradient id="lp-glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8fd0ff" />
          <stop offset="1" stopColor="#2c6fe0" />
        </linearGradient>
      </defs>
      <ellipse cx="160" cy="258" rx="146" ry="34" fill="#246f43" />
      <ellipse cx="160" cy="248" rx="146" ry="34" fill="url(#lp-ground)" />
      <path fill="#b9bfcb" d="m252 96 30-22v150l-30 24Z" />
      <rect x="62" y="96" width="190" height="152" rx="6" fill="url(#lp-wall)" />
      <path fill="#2a3342" d="m62 96 30-44h180l-20 44Z" />
      <path fill="#161d29" d="m252 96 20-44 10 22-30 22Z" />
      {stripes.map((i) => (
        <path key={i} fill={i % 2 ? "#fff" : "#e8363a"} d={`M${54 + i * 34} 96h34v30a17 17 0 0 1-34 0Z`} />
      ))}
      <rect x="84" y="156" width="66" height="62" rx="8" fill="url(#lp-glass)" />
      <rect x="172" y="156" width="54" height="92" rx="8" fill="#1f2733" />
      <rect x="180" y="166" width="38" height="44" rx="5" fill="url(#lp-glass)" />
      <circle cx="184" cy="220" r="4" fill="#ffc83d" />
      <circle cx="42" cy="226" r="24" fill="#3cae66" />
      <circle cx="30" cy="240" r="15" fill="#2f9a57" />
      <circle cx="274" cy="232" r="20" fill="#3cae66" />
    </svg>
  );
}
