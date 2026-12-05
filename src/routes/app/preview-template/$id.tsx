import { createFileRoute } from '@tanstack/react-router'
import IframeTemplateViewer from '../../../components/preview/IframeTemplateViewer'

export const Route = createFileRoute('/app/preview-template/$id')({
  head: () => ({
    meta: [{ name: 'robots', content: 'noindex,nofollow' }],
  }),
  ssr: false,
  component: IframeTemplateViewer,
})
