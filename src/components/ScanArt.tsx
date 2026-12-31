export default function ScanArt() {
  return (
    <svg aria-hidden="true" viewBox="0 0 400 340" fill="none">
      <defs>
        <linearGradient id="bag-side" x2="1" y2="1">
          <stop stopColor="#9870ef" />
          <stop offset="1" stopColor="#6946cb" />
        </linearGradient>
        <linearGradient id="bag-front" x2=".4" y2="1">
          <stop stopColor="#eadfff" />
          <stop offset="1" stopColor="#b292ff" />
        </linearGradient>
        <pattern id="mesh" width="36" height="20" patternUnits="userSpaceOnUse">
          <path
            d="M0 0L36 20M36 0L0 20"
            stroke="#dbc8ff"
            opacity=".18"
            strokeWidth=".8"
          />
        </pattern>
      </defs>
      <path d="M0 0H400V340H0Z" fill="url(#mesh)" />
      <g strokeLinejoin="round" strokeLinecap="round">
        <ellipse
          cx="210"
          cy="272"
          rx="132"
          ry="32"
          fill="#190e32"
          opacity=".48"
        />
        <g transform="rotate(-9 210 180)">
          <path
            d="M103 96L246 89L309 123L156 139Z"
            fill="#553a91"
            stroke="#d7c3ff"
            strokeWidth="2"
          />
          <path
            d="M143 105C146 18 213 16 214 102"
            stroke="#9462e8"
            strokeWidth="12"
          />
          <path
            d="M103 96L156 139L146 295L75 236Z"
            fill="url(#bag-side)"
            stroke="#a887f7"
            strokeWidth="2"
          />
          <path
            d="M103 96L115 223L75 236L146 295L115 223"
            fill="#7452cb"
            stroke="#a98afa"
            strokeWidth="2"
          />
          <path
            d="M156 139L309 123L322 267L146 295Z"
            fill="url(#bag-front)"
            stroke="#eadcff"
            strokeWidth="2"
          />
          <path
            d="M201 158C195 30 270 27 274 150"
            stroke="#6042aa"
            strokeWidth="15"
          />
          <path
            d="M200 156C195 30 270 27 273 148"
            stroke="#e9dfff"
            strokeWidth="10"
          />
          <path
            d="M194 219L218 239L271 186"
            stroke="#6441ac"
            strokeWidth="13"
          />
        </g>
        <g transform="rotate(12 293 213)">
          <circle
            cx="291"
            cy="204"
            r="49"
            fill="#dfff85"
            fillOpacity=".18"
            stroke="#1d1330"
            strokeWidth="16"
          />
          <path d="M327 241L376 290" stroke="#211333" strokeWidth="27" />
          <path d="M327 241L376 290" stroke="#c8f456" strokeWidth="17" />
          <circle cx="291" cy="204" r="49" stroke="#dfff85" strokeWidth="10" />
          <path d="M261 198Q266 179 285 174" stroke="white" strokeWidth="5" />
        </g>
        <path
          d="M67 53Q67 78 91 78Q67 78 67 103Q67 78 43 78Q67 78 67 53M337 70Q337 87 354 87Q337 87 337 104Q337 87 320 87Q337 87 337 70"
          fill="#ddff80"
        />
        <path
          d="M46 199v18m-9-9h18M303 37v12m-6-6h12"
          stroke="#d3b8ff"
          strokeWidth="3"
        />
      </g>
    </svg>
  );
}
