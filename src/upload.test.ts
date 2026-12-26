import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getValidWikimediaAccessToken } from './auth'
import type { DraftPhoto } from './storage'
import { getUserFriendlyUploadError, uploadToCommons, validateUpload } from './upload'

vi.mock('./auth', () => ({ getValidWikimediaAccessToken: vi.fn() }))
const mockedGetToken = vi.mocked(getValidWikimediaAccessToken)

function makePhoto(overrides: Partial<DraftPhoto> = {}): DraftPhoto {
  return {
    id: 'draft-1', name: 'community-event.jpg', title: 'Community event.jpg',
    type: 'image/jpeg', size: 3, blob: new Blob(['img']),
    description: 'A community event in Uyo.', categories: ['Community events in Akwa Ibom'],
    language: 'en', addedAt: 1, license: 'cc-by-4.0', contributorConfirmed: true,
    author: 'Mekjah Bassey', date: '2026-12-25', source: '{{own}}',
    ...overrides,
  }
}
function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('Commons upload', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    mockedGetToken.mockResolvedValue('test-access-token')
  })

  it('blocks incomplete metadata, license selection, and missing confirmation', async () => {
    const photo = makePhoto({ title: ' ', description: '', categories: [], license: '', author: '', date: '', source: '', contributorConfirmed: false })
    expect(validateUpload(photo)).toEqual(['Commons title', 'description', 'at least one category', 'license selection', 'author', 'date created', 'source', 'contributor confirmation'])
    await expect(uploadToCommons(photo)).rejects.toThrow('Complete Commons title')
  })

  it('uploads the original Blob and only reports success after Commons confirms', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ query: { tokens: { csrftoken: 'csrf-token' } } }))
      .mockResolvedValueOnce(jsonResponse({ upload: { result: 'Success', imageinfo: { descriptionurl: 'https://commons.wikimedia.org/wiki/File:Community_event.jpg' } } }))
    vi.stubGlobal('fetch', fetchMock)
    const photo = makePhoto()
    const result = await uploadToCommons(photo)
    expect(result.url).toBe('https://commons.wikimedia.org/wiki/File:Community_event.jpg')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    for (const [requestUrl] of fetchMock.mock.calls) {
      expect(String(requestUrl)).toContain('crossorigin=')
    }
    const body = fetchMock.mock.calls[1][1]?.body as FormData
    expect(body.get('stash')).toBeNull()
    expect(body.get('ignorewarnings')).toBe('0')
    expect(String(body.get('text'))).toContain('|author=Mekjah Bassey')
    expect(String(body.get('text'))).toContain('|date=2026-12-25')
    expect(String(body.get('text'))).toContain('|source={{own}}')
    expect(String(body.get('text'))).toContain('[[Category:Community events in Akwa Ibom]]')
    expect(String(body.get('text'))).not.toContain('\\\\n[[Category:')
    const uploadedFile = body.get('file')
    expect(uploadedFile).toBeInstanceOf(Blob)
    expect(await (uploadedFile as Blob).text()).toBe(await photo.blob.text())
  })

  it('surfaces nested Commons warnings and never retries them', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ query: { tokens: { csrftoken: 'csrf-token' } } }))
      .mockResolvedValueOnce(jsonResponse({ upload: { result: 'Warning', warnings: { exists: 'A file with this name already exists.' }, filekey: 'temporary-key' } }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(uploadToCommons(makePhoto())).rejects.toThrow('exists: A file with this name already exists.')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('reports API permission errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(jsonResponse({ error: { code: 'permissiondenied', info: 'Upload right required.' } })))
    await expect(uploadToCommons(makePhoto())).rejects.toThrow('Commons API error (permissiondenied)')
  })

  it('reports HTTP authorization failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(jsonResponse({}, 403)))
    await expect(uploadToCommons(makePhoto())).rejects.toThrow('Wikimedia authorization expired or lacks upload permission.')
  })

  it('reports network failures without retrying', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch'))
    vi.stubGlobal('fetch', fetchMock)
    await expect(uploadToCommons(makePhoto())).rejects.toThrow('Failed to fetch')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('turns Commons abuse-filter warnings into clear guidance for contributors', () => {
    const details = getUserFriendlyUploadError(new Error('Commons API error (abusefilter-warning): ⧼abusefilter-warning-copyv2⧽'))
    expect(details.title).toBe("Commons couldn't verify this photo")
    expect(details.message).toContain("source or licensing information")
    expect(details.nextStep).toContain('Upload Wizard')
  })

  it('explains that contributors need to connect their Wikimedia account', () => {
    const details = getUserFriendlyUploadError(new Error('Connect your Wikimedia account before continuing.'))
    expect(details.title).toBe('Connect your Wikimedia account')
    expect(details.message).toContain("you're signed out")
    expect(details.nextStep).toContain('start the batch again')
  })

  it('explains network and permission errors without exposing API codes', () => {
    const network = getUserFriendlyUploadError(new TypeError('Failed to fetch'))
    expect(network.title).toBe("Couldn't reach Wikimedia Commons")
    expect(network.message).toContain('still saved on this device')

    const permission = getUserFriendlyUploadError(new Error('Commons API error (permissiondenied): Upload right required.'))
    expect(permission.title).toBe("Your Wikimedia account can't upload this file")
    expect(permission.message).not.toContain('permissiondenied')
  })

  it('leaves the local draft object and original Blob intact after success', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(jsonResponse({ query: { tokens: { csrftoken: 'csrf-token' } } }))
      .mockResolvedValueOnce(jsonResponse({ upload: { result: 'Success' } })))
    const photo = makePhoto()
    const originalBlob = photo.blob
    await uploadToCommons(photo)
    expect(photo.blob).toBe(originalBlob)
    expect(photo.title).toBe('Community event.jpg')
    expect(photo.description).toBe('A community event in Uyo.')
  })
})
