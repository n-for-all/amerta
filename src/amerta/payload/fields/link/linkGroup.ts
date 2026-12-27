import type { ArrayField, Field } from 'payload'

import type { LinkAppearances } from './link'
import { link } from './link'
import deepmerge from 'deepmerge'
import { L } from "@/amerta/i18n/admin";

type LinkGroupType = (options?: {
  appearances?: LinkAppearances[] | false
  overrides?: Partial<ArrayField>
}) => Field

export const linkGroup: LinkGroupType = ({ appearances, overrides = {} } = {}) => {
  const generatedLinkGroup: Field = {
    name: 'links',
    type: 'array',
    label: L("label_links"),
    fields: [
      link({
        appearances,
      }),
    ],
    admin: {
      initCollapsed: true,
    },
  }

  return deepmerge(generatedLinkGroup, overrides)
}
