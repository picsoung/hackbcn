'use client'

import { useEffect, useState } from 'react'

// Update a tab left open across event deadlines, including on mobile resume.
export function useEventTime(initial: number, times: number[]) {
  const [now, setNow] = useState(initial)
  useEffect(() => {
    const boundaries = [...times].sort((a, b) => a - b)
    let timer: ReturnType<typeof setTimeout>
    const update = () => {
      clearTimeout(timer)
      const current = Date.now()
      setNow(current)
      const next = boundaries.find((time) => time > current)
      if (next) timer = setTimeout(update, Math.min(next - current, 2147483647))
    }
    update()
    window.addEventListener('focus', update)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', update)
    }
  }, [times])
  return now
}
