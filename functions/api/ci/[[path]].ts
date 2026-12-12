// Cloudflare Pages Function: the same translation pass-through as the Netlify edge function.
// Route: /api/ci/v1/chat/completions, /api/ci/v1/messages and /api/ci/v1/models only.
// A public deployment (VITE_EDITION=public in the project's settings) turns it off: readers there use YoomiRead AI.
import ciProxy from '../../../netlify/edge-functions/ci-proxy';

export const onRequest = ({ request, env }: { request: Request; env?: Record<string, string | undefined> }) =>
  ciProxy(request, { off: env?.VITE_EDITION === 'public' });
