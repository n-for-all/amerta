import type { Access } from 'payload'

/** Staff see drafts too; everyone else (a signed-in shop customer included) only what is published. */
export const authenticatedOrPublished: Access = ({ req: { user } }) => {
  if ((user as { collection?: string } | null)?.collection === 'users') {
    return true
  }

  return {
    _status: {
      equals: 'published',
    },
  }
}
