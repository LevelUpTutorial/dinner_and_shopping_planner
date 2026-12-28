import { useCallback, useEffect, useRef, useState } from 'react'

export function useWakeLock() {
  const isSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator
  const [isActive, setIsActive] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const desiredRef = useRef(false)
  const sentinelRef = useRef<WakeLockSentinel | null>(null)

  const requestLock = useCallback(async () => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      setError('Bildschirm-Wachhalten wird von diesem Browser nicht unterstützt.')
      setIsActive(false)
      return false
    }
    try {
      const sentinel = await navigator.wakeLock.request('screen')
      sentinelRef.current = sentinel
      setIsActive(true)
      setError(null)
      sentinel.addEventListener('release', () => {
        if (!desiredRef.current) {
          setIsActive(false)
        }
      })
      return true
    } catch {
      setError('Bildschirm-Wachhalten konnte nicht aktiviert werden.')
      setIsActive(false)
      return false
    }
  }, [])

  const releaseLock = useCallback(async () => {
    desiredRef.current = false
    if (sentinelRef.current && !sentinelRef.current.released) {
      try {
        await sentinelRef.current.release()
      } catch {
        // Ignorieren
      }
    }
    sentinelRef.current = null
    setIsActive(false)
  }, [])

  const toggle = useCallback(async () => {
    if (desiredRef.current || isActive) {
      await releaseLock()
      return false
    }
    desiredRef.current = true
    return requestLock()
  }, [isActive, releaseLock, requestLock])

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && desiredRef.current) {
        void requestLock()
      }
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      void releaseLock()
    }
  }, [releaseLock, requestLock])

  return { isSupported, isActive, error, toggle }
}
