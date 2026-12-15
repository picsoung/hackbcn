'use client'

import { useState } from 'react'
import ProjectCover from './ProjectCover'

export default function ProjectPreview({
  src,
  name,
}: {
  src?: string
  name: string
}) {
  const [failed, setFailed] = useState(false)
  return (
    <div className="aspect-[16/10] overflow-hidden">
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={`${name} project preview`}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <ProjectCover name={name} />
      )}
    </div>
  )
}
