import type { Theme } from './types'

// The shop's own light/dark choice. Not 'payload-theme': the admin keeps its theme under that name on the same
// address, so a dark shop used to switch the admin to dark as well.
export const themeLocalStorageKey = 'site-theme'

export const defaultTheme = 'light'

export const getImplicitPreference = (): Theme | null => {
  const mediaQuery = '(prefers-color-scheme: dark)'
  const mql = window.matchMedia(mediaQuery)
  const hasImplicitPreference = typeof mql.matches === 'boolean'

  if (hasImplicitPreference) {
    return mql.matches ? 'dark' : 'light'
  }

  return null
}
