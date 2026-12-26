export function Art({ n }: { n: number }) {
  return (
    <svg viewBox="0 0 240 122" aria-hidden preserveAspectRatio="xMidYMid slice">
      <defs>
        <filter id={"grain" + n}>
          <feTurbulence
            baseFrequency=".53"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
      </defs>
      {n === 0 ? (
        <>
          <rect width="240" height="122" fill="#ffcb9c" />
          <circle cx="159" cy="52" r="34" fill="#fff4ce" />
          <path fill="#e88658" d="M0 42Q44 21 101 69T240 40V122H0" />
          <path fill="#bc4931" d="M0 66Q80 99 147 71T240 60V122H0" />
          <path fill="#733126" d="M0 75Q57 57 128 100L240 82V122H0" />
          <path
            fill="#ffb680"
            d="M150 75Q85 84 144 94T98 122H57Q176 103 123 96T150 75"
          />
          {[20, 32, 39, 202, 212].map((x, i) => (
            <ellipse
              key={x}
              cx={x}
              cy={70 + (i % 2) * 10}
              rx="5"
              ry={33 - i * 3}
              fill="#422e25"
            />
          ))}
        </>
      ) : n === 1 ? (
        <>
          <rect width="240" height="122" fill="#c9d9ef" />
          <path fill="#7a95ca" d="M0 100L240 45V122H0" />
          <path fill="#173977" d="M70 122V57a46 46 0 0192 0v65" />
          <path
            fill="#f5eadd"
            fillRule="evenodd"
            d="M48 122V57a48 48 0 0196 0v65H48M69 122V58a27 27 0 0154 0v64"
          />
          <path
            fill="#405fa1"
            d="M144 122V55Q144 23 113 12Q167 20 167 67V122"
          />
          <circle cx="159" cy="88" r="30" fill="#f47640" />
          <path fill="#f8c399" d="M132 85Q136 56 165 60Q145 66 132 85" />
        </>
      ) : (
        <>
          <rect width="240" height="122" fill="#dbdfad" />
          {Array.from({ length: 13 }, (_, i) => (
            <ellipse
              key={i}
              cx="126"
              cy="27"
              rx="14"
              ry="51"
              fill={i % 2 ? "#42674b" : "#244f3d"}
              transform={"rotate(" + (i * 360) / 13 + " 126 71)"}
            />
          ))}
          <circle cx="126" cy="71" r="24" fill="#ffb746" />
          <circle cx="126" cy="71" r="11" fill="#392d23" />
        </>
      )}
      <rect
        width="240"
        height="122"
        opacity=".25"
        filter={"url(#grain" + n + ")"}
      />
    </svg>
  );
}
