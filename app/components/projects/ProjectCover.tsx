/** A small, repeatable pixel mascot for a project that has no demo artwork. */
export default function ProjectCover({ name }: { name: string }) {
  let seed = 2166136261
  for (const letter of name)
    seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619) >>> 0
  const colors = ['bg-neon-pink', 'bg-paper', 'bg-neon-cyan', 'bg-screen']
  const antenna = [
    'M5 6V3H4V2H3V1H5V2H6V5H7V6Z',
    'M3 6V2H5V4H7V6Z',
    'M6 5V2H5V1H8V5Z',
    'M4 5V3H1V2H5V4H7V5Z',
  ]
  const arms = [
    'M3 8H1V12H2V10H4Z',
    'M3 9H1V8H0V5H1V7H3Z',
    'M3 8H1V9H0V11H2V10H4Z',
    'M3 7H2V6H1V5H0V9H3Z',
  ]
  const feet = [
    'M5 11V13H3V14H6V11Z',
    'M4 11V14H7V13H6V11Z',
    'M3 11V13H2V14H5V11Z',
  ]
  const eye = 4 + ((seed >>> 8) % 2)
  return (
    <div
      aria-hidden="true"
      data-project-cover
      className={`relative flex h-full w-full items-center justify-center overflow-hidden text-night-ink ${colors[seed % 4]}`}
    >
      <div
        className="absolute inset-0 opacity-[0.16]"
        style={{
          backgroundImage: 'radial-gradient(currentColor 1px, transparent 1px)',
          backgroundSize: '12px 12px',
        }}
      />
      <svg
        viewBox="0 0 16 15"
        fill="currentColor"
        className="relative h-[63%]"
        shapeRendering="crispEdges"
      >
        {[false, true].map((mirror) => (
          <g
            key={String(mirror)}
            transform={mirror ? 'translate(16 0) scale(-1 1)' : undefined}
          >
            <path d={antenna[(seed >>> 2) % 4]} />
            <path d={arms[(seed >>> 4) % 4]} />
            <path d={feet[(seed >>> 6) % 3]} />
            <path
              fillRule="evenodd"
              d={`M2 7H3V5H5V4H8V12H4V11H2Z M${eye} 7h2v2h-2Z`}
            />
            {(seed & 512) !== 0 && <path d="M7 10h1v1H7Z" fill="white" />}
          </g>
        ))}
      </svg>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        alt=""
        src="/brand/signet-black.svg"
        className="absolute bottom-[7%] right-[4%] w-[7%]"
      />
    </div>
  )
}
