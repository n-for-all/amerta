
import { L } from "@/amerta/i18n/admin";import type { Block } from 'payload'

import {
  FixedToolbarFeature,
  InlineToolbarFeature,
  lexicalEditor,
} from '@payloadcms/richtext-lexical'
import { SlateToLexicalFeature } from '@payloadcms/richtext-lexical/migrate'

export const ThemeShopBannerBlock: Block = {
  slug: 'themeShopBanner',
  fields: [
    {
      name: 'style',
      type: 'select',
      defaultValue: 'info',
      options: [
        { label: L("label_info"), value: 'info' },
        { label: L("label_warning"), value: 'warning' },
        { label: L("label_error"), value: 'error' },
        { label: L("label_success"), value: 'success' },
      ],
      required: true,
    },
    {
      name: 'content',
      type: 'richText',
      editor: lexicalEditor({
        features: ({ rootFeatures }) => {
          return [...rootFeatures, FixedToolbarFeature(), InlineToolbarFeature(), SlateToLexicalFeature({})]
        },
      }),
      label: false,
      required: true,
    },
  ],
  interfaceName: 'ThemeShopBannerBlock',
}
