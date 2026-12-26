import { getValidWikimediaAccessToken } from './auth'
import type { DraftPhoto } from './storage'

export const licenses = [
  { id: 'cc-by-sa-4.0', label: 'Creative Commons Attribution-ShareAlike 4.0', wikitext: '{{cc-by-sa-4.0}}' },
  { id: 'cc-by-4.0', label: 'Creative Commons Attribution 4.0', wikitext: '{{cc-by-4.0}}' },
  { id: 'cc0', label: 'CC0 1.0 (public domain dedication)', wikitext: '{{Cc-zero}}' },
]

export function validateUpload(photo: DraftPhoto) {
  return [
    !photo.title.trim() ? 'Commons title' : '',
    !photo.description.trim() ? 'description' : '',
    photo.categories.length === 0 ? 'at least one category' : '',
    !photo.license ? 'license selection' : '',
    !photo.author?.trim() ? 'author' : '',
    !photo.date?.trim() ? 'date created' : '',
    !photo.source?.trim() ? 'source' : '',
    !photo.contributorConfirmed ? 'contributor confirmation' : '',
  ].filter(Boolean)
}

type Api = {
  query?: { tokens?: { csrftoken?: string } }
  upload?: {
    result?: string
    imageinfo?: { descriptionurl?: string }
    warnings?: Record<string, string>
  }
  warnings?: Record<string, string>
  error?: { code: string; info: string }
}

export type UserFriendlyUploadError = {
  title: string
  message: string
  nextStep: string
}

/** Convert technical browser and MediaWiki failures into clear, actionable guidance. */
export function getUserFriendlyUploadError(error: unknown): UserFriendlyUploadError {
  const raw = error instanceof Error ? error.message : String(error ?? '')
  const message = raw.toLowerCase()

  if (message.includes('abusefilter-warning') || message.includes('copyv2')) {
    return {
      title: "Commons couldn't verify this photo",
      message: "Wikimedia's upload protection couldn't confirm that this image is suitable for Commons. This can happen when the image's source or licensing information needs further review.",
      nextStep: "Check that you took the photo yourself or have permission to publish it under a free license. Review the author, date, source and license details. If they are correct, try the Wikimedia Commons Upload Wizard to review its warning.",
    }
  }
  if (message.includes('connect your wikimedia account') || message.includes('session has expired') || message.includes('please connect again') || message.includes('could not refresh your session')) {
    return {
      title: "Connect your Wikimedia account",
      message: "FieldKit couldn't start the upload because you're signed out of Wikimedia Commons or your login session has expired. Your photos and saved details are still on this device.",
      nextStep: "Use the account control at the top of FieldKit to connect to Wikimedia Commons, then select your photos and start the batch again.",
    }
  }
  if (message.includes('permissiondenied') || message.includes('upload right required')) {
    return {
      title: "Your Wikimedia account can't upload this file",
      message: "Commons did not grant this account permission to upload.",
      nextStep: "Make sure you're connected to the Wikimedia account you want to use and check whether that account can upload files on Commons.",
    }
  }
  if (message.includes('401') || message.includes('403') || message.includes('authorization expired') || message.includes('badtoken') || message.includes('not logged in')) {
    return {
      title: "Your Wikimedia connection needs attention",
      message: "FieldKit couldn't authenticate this upload with Wikimedia Commons.",
      nextStep: "Disconnect your Wikimedia account, connect it again, then try the upload once more.",
    }
  }
  if (message.includes('failed to fetch') || message.includes('networkerror') || message.includes('network request failed') || message.includes('load failed') || error instanceof TypeError) {
    return {
      title: "Couldn't reach Wikimedia Commons",
      message: "The upload couldn't reach Wikimedia. Your photo and draft are still saved on this device.",
      nextStep: "Check your internet connection and try again when it is stable. Keep FieldKit open while the upload is running.",
    }
  }
  if (message.includes('commons flagged this upload') || message.includes('already exists') || message.includes('exists:')) {
    return {
      title: "Commons needs you to review this upload",
      message: "Wikimedia found a possible issue with this file, such as a filename that is already in use. The file has not been confirmed as uploaded.",
      nextStep: "Read the warning carefully and resolve it in the upload details or on Wikimedia Commons before trying again. FieldKit won't bypass upload warnings.",
    }
  }
  if (message.includes('did not confirm the upload')) {
    return {
      title: "Commons didn't confirm the upload",
      message: "FieldKit did not receive confirmation that your file was published. It may not have been uploaded.",
      nextStep: "Check your Wikimedia Commons contributions before retrying, so you don't accidentally upload the same file twice.",
    }
  }
  if (message.includes('upload security token')) {
    return {
      title: "Couldn't prepare a secure upload",
      message: "Wikimedia Commons did not provide the security token needed to upload your photo.",
      nextStep: "Reconnect your Wikimedia account and try again. If this keeps happening, try again later.",
    }
  }
  return {
    title: "Your photo wasn't uploaded",
    message: "FieldKit couldn't complete the upload. Your local draft has not been deleted.",
    nextStep: "Check your connection and upload details, then try again. If the problem continues, share the error with the FieldKit team without sharing access tokens.",
  }
}

async function api(params: Record<string, string>, token: string, file?: Blob): Promise<Api> {
  const body = new FormData()
  Object.entries(params).forEach(([key, value]) => body.set(key, value))
  body.set('format', 'json')
  body.set('formatversion', '2')
  if (file) body.set('file', file, params.filename)

  const endpoint = new URL('https://commons.wikimedia.org/w/api.php')
  // OAuth-authenticated Action API CORS requests require `crossorigin` in the URL,
  // including on the preflight request. It must not be sent only in the POST body.
  endpoint.searchParams.set('crossorigin', '')
  const response = await fetch(endpoint.toString(), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body,
    mode: 'cors',
  })

  if (response.status === 401 || response.status === 403) {
    throw new Error('Wikimedia authorization expired or lacks upload permission. Reconnect and check your account permissions.')
  }
  if (!response.ok) {
    throw new Error(`Commons request failed (${response.status}). Check your connection and try again.`)
  }

  const data = await response.json() as Api
  if (data.error) throw new Error(`Commons API error (${data.error.code}): ${data.error.info}`)
  return data
}

function formatWarnings(warnings: Record<string, string>) {
  return Object.entries(warnings).map(([code, detail]) => `${code}: ${detail}`).join('; ')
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

  const categoryWikitext = photo.categories
    .map((category) => category.trim())
    .filter(Boolean)
    .map((category) => `[[Category:${category}]]`)
    .join('\n')

  const description = `{{Information
|description={{${photo.language}|1=${photo.description.trim()}}}
|date=${photo.date!.trim()}
|source=${photo.source!.trim()}
|author=${photo.author!.trim()}
}}

== {{int:license-header}} ==
${license.wikitext}

${categoryWikitext}`
  const filename = photo.title.trim().includes('.')
    ? photo.title.trim()
    : `${photo.title.trim()}.${photo.name.split('.').pop()}`

  // Direct upload publishes immediately. A stashed upload requires a separate
  // filekey completion request, so stash is intentionally omitted here.
  const result = await api({
    action: 'upload',
    filename,
    comment: 'Upload via Commons FieldKit',
    text: description,
    token: csrf,
    ignorewarnings: '0',
  }, accessToken, photo.blob)

  const warnings = result.upload?.warnings ?? result.warnings
  if (warnings && Object.keys(warnings).length > 0) {
    throw new Error(`Commons flagged this upload. Nothing was published. ${formatWarnings(warnings)}`)
  }
  if (result.upload?.result === 'Warning') {
    throw new Error('Commons flagged this upload. Nothing was published. Review the warning in Commons before trying again.')
  }
  if (result.upload?.result !== 'Success') {
    throw new Error('Commons did not confirm the upload. Check your Commons account before retrying.')
  }

  return {
    title: filename,
    url: result.upload.imageinfo?.descriptionurl
      ?? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(filename.replace(/ /g, '_'))}`,
  }
}
