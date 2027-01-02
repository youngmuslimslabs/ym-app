import { YM_WORDMARK_PATHS, YM_WORDMARK_VIEWBOX } from '../../components/brand/ym-wordmark'

/** Render the same trusted, original brand-kit SVG used by YMWordmark. */
export function renderFundraisingHtml(template: string, live: boolean): string {
  const wordmark = `<svg xmlns="http://www.w3.org/2000/svg" class="ym-brand" viewBox="${YM_WORDMARK_VIEWBOX}" fill="currentColor" role="img" aria-label="Young Muslims">${YM_WORDMARK_PATHS.map(d => `<path d="${d}"/>`).join('')}</svg>`
  return template.replace('__YM_FUNDRAISING_LIVE__', String(live)).replace('__YM_FUNDRAISING_WORDMARK__', wordmark)
}
