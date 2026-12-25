import { openDB } from 'idb'

export interface DraftPhoto {
  id: string
  name: string
  title: string
  type: string
  size: number
  blob: Blob
  description: string
  categories: string[]
  language: string
  addedAt: number
  license?: string
  author?: string
  source?: string
  date?: string
  contributorConfirmed?: boolean
}

const dbPromise = openDB('commons-fieldkit', 1, {
  upgrade(db) {
    db.createObjectStore('photos', { keyPath: 'id' })
  },
})

export async function getDrafts(): Promise<DraftPhoto[]> {
  return (await dbPromise).getAll('photos')
}

export async function saveDraft(photo: DraftPhoto): Promise<void> {
  await (await dbPromise).put('photos', photo)
}

export async function deleteDraft(id: string): Promise<void> {
  await (await dbPromise).delete('photos', id)
}
