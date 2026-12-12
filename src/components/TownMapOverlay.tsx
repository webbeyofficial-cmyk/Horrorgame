import React from 'react';
import { X } from 'lucide-react';
import { GameHudSnapshot } from '../game/types';

interface TownMapOverlayProps {
  hud: GameHudSnapshot;
  onClose: () => void;
}

function wx(x: number): number {
  return 200 + x * 1.06;
}
function wz(z: number): number {
  return 200 + z * 1.06;
}

export const TownMapOverlay: React.FC<TownMapOverlayProps> = ({ hud, onClose }) => {
  const px = wx(hud.playerX);
  const pz = wz(hud.playerZ);

  return (
    <div className="fixed inset-0 z-30 flex items-end sm:items-center justify-center bg-[#06090f]/86 p-3 sm:p-5">
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl bg-[#0b1019] border border-white/15 overflow-hidden">
        <div className="w-10 h-1 rounded-full bg-white/15 mx-auto mt-2.5 sm:hidden" />

        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-white/10">
          <div>
            <h2
              className="text-base font-semibold tracking-wider text-[#eef2f7]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Valley Map
            </h2>
            <p className="text-xs text-[#8f9baa] mt-0.5">
              Relays {hud.relaysRestored}/{hud.totalRelays} · {hud.nearDistrict}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#c5cdd8] hover:text-white border border-white/14 bg-[#141c2b] active:scale-95 transition-transform cursor-pointer"
            aria-label="Close map"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        <div className="p-4 grid grid-cols-1 sm:grid-cols-[1fr_185px] gap-4 items-start overflow-y-auto">
          {/* Topographical SVG Map */}
          <div className="rounded-xl bg-[#080c13] border border-white/10 p-2">
            <svg viewBox="0 0 400 400" className="w-full max-h-[46vh] sm:max-h-none h-auto block mx-auto">
              {/* Outer valley mountain perimeter (r = 172m) */}
              <circle
                cx="200"
                cy="200"
                r={172 * 1.06}
                fill="none"
                stroke="rgba(160,175,195,0.14)"
                strokeDasharray="4 4"
              />
              {/* Eastern Valley Creek */}
              <path
                d={`M ${wx(42)} ${wz(-168)} Q ${wx(47)} ${wz(-72)} ${wx(39)} ${wz(0)} T ${wx(43)} ${wz(168)}`}
                fill="none"
                stroke="rgba(68,108,148,0.45)"
                strokeWidth="8"
              />
              {/* Main Valley Highway */}
              <line x1={wx(0)} y1={wz(-154)} x2={wx(0)} y2={wz(156)} stroke="#2c3747" strokeWidth="8.5" />
              <line
                x1={wx(0)}
                y1={wz(-152)}
                x2={wx(0)}
                y2={wz(154)}
                stroke="rgba(196,158,64,0.38)"
                strokeWidth="1"
                strokeDasharray="5 5"
              />
              {/* West Chapel & Pine Forest Loop Road */}
              <path
                d={`M ${wx(-4)} ${wz(-18)} Q ${wx(-52)} ${wz(-26)} ${wx(-96)} ${wz(-42)} Q ${wx(-122)} ${wz(-18)} ${wx(-122)} ${wz(12)} Q ${wx(-116)} ${wz(58)} ${wx(-82)} ${wz(74)} Q ${wx(-42)} ${wz(85)} ${wx(-6)} ${wz(86)}`}
                fill="none"
                stroke="#28313e"
                strokeWidth="5.5"
              />
              {/* East Creek & Logging Road */}
              <path
                d={`M ${wx(4)} ${wz(-12)} L ${wx(46)} ${wz(-12)} Q ${wx(92)} ${wz(-22)} ${wx(140)} ${wz(-34)}`}
                fill="none"
                stroke="#28313e"
                strokeWidth="5.5"
              />
              {/* SE Water Tower & Ridge Road */}
              <path
                d={`M ${wx(4)} ${wz(34)} Q ${wx(46)} ${wz(38)} ${wx(130)} ${wz(78)}`}
                fill="none"
                stroke="#28313e"
                strokeWidth="5"
              />

              {/* Town Square */}
              <circle cx={wx(0)} cy={wz(0)} r="10.5" fill="#18202c" stroke="#394659" strokeWidth="1.2" />

              {/* St. Jude's Chapel */}
              <rect x={wx(-50)} y={wz(-35)} width="14" height="21" fill="#1d2532" stroke="#58677d" strokeWidth="1.1" />
              <text x={wx(-44)} y={wz(-40)} fill="#9da9ba" fontSize="8.5" textAnchor="middle">
                Chapel
              </text>

              {/* Main Street Buildings */}
              <rect x={wx(-20)} y={wz(16)} width="9" height="32" fill="#161d28" stroke="#394659" />
              <rect x={wx(11)} y={wz(16)} width="9" height="32" fill="#161d28" stroke="#394659" />
              <text x={wx(0)} y={wz(58)} fill="#8f9baa" fontSize="8.5" textAnchor="middle">
                Main St.
              </text>

              {/* Old Sawmill */}
              <rect x={wx(48)} y={wz(-24)} width="16" height="13" fill="#161d28" stroke="#4d5b6e" />
              <text x={wx(56)} y={wz(-30)} fill="#9da9ba" fontSize="8.5" textAnchor="middle">
                Sawmill
              </text>

              {/* Water Tower */}
              <circle cx={wx(46)} cy={wz(40)} r="5.5" fill="#161d28" stroke="#4d5b6e" />
              <text x={wx(46)} y={wz(27)} fill="#9da9ba" fontSize="8.5" textAnchor="middle">
                Water Tower
              </text>

              {/* West Ranger Cabin */}
              <rect x={wx(-109)} y={wz(-59)} width="10" height="11" fill="#1d2532" stroke="#58677d" strokeWidth="1" />
              <text x={wx(-104)} y={wz(-65)} fill="#9da9ba" fontSize="8" textAnchor="middle">
                Ranger Cabin
              </text>

              {/* East Logging Cabin */}
              <rect x={wx(105)} y={wz(-43)} width="10" height="11" fill="#1d2532" stroke="#58677d" strokeWidth="1" />
              <text x={wx(110)} y={wz(-49)} fill="#9da9ba" fontSize="8" textAnchor="middle">
                Logging Cabin
              </text>

              {/* North Extraction Gate (0, -138) */}
              <rect
                x={wx(-12)}
                y={wz(-142)}
                width="26"
                height="7.5"
                fill={hud.extractionUnlocked ? '#d98a2b' : '#7a2520'}
              />
              <text
                x={wx(0)}
                y={wz(-148)}
                fill={hud.extractionUnlocked ? '#f2ba68' : '#c97870'}
                fontSize="9"
                fontWeight="600"
                textAnchor="middle"
              >
                NORTH GATE
              </text>

              {hud.relays.map((r) => (
                <circle
                  key={r.id}
                  cx={wx(r.x)}
                  cy={wz(r.z)}
                  r="4.8"
                  fill={r.restored ? '#5ea37c' : '#d13d30'}
                  stroke="#06090f"
                  strokeWidth="1.4"
                />
              ))}

              <g transform={`translate(${px}, ${pz}) rotate(${hud.headingDeg})`}>
                <path d="M 0 -16 L -8 -2 L 8 -2 Z" fill="rgba(246, 235, 212, 0.24)" />
                <circle cx="0" cy="0" r="4.2" fill="#f6ebd4" stroke="#06090f" strokeWidth="1.4" />
              </g>

              <text x="200" y="14" fill="#7c8798" fontSize="9.5" fontFamily="monospace" textAnchor="middle">
                N
              </text>
            </svg>
          </div>

          {/* Compact Relay Checklist */}
          <div className="flex flex-col gap-3">
            <ul className="flex flex-col gap-2 text-xs">
              {hud.relays.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center justify-between gap-2 pb-2 border-b border-white/8"
                >
                  <span className={r.restored ? 'text-[#8e9aa8] line-through' : 'text-[#e3e8f0]'}>
                    {r.label}
                  </span>
                  <span
                    className="font-mono text-[11px] shrink-0"
                    style={{ color: r.restored ? '#5ea37c' : '#d96b60' }}
                  >
                    {r.restored ? 'Online' : 'Offline'}
                  </span>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap gap-3 text-[11px] text-[#8a95a6]">
              <div className="flex items-center gap-1.5">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#f6ebd4]" />
                <span>You</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#d13d30]" />
                <span>Offline</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#5ea37c]" />
                <span>Online</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
