// Keep the draft in this tab only. Never append the editor URL or scene data.
const drafts = new Map()
export const caption = lang => lang === 'ja'
  ? 'Karada Poseでポーズを作りました。\n#KaradaPose\nhttps://hanageruge.com/works/karada-pose'
  : 'I made this pose with Karada Pose.\n#KaradaPose\nhttps://hanageruge.com/en/works/karada-pose'

export function intent(text) {
  const url = new URL('https://x.com/intent/tweet')
  url.searchParams.set('text', text)
  return url.href
}

// Some destinations accept images only. Always leave Copy text available.
export function packet(nav, file, text) {
  if (!file || !nav.share || !nav.canShare) return null
  const files = [file]
  try {
    if (text && nav.canShare({files, text})) return {files, text}
    if (nav.canShare({files})) return {files}
  } catch {}
  return null
}

export function openShare(lang, words, picture, save) {
  const $ = id => document.getElementById(id)
  const dialog = $('sharing'), input = $('shareText'), image = $('shareImage')
  if (dialog.open) return
  const send = $('shareNative'), download = $('shareSave'), copy = $('shareCopy')
  const progress = $('shareProgress'), feedback = $('shareFeedback')
  let closed = false, blob, file, src
  function update() {
    send.hidden = !packet(navigator, file, input.value)
    copy.disabled = !input.value.trim()
    feedback.textContent = ''
  }
  input.value = drafts.get(lang) ?? caption(lang)
  input.oninput = () => { drafts.set(lang, input.value); update() }
  update()
  image.hidden = true
  image.alt = words.preview
  progress.textContent = words.preparing
  download.disabled = true
  download.onclick = () => save(blob, 'pose.png')
  send.disabled = false
  send.onclick = async () => {
    const data = packet(navigator, file, input.value)
    if (!data || send.disabled) return
    send.disabled = true
    feedback.textContent = ''
    try { await navigator.share(data) }
    catch (error) {
      if (!closed && error.name !== 'AbortError') feedback.textContent = words.shareFailed
    } finally { if (!closed) send.disabled = false }
  }
  copy.onclick = async () => {
    const text = input.value
    try {
      await navigator.clipboard.writeText(text)
      if (!closed && text === input.value) feedback.textContent = words.copied
    } catch {
      if (closed) return
      input.focus()
      input.select()
      feedback.textContent = words.copyManually
    }
  }
  $('shareX').onclick = () => window.open(intent(input.value), '_blank', 'noopener,noreferrer')
  $('shareClose').onclick = () => dialog.close()
  dialog.onclose = () => {
    closed = true
    image.removeAttribute('src')
    if (src) URL.revokeObjectURL(src)
    file = blob = null
  }
  dialog.showModal()
  dialog.scrollTop = 0
  // Create the file before the final tap so navigator.share has user activation.
  requestAnimationFrame(() => {
    if (closed) return
    try {
      picture().toBlob(result => {
        if (closed) return
        if (!result) { progress.textContent = words.noImage; return }
        blob = result
        src = URL.createObjectURL(blob)
        image.src = src
        image.hidden = false
        progress.textContent = ''
        download.disabled = false
        if (navigator.canShare && typeof File === 'function') {
          file = new File([blob], 'pose.png', {type: 'image/png'})
          update()
        }
      }, 'image/png')
    } catch { progress.textContent = words.noImage }
  })
}
