import { getValidWikimediaAccessToken } from './auth'
import type { DraftPhoto } from './storage'

export const licenses = [
  { id: 'cc-by-sa-4.0', label: 'Creative Commons Attribution-ShareAlike 4.0', wikitext: '{{self|cc-by-sa-4.0}}' },
  { id: 'cc-by-4.0', label: 'Creative Commons Attribution 4.0', wikitext: '{{self|cc-by-4.0}}' },
  { id: 'cc0', label: 'CC0 1.0 (public domain dedication)', wikitext: '{{Cc-zero}}' },
]
export function validateUpload(photo: DraftPhoto) {
  return [!photo.title.trim() ? 'Commons title' : '', !photo.description.trim() ? 'description' : '', photo.categories.length === 0 ? 'at least one category' : '', !photo.license ? 'license selection' : '', !photo.contributorConfirmed ? 'contributor confirmation' : ''].filter(Boolean)
}
type Api = { query?: { tokens?: { csrftoken?: string } }; upload?: { result?: string; imageinfo?: { descriptionurl?: string } }; warnings?: Record<string, string>; error?: { code: string; info: string } }
async function api(params: Record<string, string>, token: string, file?: Blob): Promise<Api> {
  const body = new FormData()
  Object.entries(params).forEach(([key, value]) => body.set(key, value))
  body.set('format', 'json'); body.set('formatversion', '2')
  if (file) body.set('file', file, params.filename)
  const response = await fetch('https://commons.wikimedia.org/w/api.php', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body, mode: 'cors' })
  if (response.status === 401 || response.status === 403) throw new Error('Wikimedia authorization expired or lacks upload permission. Reconnect and check your account permissions.')
  if (!response.ok) throw new Error(`Commons request failed (${response.status}). Check your connection and try again.`)
  const data = await response.json() as Api
  if (data.error) throw new Error(`Commons API error (${data.error.code}): ${data.error.info}`)
  return data
}
export async function uploadToCommons(photo: DraftPhoto) {
  const missing = validateUpload(photo)
  if (missing.length) throw new Error(`Complete ${missing.join(', ')} before uploading.`)
  const license = licenses.find((item) => item.id === photo.license)
  if (!license) throw new Error('Select a supported license before uploading.')
  const accessToken = await getValidWikimediaAccessToken()
  const tokenData = await api({ action: 'query', meta: 'tokens', type: 'csrf' }, accessToken)
  const csrf = tokenData.query?.tokens?.csrftoken
  if (!csrf) throw new Error('Commons did not provide an upload security token.')
  const description = `{{ ${photo.language} | 1=${photo.description.trim()} }}\n\n== {{int:license-header}} ==\n${license.wikitext}\n\n[[Category:${photo.categories.join(']]\n[[Category:')}]]`
  const result = await api({ action: 'upload', filename: photo.title.trim().includes('.') ? photo.title.trim() : `${photo.title.trim()}.${photo.name.split('.').pop()}`, comment: 'Upload via Commons FieldKit', text: description, token: csrf, ignorewarnings: '0', stash: '1' }, accessToken, photo.blob)
  if (result.warnings && Object.keys(result.warnings).length) throw new Error(`Commons flagged this upload. Nothing was published. ${Object.values(result.warnings).join(' ')}`)
  if (result.upload?.result !== 'Success') throw new Error('Commons did not confirm the upload.')
  const title = photo.title.trim().includes('.') ? photo.title.trim() : `${photo.title.trim()}.${photo.name.split('.').pop()}`
  return { title, url: result.upload.imageinfo?.descriptionurl ?? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(title.replace(/ /g, '_'))}` }
}
