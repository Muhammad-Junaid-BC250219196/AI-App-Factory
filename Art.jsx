import React, { useRef, useEffect } from "react";
export function Wave() {
  const ref = useRef();
  useEffect(() => {
    function draw() {
      let c = ref.current,
        w = c.clientWidth,
        h = c.clientHeight;
      c.width = w * 2;
      c.height = h * 2;
      let g = c.getContext("2d");
      g.scale(2, 2);
      for (let i = 0; i < 95; i++) {
        let f = i / 95;
        g.beginPath();
        for (let x = 0; x <= w; x += 2) {
          let t = x / w,
            y =
              h *
              (0.55 +
                0.22 * Math.sin(7 * t - 2 + f * 1.55) +
                0.09 * Math.cos(13 * t + f * 2) +
                0.23 * f);
          g.lineTo(x, y);
        }
        let grad = g.createLinearGradient(0, 0, w, 0);
        ["#9971ff", "#b68afa", "#fff", "#a796ff", "#7497ff"].forEach((v, i) =>
          grad.addColorStop(i / 4, v),
        );
        g.strokeStyle = grad;
        g.globalAlpha = 0.22;
        g.lineWidth = 0.65;
        g.stroke();
      }
    }
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, []);
  return <canvas className="wave" ref={ref} />;
}
export function Art({ i }) {
  return (
    <svg viewBox="0 0 300 160" width="100%" aria-hidden="true">
      {!i ? (
        <>
          <defs>
            <linearGradient id="mint" x2="1" y2="1">
              <stop stopColor="#d5eee2" />
              <stop offset="1" stopColor="#84b49e" />
            </linearGradient>
            <linearGradient id="band">
              <stop stopColor="#233f34" />
              <stop offset=".48" stopColor="#789887" />
              <stop offset="1" stopColor="#19382f" />
            </linearGradient>
          </defs>
          <rect width="300" height="160" fill="url(#mint)" />
          <rect x="22" y="19" width="256" height="154" rx="8" fill="#f3faf4" />
          <g fill="#163e31">
            <text x="36" y="40" fontWeight="900" fontSize="12">
              sonic.
            </text>
            <text x="160" y="39" fontSize="6">
              Shop　　 About　　 Bag (0)
            </text>
            <text
              x="36"
              y="84"
              fontWeight="750"
              fontSize="21"
              letterSpacing="-1"
            >
              Pure
            </text>
            <text
              x="36"
              y="105"
              fontWeight="750"
              fontSize="21"
              letterSpacing="-1"
            >
              sound.
            </text>
            <rect x="36" y="119" width="55" height="17" rx="9" />
            <text x="46" y="130" fontSize="7" fill="white">
              Shop now ↗
            </text>
          </g>
          <circle cx="207" cy="109" r="57" fill="#d2e8d8" />
          <g transform="rotate(24 207 105)">
            <path
              d="M166 118V97a41 41 0 0 1 82 0v21"
              fill="none"
              stroke="url(#band)"
              strokeWidth="10"
            />
            {[165, 232].map((x) => (
              <g key={x}>
                <rect
                  x={x}
                  y="101"
                  width="19"
                  height="44"
                  rx="9"
                  fill="#18372b"
                />
                <rect
                  x={x - 6}
                  y="104"
                  width="15"
                  height="38"
                  rx="7"
                  fill="url(#band)"
                />
              </g>
            ))}
          </g>
        </>
      ) : i === 1 ? (
        <>
          <rect width="300" height="160" fill="#e7dffd" />
          <g transform="rotate(-9 145 85)">
            <rect
              x="40"
              y="42"
              width="113"
              height="155"
              rx="17"
              fill="#7952d8"
            />
            <text x="52" y="67" fill="white" fontSize="10">
              Good morning
            </text>
            <text x="52" y="94" fill="white" fontSize="17" fontWeight="700">
              My visits
            </text>
            {[105, 140].map((y) => (
              <g key={y}>
                <rect
                  x="50"
                  y={y}
                  width="88"
                  height="28"
                  rx="6"
                  fill="#ffffff40"
                />
                <circle cx="64" cy={y + 14} r="8" fill="white" />
                <path
                  d={"M78 " + (y + 11) + "h45m-45 6h27"}
                  stroke="white"
                  strokeWidth="3"
                />
              </g>
            ))}
          </g>
          <g transform="rotate(9 192 90)">
            <rect
              x="129"
              y="12"
              width="123"
              height="185"
              rx="19"
              fill="white"
              stroke="#231e33"
              strokeWidth="4"
            />
            <rect x="172" y="17" width="38" height="7" rx="4" />
            <text x="142" y="46" fontWeight="700" fontSize="11">
              Book a visit
            </text>
            <text x="142" y="65" fontSize="8">
              September　　　 ‹　 ›
            </text>
            {Array.from({ length: 28 }, (_, n) => (
              <g
                key={n}
                transform={
                  "translate(" +
                  (146 + (n % 7) * 14) +
                  " " +
                  (80 + Math.floor(n / 7) * 13) +
                  ")"
                }
              >
                {n === 10 && <circle cy="-2" r="6" fill="#8652ff" />}
                <text fontSize="6" textAnchor="middle">
                  {n + 1}
                </text>
              </g>
            ))}
            <rect
              x="141"
              y="133"
              width="98"
              height="18"
              rx="6"
              fill="#7952d8"
            />
            <text x="173" y="145" fontSize="7" fill="white">
              Continue
            </text>
          </g>
        </>
      ) : (
        <>
          <defs>
            <linearGradient id="dusk" x2="0" y2="1">
              <stop stopColor="#49329d" />
              <stop offset=".55" stopColor="#ff8097" />
              <stop offset="1" stopColor="#ffca74" />
            </linearGradient>
          </defs>
          <rect width="300" height="160" fill="url(#dusk)" />
          <circle cx="150" cy="76" r="40" fill="#ffe58d" />
          {[63, 70, 78, 87].map((y) => (
            <path
              key={y}
              d={"M109 " + y + "h82"}
              stroke="#ff9988"
              strokeWidth="3"
            />
          ))}
          <path
            fill="#60348d"
            d="M0 39L60 80 92 66 150 94 218 51 230 62 300 32V160H0Z"
          />
          <path fill="#291c56" d="M0 56L95 92H201L300 58V160H0Z" />
          <path fill="#554071" d="M135 92H165L286 160H14Z" />
          <path
            stroke="#ff8dad"
            strokeWidth="4"
            d="M135 92L14 160M165 92L286 160"
          />
          <path
            stroke="white"
            strokeWidth="3"
            strokeDasharray="12 11"
            d="M100 160L145 92M200 160L155 92"
          />
          <g transform="translate(107 109)">
            <ellipse cx="43" cy="36" rx="47" ry="5" fill="#221638" />
            <path fill="#ff414f" d="M0 32V15L9 12 18 0H68L78 12 86 15V32Z" />
            <path fill="#261a40" d="M14 12L21 3H65L73 12ZM3 20H83V30H3Z" />
            <path stroke="#ffb36f" strokeWidth="5" d="M7 24H30M56 24H79" />
            <path stroke="#eee" strokeWidth="5" d="M36 28H50" />
          </g>
        </>
      )}
    </svg>
  );
}
