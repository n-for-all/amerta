export type Theme = 'light' | 'dark'

// The shop's own light/dark choice. Not 'payload-theme': the admin keeps its theme under that name on the same
// address, so a dark shop used to switch the admin to dark as well.
export const themeLocalStorageKey = 'site-theme'

export const defaultTheme = 'light'
