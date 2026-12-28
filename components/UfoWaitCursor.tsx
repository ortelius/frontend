'use client'

import React from 'react'

/**
 * Animated UFO loading indicator. While `active` is true a hovering UFO with a
 * pulsing beam is shown in the center of the screen. It does not touch the
 * mouse cursor and ignores clicks, so the page underneath stays usable.
 *
 * Usage: <UfoWaitCursor active={loading} />
 */
export default function UfoWaitCursor({ active }: { active: boolean }) {
  if (!active) return null

  return (
    <div
      role="status"
      aria-label="Beaming up"
      style={{
        position: 'fixed',
        left: '50%',
        top: '50%',
        width: 72,
        height: 72,
        transform: 'translate(-50%, -50%)',
        pointerEvents: 'none',
        zIndex: 99999,
      }}
    >
      <style>{`
        @keyframes ufo-hover { 0%,100% { transform: translateY(-2px) rotate(-4deg) } 50% { transform: translateY(2px) rotate(4deg) } }
        @keyframes ufo-beam { 0%,100% { opacity: .35 } 50% { opacity: .9 } }
        @keyframes ufo-light { 0%,100% { opacity: .3 } 50% { opacity: 1 } }
        @media (prefers-reduced-motion: reduce) { .ufo-body, .ufo-beam, .ufo-light { animation: none !important } }
      `}</style>
      <svg width="72" height="72" viewBox="0 0 64 64" aria-hidden="true">
        <defs>
          <radialGradient id="ufoBeam" cx="50%" cy="30%" r="70%">
            <stop offset="0" stopColor="#4ade80" stopOpacity=".9" />
            <stop offset="1" stopColor="#4ade80" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ufoBody" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#cbd5e1" />
            <stop offset="1" stopColor="#64748b" />
          </linearGradient>
        </defs>
        <path className="ufo-beam" d="M24 40 L16 63 H48 L40 40 Z" fill="url(#ufoBeam)" style={{ animation: 'ufo-beam 1.2s ease-in-out infinite' }} />
        <g className="ufo-body" style={{ animation: 'ufo-hover 1.2s ease-in-out infinite', transformOrigin: '32px 34px' }}>
          <ellipse cx="32" cy="22" rx="9" ry="10" fill="#86efac" opacity=".85" />
          <circle cx="32" cy="23" r="4" fill="#16a34a" />
          <ellipse cx="32" cy="34" rx="28" ry="9" fill="url(#ufoBody)" stroke="#334155" strokeWidth="1.5" />
          <circle className="ufo-light" cx="16" cy="35" r="2" fill="#4ade80" style={{ animation: 'ufo-light .9s ease-in-out infinite' }} />
          <circle className="ufo-light" cx="32" cy="38" r="2" fill="#4ade80" style={{ animation: 'ufo-light .9s ease-in-out .3s infinite' }} />
          <circle className="ufo-light" cx="48" cy="35" r="2" fill="#4ade80" style={{ animation: 'ufo-light .9s ease-in-out .6s infinite' }} />
        </g>
      </svg>
    </div>
  )
}
