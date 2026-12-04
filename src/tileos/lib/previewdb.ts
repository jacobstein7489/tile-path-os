/* (Dec 4) Lovable's preview (the window inside the Lovable editor, never the published app) can run on a database of
 * its own, with test data and its own logins, instead of the company's. It says at the top which one it's on, so an
 * empty preview is never mistaken for the company's data being gone. The company's database is the project's own, the
 * one the published app has used since the start. */
export const COMPANY_DB = 'jgwmdtghgjiozbwolhrj'
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
/** the addresses Lovable gives its previews (the editor's, a shared preview link, a draft's) */
const PREVIEW_HOST = new RegExp(`^(?:(?:id-preview(?:-[a-z0-9]+)?|preview|project|live)--|${UUID}[.-])`, 'i')
const PREVIEW_ZONE = /(?:^|\.)(?:lovable\.app|lovableproject\.com|lovableproject-dev\.com|gpt-eng\.com|gptengineer\.run)$/i
const ALWAYS_PREVIEW = /(?:^|\.)(?:lovableproject\.com|lovableproject-dev\.com)$/i

/** in Lovable's preview: is it on the company's database, or one of its own; anywhere else (the published app, a
 *  computer running it for a test): null */
export function previewDbOf(host: string, dbUrl: string): 'company' | 'own' | null {
  if (!host || !dbUrl || !PREVIEW_ZONE.test(host)) return null
  if (!ALWAYS_PREVIEW.test(host) && !PREVIEW_HOST.test(host)) return null
  return dbUrl.includes(COMPANY_DB) ? 'company' : 'own'
}
