import { useEffect, useRef, useState } from 'react'
import { Check, FileImage, FolderOpen, Globe2, HardDrive, ImagePlus, Languages, Leaf, Plus, Search, ShieldCheck, Sparkles, Wifi, WifiOff, X } from 'lucide-react'
import { deleteDraft, getDrafts, saveDraft, type DraftPhoto } from './storage'
import WikimediaAccount from './WikimediaAccount'
import InstallAppButton from './InstallAppButton'
import { getUserFriendlyUploadError, licenses, uploadToCommons, validateUpload, type UserFriendlyUploadError } from './upload'

type PhotoWithUrl = DraftPhoto & { previewUrl: string }

const formatBytes = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
const titleFromFileName = (fileName: string) => fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || fileName
const getMissingMetadata = (photo: Pick<DraftPhoto, 'title' | 'description' | 'categories'>) => [
  !photo.title.trim() ? 'Commons title' : '',
  !photo.description.trim() ? 'description' : '',
  photo.categories.length === 0 ? 'at least one category' : '',
].filter(Boolean)

export default function App() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [isOnline, setIsOnline] = useState(() => navigator.onLine)
  const [photos, setPhotos] = useState<PhotoWithUrl[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState('')
  const [uploadBusy, setUploadBusy] = useState(false)
  const [uploadError, setUploadError] = useState<UserFriendlyUploadError | null>(null)
  const [view, setView] = useState<'workspace' | 'uploaded'>('workspace')
  const [existingUploadUrl, setExistingUploadUrl] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [batchBusy, setBatchBusy] = useState(false)
  const [batchStatuses, setBatchStatuses] = useState<Record<string, 'waiting' | 'uploading' | 'uploaded' | 'failed'>>({})
  const [batchErrors, setBatchErrors] = useState<Record<string, UserFriendlyUploadError>>({})

  useEffect(() => {
    const updateConnection = () => setIsOnline(navigator.onLine)
    window.addEventListener('online', updateConnection)
    window.addEventListener('offline', updateConnection)
    return () => {
      window.removeEventListener('online', updateConnection)
      window.removeEventListener('offline', updateConnection)
    }
  }, [])

  useEffect(() => {
    let alive = true
    getDrafts().then((items) => {
      if (!alive) return
      const restored = items.map((item) => ({ ...item, title: item.title || titleFromFileName(item.name), previewUrl: URL.createObjectURL(item.blob) }))
      setPhotos(restored)
      const firstPending = restored.find((photo) => !photo.uploadedAt)
      if (firstPending) setActiveId(firstPending.id)
    }).catch(() => setNotice('Local drafts could not be loaded in this browser.'))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => () => photos.forEach((photo) => URL.revokeObjectURL(photo.previewUrl)), [])

  const active = photos.find((photo) => photo.id === activeId) ?? null
  const workspacePhotos = photos.filter((photo) => !photo.uploadedAt)
  const uploadedPhotos = photos.filter((photo) => !!photo.uploadedAt)
  const currentPhotos = view === 'uploaded' ? uploadedPhotos : workspacePhotos
  const visiblePhotos = currentPhotos.filter((photo) => `${photo.title} ${photo.name}`.toLowerCase().includes(query.toLowerCase()))
  const readyCount = workspacePhotos.filter((photo) => getMissingMetadata(photo).length === 0).length
  const needsDetailsCount = workspacePhotos.length - readyCount
  const activeMissing = active ? getMissingMetadata(active) : []

  async function addFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList).filter((file) => file.type.startsWith('image/'))
    if (!files.length) {
      setNotice('Choose image files to add to your workspace.')
      return
    }
    const added: PhotoWithUrl[] = files.map((file) => ({
      id: crypto.randomUUID(),
      name: file.name,
      title: titleFromFileName(file.name),
      type: file.type,
      size: file.size,
      blob: file,
      description: '',
      categories: [],
      language: 'en',
      addedAt: Date.now(),
      previewUrl: URL.createObjectURL(file),
    }))
    try {
      await Promise.all(added.map((photo) => {
        const { previewUrl, ...stored } = photo
        void previewUrl
        return saveDraft(stored)
      }))
      setPhotos((current) => [...added, ...current])
      setView('workspace')
      setActiveId(added[0].id)
      setNotice(`${added.length} photo${added.length === 1 ? '' : 's'} saved on this device.`)
    } catch {
      added.forEach((photo) => URL.revokeObjectURL(photo.previewUrl))
      setNotice('Could not save these files locally. Check available browser storage.')
    }
  }

  async function updateActive(patch: Partial<Pick<DraftPhoto, 'title' | 'description' | 'language' | 'categories' | 'license' | 'contributorConfirmed' | 'author' | 'source' | 'date'>>) {
    if (!active) return
    const updated = { ...active, ...patch }
    const { previewUrl, ...stored } = updated
    void previewUrl
    await saveDraft(stored)
    setPhotos((current) => current.map((photo) => photo.id === active.id ? updated : photo))
  }

  async function removePhoto(id: string) {
    await deleteDraft(id)
    setPhotos((current) => {
      const removed = current.find((photo) => photo.id === id)
      if (removed) URL.revokeObjectURL(removed.previewUrl)
      const next = current.filter((photo) => photo.id !== id)
      if (activeId === id) setActiveId(next[0]?.id ?? null)
      return next
    })
    setNotice('Draft removed from this device.')
  }

  async function markActiveAsUploaded() {
    if (!active) return
    let url: URL
    try {
      url = new URL(existingUploadUrl.trim())
    } catch {
      setNotice('Enter the Wikimedia Commons file page URL first.')
      return
    }
    if (url.hostname !== 'commons.wikimedia.org' || !url.pathname.startsWith('/wiki/File:')) {
      setNotice('Use the Wikimedia Commons File page URL for this photo.')
      return
    }
    const uploadedPhoto = { ...active, uploadedAt: Date.now(), uploadedUrl: url.toString(), uploadedTitle: active.title }
    setPhotos((current) => current.map((photo) => photo.id === active.id ? uploadedPhoto : photo))
    setView('uploaded')
    setExistingUploadUrl('')
    setNotice('Moved this existing Commons upload to your Uploaded history.')
    const { previewUrl, ...stored } = uploadedPhoto
    void previewUrl
    try {
      await saveDraft(stored)
    } catch {
      setNotice('Moved for this session, but FieldKit could not save the uploaded status locally.')
    }
  }

  async function uploadSelected() {
    if (batchBusy || uploadBusy) return
    const selected = workspacePhotos.filter((photo) => selectedIds.includes(photo.id))
    if (!selected.length) return
    setBatchBusy(true)
    setBatchStatuses((current) => {
      const next = { ...current }
      selected.forEach((photo) => { next[photo.id] = 'waiting' })
      return next
    })
    setBatchErrors((current) => {
      const next = { ...current }
      selected.forEach((photo) => delete next[photo.id])
      return next
    })
    let successCount = 0
    let failedCount = 0
    const failedIds: string[] = []
    for (const photo of selected) {
      const missing = validateUpload(photo)
      if (missing.length) {
        failedCount += 1
        failedIds.push(photo.id)
        setBatchStatuses((current) => ({ ...current, [photo.id]: 'failed' }))
        setBatchErrors((current) => ({ ...current, [photo.id]: {
          title: 'This photo needs more details',
          message: 'FieldKit did not send this photo because its upload information is incomplete.',
          nextStep: `Complete ${missing.join(', ')} in the photo details, then select it and retry.`,
        } }))
        continue
      }
      setBatchStatuses((current) => ({ ...current, [photo.id]: 'uploading' }))
      try {
        const result = await uploadToCommons(photo)
        const uploadedPhoto = { ...photo, uploadedAt: Date.now(), uploadedUrl: result.url, uploadedTitle: result.title }
        setPhotos((current) => current.map((item) => item.id === photo.id ? uploadedPhoto : item))
        setBatchStatuses((current) => ({ ...current, [photo.id]: 'uploaded' }))
        successCount += 1
        const { previewUrl, ...stored } = uploadedPhoto
        void previewUrl
        try {
          await saveDraft(stored)
        } catch {
          setNotice(`${result.title} uploaded, but its history could not be saved locally. Check the Commons file page before retrying.`)
        }
      } catch (error) {
        failedCount += 1
        failedIds.push(photo.id)
        setBatchStatuses((current) => ({ ...current, [photo.id]: 'failed' }))
        setBatchErrors((current) => ({ ...current, [photo.id]: getUserFriendlyUploadError(error) }))
      }
    }
    setSelectedIds(failedIds)
    setBatchBusy(false)
    if (successCount > 0) {
      setView('uploaded')
      setActiveId(null)
    } else {
      setView('workspace')
      if (failedIds[0]) setActiveId(failedIds[0])
    }
    setNotice(`Batch finished: ${successCount} uploaded, ${failedCount} need attention.`)
  }

  async function uploadActive() {
    if (!active || active.uploadedAt || uploadBusy) return
    setUploadBusy(true)
    setUploadError(null)
    try {
      const result = await uploadToCommons(active)
      const uploadedPhoto = { ...active, uploadedAt: Date.now(), uploadedUrl: result.url, uploadedTitle: result.title }
      setPhotos((current) => current.map((photo) => photo.id === active.id ? uploadedPhoto : photo))
      setView('uploaded')
      setNotice(`Uploaded ${result.title} to Wikimedia Commons.`)
      const { previewUrl, ...stored } = uploadedPhoto
      void previewUrl
      try {
        await saveDraft(stored)
      } catch {
        setNotice('Upload succeeded, but FieldKit could not save its uploaded status locally. Check your Commons file page before retrying.')
      }
    } catch (error) {
      setUploadError(getUserFriendlyUploadError(error))
    } finally {
      setUploadBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#f7f8f5] text-[#20251f]">
      <header className="sticky top-0 z-20 border-b border-[#e8ebe4] bg-[#fbfcf9]/90 backdrop-blur-xl">
        <div className="mx-auto flex min-h-[72px] max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:h-[72px] sm:flex-nowrap sm:px-8 sm:py-0">
          <a className="flex items-center gap-3" href="#" aria-label="Commons FieldKit home">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#244c3a] text-white"><Leaf size={21} /></span>
            <span><span className="block text-[15px] font-bold tracking-[-0.03em]">Commons <span className="text-[#4c765e]">FieldKit</span></span><span className="block text-[10px] font-medium tracking-[0.16em] text-[#899187]">COMMUNITY MEDIA WORKSPACE</span></span>
          </a>
          <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:flex-nowrap sm:justify-end">
            <WikimediaAccount />
            <InstallAppButton />
            <div className="hidden items-center gap-2 rounded-full border border-[#e4e9e0] bg-white px-3 py-2 text-xs font-medium text-[#637065] sm:flex">{isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}{isOnline ? "Online · saved locally" : "Offline · saved locally"}</div>
            <button onClick={() => inputRef.current?.click()} className="inline-flex items-center gap-2 rounded-full bg-[#244c3a] px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-[#183b2b] sm:px-4"><Plus size={16} /> <span className="hidden sm:inline">Add photos</span><span className="sm:hidden">Add</span></button>
          </div>
          <input ref={inputRef} className="hidden" type="file" accept="image/*" multiple onChange={(event) => event.target.files && addFiles(event.target.files)} />
        </div>
      </header>

      {!isOnline && <div role="status" className="border-b border-[#eadfbd] bg-[#fff8e8] px-5 py-3 text-center text-xs font-medium text-[#765d27]">You are offline. You can keep preparing photos and editing saved drafts. Wikimedia sign-in and uploads need an internet connection.</div>}
      <main className="mx-auto max-w-[1440px] px-5 pb-16 pt-8 sm:px-8 sm:pt-12">
        <section className="mb-9 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#eaf1e9] px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#416b50]"><Sparkles size={13} /> Your field workspace</div>
            <h1 className="text-3xl font-semibold tracking-[-0.055em] sm:text-[42px]">Your stories deserve<br className="hidden sm:block" /> to be <span className="text-[#63866a]">shared.</span></h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#737d72] sm:text-[15px]">Prepare photographs and their details in one calm workspace. Keep working when your connection cannot keep up.</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:min-w-[310px]">
            <div className="rounded-2xl border border-[#e8ebe4] bg-white p-4"><div className="text-[11px] font-semibold uppercase tracking-wider text-[#8b9589]">In your workspace</div><div className="mt-2 text-2xl font-semibold tracking-tight">{workspacePhotos.length.toString().padStart(2, '0')} <span className="text-sm font-medium text-[#8b9589]">photos</span></div><div className="mt-1 text-[10px] text-[#899187]">{uploadedPhotos.length} uploaded</div></div>
            <div className="rounded-2xl border border-[#e8ebe4] bg-white p-4"><div className="text-[11px] font-semibold uppercase tracking-wider text-[#8b9589]">Metadata ready</div><div className="mt-2 text-2xl font-semibold tracking-tight">{readyCount.toString().padStart(2, '0')} <span className="text-sm font-medium text-[#8b9589]">of {workspacePhotos.length}</span></div><div className="mt-1 text-[10px] text-[#899187]">{needsDetailsCount} {needsDetailsCount === 1 ? 'photo needs' : 'photos need'} details</div></div>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(330px,0.85fr)]">
          <section className="min-w-0 rounded-[26px] border border-[#e7ebe3] bg-white p-4 shadow-[0_8px_35px_rgba(31,52,34,0.035)] sm:p-6">
            <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div><h2 className="text-lg font-semibold tracking-tight">{view === 'uploaded' ? 'Uploaded photos' : 'Photo workspace'}</h2><p className="mt-1 text-xs text-[#899187]">{view === 'uploaded' ? 'Published files saved in your FieldKit history.' : 'Your imported media, ready for careful description.'}</p><div className="mt-3 inline-flex rounded-full bg-[#f2f5f0] p-1"><button onClick={() => { setView('workspace'); setActiveId(workspacePhotos[0]?.id ?? null) }} className={`rounded-full px-3 py-1.5 text-[11px] font-semibold ${view === 'workspace' ? 'bg-white text-[#244c3a] shadow-sm' : 'text-[#7d897b]'}`}>Workspace ({workspacePhotos.length})</button><button onClick={() => { setView('uploaded'); setActiveId(uploadedPhotos[0]?.id ?? null) }} className={`rounded-full px-3 py-1.5 text-[11px] font-semibold ${view === 'uploaded' ? 'bg-white text-[#244c3a] shadow-sm' : 'text-[#7d897b]'}`}>Uploaded ({uploadedPhotos.length})</button></div></div>
              <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9ba49a]" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a photo..." className="w-full rounded-full border border-[#e8ebe4] bg-[#fafbf8] py-2.5 pl-9 pr-4 text-xs outline-none transition focus:border-[#8ba993] sm:w-48" /></div>
            </div>
            {view === 'workspace' && workspacePhotos.length > 0 && <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f7f9f5] p-3"><div><p className="text-xs font-semibold">Select photos for batch upload</p><p className="mt-1 text-[10px] text-[#899187]">Uploads run one at a time. Photos with incomplete details are skipped safely.</p></div><div className="flex items-center gap-2"><button type="button" onClick={() => setSelectedIds(workspacePhotos.every((photo) => selectedIds.includes(photo.id)) ? [] : workspacePhotos.map((photo) => photo.id))} disabled={batchBusy || workspacePhotos.length === 0} className="rounded-full border border-[#dce5d9] px-3 py-2 text-[10px] font-semibold text-[#416b50] disabled:opacity-40">{workspacePhotos.length > 0 && workspacePhotos.every((photo) => selectedIds.includes(photo.id)) ? 'Clear selection' : 'Select all'}</button><button type="button" onClick={() => void uploadSelected()} disabled={!isOnline || batchBusy || selectedIds.length === 0} title={!isOnline ? "Reconnect to upload photos" : undefined} className="rounded-full bg-[#244c3a] px-4 py-2 text-[10px] font-semibold text-white disabled:opacity-40">{batchBusy ? 'Uploading queue…' : `Upload selected (${selectedIds.length})`}</button></div></div>}
            {visiblePhotos.length === 0 ? (
              <button onClick={() => inputRef.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); void addFiles(event.dataTransfer.files) }} className="group flex min-h-[340px] w-full flex-col items-center justify-center rounded-[20px] border border-dashed border-[#cbd8c9] bg-[#f8faf6] px-6 text-center transition hover:border-[#72977a] hover:bg-[#f2f7f0]">
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white text-[#527b5b] shadow-sm transition group-hover:-translate-y-1"><ImagePlus size={25} /></span>
                <span className="mt-5 text-base font-semibold">{view === 'uploaded' ? 'No uploads yet' : 'Bring your photos into the fieldkit'}</span>
                <span className="mt-2 max-w-sm text-xs leading-5 text-[#879184]">{view === 'uploaded' ? 'Photos you successfully publish to Wikimedia Commons will appear here.' : 'Select multiple images from your device. Your originals stay on your device while you prepare their details.'}</span>
                {view === 'workspace' && <span className="mt-5 rounded-full bg-[#244c3a] px-5 py-2.5 text-xs font-semibold text-white">Choose photos</span>}
                <span className="mt-3 text-[10px] text-[#a0a99d]">JPG, PNG, WEBP and other browser-supported image formats</span>
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {visiblePhotos.map((photo) => <div key={photo.id} className={`group relative overflow-hidden rounded-2xl border text-left transition ${activeId === photo.id ? 'border-[#527b5b] ring-2 ring-[#527b5b]/15' : 'border-[#edf0ea] hover:border-[#b8c9b8]'}`}><button type="button" onClick={() => setActiveId(photo.id)} className="block w-full text-left"><div className="aspect-[4/3] overflow-hidden bg-[#f1f3ee]"><img src={photo.previewUrl} alt={photo.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" /></div><div className="p-3"><div className="truncate text-xs font-semibold">{photo.title || photo.name}</div><div className="mt-1 text-[10px] text-[#929b90]">{formatBytes(photo.size)} · {getMissingMetadata(photo).length === 0 ? 'Ready' : getMissingMetadata(photo).length + ' details missing'}</div>{batchStatuses[photo.id] && <div className={`mt-2 text-[10px] font-semibold ${batchStatuses[photo.id] === 'uploaded' ? 'text-[#39734b]' : batchStatuses[photo.id] === 'failed' ? 'text-[#a34e42]' : 'text-[#8a713e]'}`}>{batchStatuses[photo.id] === 'waiting' ? 'Waiting in queue' : batchStatuses[photo.id] === 'uploading' ? 'Uploading…' : batchStatuses[photo.id] === 'uploaded' ? 'Uploaded' : 'Failed — review details'}</div>}</div></button>{view === 'workspace' && <label className="absolute right-2 top-2 rounded-lg bg-white/95 p-2 shadow-sm" aria-label={`Select ${photo.title || photo.name} for batch upload`}><input type="checkbox" checked={selectedIds.includes(photo.id)} disabled={batchBusy} onChange={(event) => setSelectedIds((current) => event.target.checked ? [...current, photo.id] : current.filter((id) => id !== photo.id))} /></label>}{activeId === photo.id && <span className="pointer-events-none absolute right-2 bottom-2 rounded-full bg-[#244c3a] p-1.5 text-white"><Check size={12} /></span>}</div>)}
                <button onClick={() => inputRef.current?.click()} className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#d7dfd4] bg-[#fafbf8] text-[#7a8b78] transition hover:border-[#8ba993] hover:bg-[#f3f7f1]"><ImagePlus size={21} /><span className="text-[11px] font-semibold">Add more</span></button>
              </div>
            )}
            {currentPhotos.length > 0 && <div className="mt-5 flex items-center justify-between border-t border-[#eef0eb] pt-4 text-[11px] text-[#8c968a]"><span>{visiblePhotos.length} of {currentPhotos.length} photos</span><span className="inline-flex items-center gap-1.5"><HardDrive size={13} /> Stored on this device</span></div>}
          </section>

          <aside className="space-y-5">
            <section className="rounded-[26px] border border-[#e7ebe3] bg-white p-5 shadow-[0_8px_35px_rgba(31,52,34,0.035)] sm:p-6">
              <div className="mb-5 flex items-center justify-between"><div><h2 className="text-lg font-semibold tracking-tight">Describe your photo</h2><p className="mt-1 text-xs text-[#899187]">Good details help others discover it.</p></div><FileImage size={19} className="text-[#8aa18a]" /></div>
              {active ? (active.uploadedAt ? <div className="space-y-4"><div className="rounded-xl border border-[#dce9dc] bg-[#f1f7ef] p-4"><div className="flex items-center gap-2 text-sm font-semibold text-[#315f40]"><Check size={17} /> Successfully uploaded</div><p className="mt-2 text-xs leading-5 text-[#607565]">This photo has been published to Wikimedia Commons. It has been moved out of your pending workspace and kept in your upload history on this device.</p><a href={active.uploadedUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center rounded-full bg-[#244c3a] px-4 py-2 text-xs font-semibold text-white">Open Commons file page</a></div><div className="overflow-hidden rounded-xl border border-[#e8ebe4]"><img src={active.previewUrl} alt={active.uploadedTitle || active.title} className="aspect-[4/3] w-full object-cover" /><div className="p-3"><p className="text-xs font-semibold">{active.uploadedTitle || active.title}</p><p className="mt-1 text-[10px] text-[#899187]">Uploaded {new Date(active.uploadedAt).toLocaleString()}</p><p className="mt-2 break-all text-[10px] text-[#667366]">{active.uploadedUrl}</p></div></div><button onClick={() => { setView('workspace'); setActiveId(workspacePhotos[0]?.id ?? null) }} className="w-full rounded-full border border-[#dce5d9] px-4 py-2.5 text-xs font-semibold text-[#416b50]">Back to workspace</button></div> : <div className="space-y-4">
                <div className="flex items-center gap-3 rounded-xl bg-[#f7f9f5] p-2.5"><img src={active.previewUrl} alt="" className="h-12 w-12 rounded-lg object-cover" /><div className="min-w-0 flex-1"><div className="truncate text-xs font-semibold">{active.name}</div><div className="mt-1 text-[10px] text-[#929b90]">{formatBytes(active.size)}</div></div><button onClick={() => void removePhoto(active.id)} aria-label="Remove photo" className="rounded-lg p-2 text-[#9ba49a] hover:bg-white hover:text-[#a34e42]"><X size={15} /></button></div>
                <label className="block"><span className="mb-2 block text-xs font-semibold">Commons title</span><input value={active.title || ''} onChange={(event) => void updateActive({ title: event.target.value })} placeholder="A clear, concise title for this photograph" maxLength={180} className="w-full rounded-xl border border-[#e5eae2] bg-[#fcfdfa] p-3 text-xs outline-none transition placeholder:text-[#aab2a7] focus:border-[#8ba993]" /><span className="mt-1 block text-[10px] text-[#9ba49a]">Use a specific title that describes the subject, not just the filename.</span></label>
                <label className="block"><span className="mb-2 block text-xs font-semibold">Description</span><textarea value={active.description} onChange={(event) => void updateActive({ description: event.target.value })} placeholder="What is happening in this photograph? Include useful context..." rows={4} className="w-full resize-y rounded-xl border border-[#e5eae2] bg-[#fcfdfa] p-3 text-xs leading-5 outline-none transition placeholder:text-[#aab2a7] focus:border-[#8ba993]" /></label>
                <label className="block"><span className="mb-2 block text-xs font-semibold">Description language</span><span className="relative block"><Languages size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#89978a]" /><select value={active.language} onChange={(event) => void updateActive({ language: event.target.value })} className="w-full appearance-none rounded-xl border border-[#e5eae2] bg-[#fcfdfa] py-3 pl-9 pr-3 text-xs outline-none focus:border-[#8ba993]"><option value="en">English</option><option value="fr">Français</option><option value="sw">Kiswahili</option><option value="yo">Yorùbá</option><option value="ha">Hausa</option><option value="ig">Igbo</option><option value="pcm">Naijá</option><option value="pt">Português</option></select></span></label>
                <label className="block"><span className="mb-2 block text-xs font-semibold">Categories <span className="font-normal text-[#9ba49a]">(one per line)</span></span><textarea value={active.categories.join('\n')} onChange={(event) => void updateActive({ categories: event.target.value.split('\n').map((value) => value.trim()).filter(Boolean) })} placeholder="People of Nigeria\nCommunity events" rows={3} className="w-full resize-y rounded-xl border border-[#e5eae2] bg-[#fcfdfa] p-3 text-xs leading-5 outline-none transition placeholder:text-[#aab2a7] focus:border-[#8ba993]" /></label>
                <label className="block"><span className="mb-2 block text-xs font-semibold">Author</span><input value={active.author || ''} onChange={(event) => void updateActive({ author: event.target.value })} placeholder="Photographer or rights holder" className="w-full rounded-xl border border-[#e5eae2] bg-[#fcfdfa] p-3 text-xs outline-none focus:border-[#8ba993]" /></label>
                <label className="block"><span className="mb-2 block text-xs font-semibold">Date created</span><input value={active.date || ''} onChange={(event) => void updateActive({ date: event.target.value })} placeholder="YYYY-MM-DD or explain if unknown" className="w-full rounded-xl border border-[#e5eae2] bg-[#fcfdfa] p-3 text-xs outline-none focus:border-[#8ba993]" /></label>
                <label className="block"><span className="mb-2 block text-xs font-semibold">Source</span><input value={active.source || ''} onChange={(event) => void updateActive({ source: event.target.value })} placeholder="{{own}} or a source URL / reference" className="w-full rounded-xl border border-[#e5eae2] bg-[#fcfdfa] p-3 text-xs outline-none focus:border-[#8ba993]" /></label>
                {batchErrors[active.id] && <div role="alert" className="rounded-xl border border-[#ead8d2] bg-[#fff8f5] p-3"><p className="text-xs font-semibold text-[#8e3f32]">{batchErrors[active.id].title}</p><p className="mt-1 text-[11px] leading-5 text-[#6f514a]">{batchErrors[active.id].message}</p><p className="mt-2 text-[11px] leading-5 text-[#6f514a]">{batchErrors[active.id].nextStep}</p><button type="button" onClick={() => setSelectedIds((current) => current.includes(active.id) ? current : [...current, active.id])} className="mt-2 text-[11px] font-semibold text-[#416b50] underline">Select this photo to retry</button></div>}
                <section className="rounded-xl border border-[#e5eae2] p-3"><h3 className="text-xs font-semibold">Upload review</h3><p className="mt-2 break-all text-[10px] text-[#667366]">Filename: {active.name}</p><p className="mt-1 text-[10px] text-[#667366]">Title: {active.title || '—'} · Language: {active.language}</p><p className="mt-1 text-[10px] text-[#667366]">Description: {active.description || '—'}</p><p className="mt-1 text-[10px] text-[#667366]">Categories: {active.categories.join(', ') || '—'}</p><p className="mt-1 text-[10px] text-[#667366]">Author: {active.author || '—'} · Date: {active.date || '—'}</p><p className="mt-1 text-[10px] text-[#667366]">Source: {active.source || '—'}</p><label className="mt-3 block text-xs font-semibold">License<select value={active.license || ''} onChange={(event) => void updateActive({ license: event.target.value, contributorConfirmed: false })} className="mt-2 w-full rounded-xl border border-[#e5eae2] bg-[#fcfdfa] p-3 text-xs"><option value="">Choose a license</option>{licenses.map((license) => <option key={license.id} value={license.id}>{license.label}</option>)}</select></label><label className="mt-3 flex items-start gap-2 text-[11px] leading-4"><input type="checkbox" checked={!!active.contributorConfirmed} onChange={(event) => void updateActive({ contributorConfirmed: event.target.checked })} />I am the rights holder or authorized to contribute this work under the selected license.</label>{validateUpload(active).length > 0 && <p className="mt-2 text-[10px] text-[#85652d]">Complete {validateUpload(active).join(', ')} before uploading.</p>}<details className="mt-3 rounded-lg bg-[#f8faf6] p-3"><summary className="cursor-pointer text-[11px] font-semibold text-[#527b5b]">Already uploaded this photo?</summary><p className="mt-2 text-[10px] leading-4 text-[#7b8879]">If you uploaded it before this FieldKit update, paste its Commons file page link to move it into Uploaded history without uploading it again.</p><input value={existingUploadUrl} onChange={(event) => setExistingUploadUrl(event.target.value)} placeholder="https://commons.wikimedia.org/wiki/File:..." className="mt-2 w-full rounded-lg border border-[#e5eae2] bg-white p-2.5 text-[10px] outline-none focus:border-[#8ba993]" /><button type="button" onClick={() => void markActiveAsUploaded()} disabled={!existingUploadUrl.trim()} className="mt-2 w-full rounded-full border border-[#dce5d9] px-3 py-2 text-[10px] font-semibold text-[#416b50] disabled:opacity-40">Move to Uploaded history</button></details><button type="button" disabled={!isOnline || uploadBusy || batchBusy || validateUpload(active).length > 0} onClick={() => void uploadActive()} className="mt-3 w-full rounded-full bg-[#244c3a] px-4 py-2.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">{uploadBusy ? 'Uploading…' : 'Upload to Wikimedia Commons'}</button>{uploadError && <div role="alert" className="mt-3 rounded-xl border border-[#ead8d2] bg-[#fff8f5] p-3 text-left"><div className="text-xs font-semibold text-[#8e3f32]">{uploadError.title}</div><p className="mt-1 text-[11px] leading-5 text-[#6f514a]">{uploadError.message}</p><p className="mt-2 text-[11px] leading-5 text-[#6f514a]"><span className="font-semibold">What to do: </span>{uploadError.nextStep}</p>{uploadError.title === "Commons couldn't verify this photo" && <a className="mt-2 inline-block text-[11px] font-semibold text-[#416b50] underline" href="https://commons.wikimedia.org/wiki/Special:UploadWizard" target="_blank" rel="noreferrer">Open Wikimedia Commons Upload Wizard</a>}</div>}</section>
                <div className="rounded-xl p-3 text-[10px] leading-4" style={{ backgroundColor: activeMissing.length === 0 ? '#edf6ed' : '#fff7e8', color: activeMissing.length === 0 ? '#416b50' : '#85652d' }}><div className="flex items-center gap-2 font-semibold">{activeMissing.length === 0 ? <Check size={14} /> : <ShieldCheck size={14} />}{activeMissing.length === 0 ? 'Metadata complete' : 'Needs a little more detail'}</div>{activeMissing.length > 0 && <p className="mt-1">Add {activeMissing.join(', ')} to mark this photo as ready.</p>}<p className="mt-1 opacity-80">Changes are saved to this browser as you edit. Nothing is uploaded to Wikimedia yet.</p></div>
              </div>) : <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl bg-[#f8faf6] px-5 text-center"><FolderOpen size={25} className="text-[#9aaa98]" /><p className="mt-3 text-sm font-semibold">Select a photo to begin</p><p className="mt-1 max-w-[220px] text-xs leading-5 text-[#929b90]">Choose an image from your workspace to add its description and categories.</p></div>}
            </section>
            <section className="rounded-[22px] bg-[#244c3a] p-5 text-white"><div className="flex items-center gap-2 text-sm font-semibold"><Globe2 size={17} /> Built for the field</div><p className="mt-2 text-xs leading-5 text-white/70">Prepare contributions wherever the work happens. Connect and upload when you are ready.</p><div className="mt-4 flex items-center justify-between border-t border-white/15 pt-3 text-[10px] text-white/65"><span className="inline-flex items-center gap-1.5"><Wifi size={12} /> Offline-first foundation</span><span>v0.1.0</span></div></section>
          </aside>
        </div>
        {notice && <div role="status" className="fixed bottom-5 left-1/2 z-30 flex max-w-[calc(100%-32px)] -translate-x-1/2 items-center gap-3 rounded-full border border-[#dce5d9] bg-white px-4 py-3 text-xs font-medium text-[#42634a] shadow-xl"><Check size={15} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss" className="ml-1 text-[#899187]"><X size={14} /></button></div>}
      </main>
      <footer className="border-t border-[#e8ebe4] px-5 py-6 text-center text-[10px] text-[#9aa398]">Commons FieldKit · An independent community project · Not affiliated with the Wikimedia Foundation</footer>
    </div>
  )
}

