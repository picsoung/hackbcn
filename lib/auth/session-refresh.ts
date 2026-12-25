// Keep the gate scoped to a mounted AuthProvider; it stores no user data or
// tokens. Focus and visibility events commonly fire together.
export const SESSION_REFRESH_COOLDOWN_MS = 1000

export function createSessionRefreshGate(now: () => number = Date.now) {
  let inFlight = false
  let lastStarted = -Infinity
  return {
    tryStart() {
      if (inFlight || now() - lastStarted < SESSION_REFRESH_COOLDOWN_MS)
        return false
      inFlight = true
      lastStarted = now()
      return true
    },
    finish() {
      inFlight = false
    },
  }
}
