import type { CollectionAfterChangeHook } from 'payload'

import { revalidateCacheTags } from '@/amerta/utilities/revalidate'

/** After a redirect is saved or removed: the storefront (src/proxy.ts) reads its table again on the next visit. */
export const revalidateRedirects: CollectionAfterChangeHook = ({ doc, req }) => {
  req.payload.logger.info(`Revalidating redirects`)
  revalidateCacheTags(['redirects'], req)
  ;(globalThis as any).__amertaRedirectsChanged = Date.now()

  return doc
}
