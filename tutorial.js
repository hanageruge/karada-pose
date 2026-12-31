import { spotlight } from './spotlight.js'

// The visitor works directly on the figure. Changing steps only opens panels.
const copy = {
  ja: {
    label: '使い方', back: '戻る', next: '次へ', done: '完了', end: '使い方を閉じる',
    poses: ['ポーズを選ぶ', '絵を選ぶと、人形が同じポーズになります。「走る」などの言葉でも探せます。', 'ポーズが変わりました。「次へ」で横から見てみましょう。'],
    camera: ['回転と拡大', '背景を左右にドラッグ。指2本を広げるか、ホイールで拡大できます。', '正面と横から見比べて、ひじやひざの曲がり方に注目しましょう。'],
    joints: ['関節を動かす', '手やひじの白い点をつかんでドラッグ。スライダーで角度を微調整できます。', '動かせました！「戻す」で一つ前の形に戻せます。'],
    hands: ['手の形を変える', '「手の形」を開き、左手か右手を選んでピースなどを試しましょう。', '指の形が変わりました。「左右反転」でポーズ全体を反転できます。'],
    save: ['保存とシェア', '「絵を保存」で今の角度を画像に。「ポーズをシェア」で投稿文も作れます。', '後から編集するなら「ポーズを保存（JSON）」でデータを残せます。'],
    pick: '左手か右手を選び、下の絵を押してみましょう。指の形だけが変わります。',
    blocked: '道具を持つ手は形を変えられません。反対の手か、別のポーズを選びましょう。',
    compact: '「動かす場所」でひじなどを選び、スライダーで角度を変えましょう。'
  },
  en: {
    label: 'How to use', back: 'Back', next: 'Next', done: 'Done', end: 'Close tutorial',
    poses: ['Pick a pose', 'Choose a picture from the list or search for “running”.', 'Your pose is on screen. Choose Next to try a side view.'],
    camera: ['Rotate and zoom', 'Drag the background to turn. Spread two fingers or use the wheel to zoom.', 'Compare the bend of the elbows and knees from the front and side.'],
    joints: ['Move a joint', 'Drag a white dot on a hand or elbow. Select a body part to fine-tune its angles.', 'You moved a joint! Use Undo to go back one change.'],
    hands: ['Shape the hands', 'Open Hand shapes. Pick a hand and try a gesture like the peace sign.', 'The fingers changed. Use Mirror to flip the whole pose.'],
    save: ['Save and share', 'Save a PNG of this angle, or choose Share pose to add a caption.', 'To keep editing later, choose Save pose file (JSON).'],
    pick: 'Choose the left or right hand, then pick a gesture to change the fingers.',
    blocked: 'This hand is holding a prop. Try the other hand or choose another pose.',
    compact: 'Pick an elbow or another body part and drag a slider to change the angle.'
  }
}
const steps = ['poses', 'camera', 'joints', 'hands', 'save']
const panelFor = ['poses', 'poses', 'adjust', 'adjust', 'save']

export function tutorial({ $, tab, orbit, tight, dots }) {
  const start = $('tourStart'), bar = $('tour'), back = $('tourBack'), next = $('tourNext'), end = $('tourEnd')
  const tried = new Set()
  let w, index = 0

  // Only highlight the visible part of long, scrollable lists.
  function visible(panel, first, last = first) {
    const clip = $(panel).getBoundingClientRect()
    const a = $(first).getBoundingClientRect(), b = $(last).getBoundingClientRect()
    const top = Math.max(clip.top, a.top), bottom = Math.min(clip.bottom, b.bottom)
    return bottom > top ? { left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top, bottom } : $(panel)
  }

  function joints() {
    if (tight()) return $('part')
    // Use the same projected positions as the white handles, including after a drag or zoom.
    const r = $('stage').getBoundingClientRect()
    const onScreen = dots().filter(p => p.x >= 0 && p.x < r.width && p.y >= 0 && p.y < r.height)
    const arms = onScreen.filter(p => /^(hand|elbow)/.test(p.id))
    const selected = onScreen.filter(p => p.id === $('part').value)
    const marks = arms.length ? [...arms, ...selected] : onScreen
    if (!marks.length) return $('part')
    const xs = marks.map(p => p.x + r.left), ys = marks.map(p => p.y + r.top)
    return {
      left: Math.max(r.left, Math.min(...xs) - 25), right: Math.min(r.right, Math.max(...xs) + 25),
      top: Math.max(r.top, Math.min(...ys) - 25), bottom: Math.min(r.bottom, Math.max(...ys) + 25)
    }
  }

  const focus = spotlight(bar, () => {
    switch (steps[index]) {
      case 'poses': {
        // Keep the tab strip usable on a phone when the card sits above the search box.
        const list = visible('poses', 'search', $('list').childElementCount ? 'list' : 'count')
        return $('grip').offsetHeight ? [$('tab-poses'), list] : list
      }
      case 'camera': {
        const r = $('stage').getBoundingClientRect()
        // In landscape leave room for the guide next to the model, even on a small phone.
        const inset = $('grip').offsetHeight ? 12 : Math.max(12, Math.min(44, 304 - (innerWidth - r.right)))
        return {
          left: r.left + inset, right: r.right - inset, top: r.top + 10,
          bottom: tight() ? r.bottom - 10 : $('tools').getBoundingClientRect().top - 4
        }
      }
      case 'joints': return joints()
      case 'hands': return visible('adjust', $('handPicker').hidden ? 'handOpen' : 'handPicker')
      case 'save': return visible('save', 'shareOpen', 'png')
    }
  })

  function render() {
    if (bar.hidden) return
    const key = steps[index], last = index === steps.length - 1
    const [title, tip, after] = w[key]
    const busy = key === 'hands' && !$('handPicker').hidden && $('hand-point')?.disabled
    const done = tried.has(key) && !busy
    bar.dataset.topic = key
    bar.classList.toggle('finished', last)
    $('tourCheck').toggleAttribute('hidden', !done)
    $('tourStep').textContent = (index + 1) + ' / ' + steps.length
    $('tourTitle').textContent = title
    let hint = done ? after : tip
    if (busy) hint = w.blocked
    else if (!done && key === 'hands' && !$('handPicker').hidden) hint = w.pick
    else if (!done && key === 'joints' && tight()) hint = w.compact
    $('tourTip').textContent = hint
    $('tourPrevLabel').textContent = back.ariaLabel = w.back
    $('tourNextLabel').textContent = last ? w.done : w.next
    end.title = end.ariaLabel = w.end
    back.disabled = index === 0
    focus.refresh()
  }

  function go(i) {
    index = i
    const panel = panelFor[i]
    if ($(panel).hidden) tab(panel)
    render()
    if (steps[i] !== 'camera') $(panel).scrollTop = 0
    if (steps[i] === 'hands') {
      if ($('handPicker').hidden) $('handOpen').scrollIntoView({ block: 'nearest' })
      else $('handPicker').scrollIntoView({ block: 'start' })
    }
    if (back.disabled && document.activeElement === back) next.focus({ preventScroll: true })
  }
  function begin() {
    tried.clear()
    bar.hidden = false
    start.setAttribute('aria-expanded', 'true')
    go(0)
    next.focus({ preventScroll: true })
  }
  function close() {
    focus.clear()
    bar.hidden = true
    delete bar.dataset.topic
    start.setAttribute('aria-expanded', 'false')
    start.focus({ preventScroll: true })
    const url = new URL(location.href)
    if (url.searchParams.get('tutorial') === '1') {
      url.searchParams.delete('tutorial')
      try { history.replaceState(history.state, '', url) } catch {}
    }
  }
  function mark(key) {
    if (bar.hidden || steps[index] !== key || tried.has(key)) return
    tried.add(key)
    render()
  }

  start.onclick = () => bar.hidden ? begin() : close()
  end.onclick = close
  next.onclick = () => index === steps.length - 1 ? close() : go(index + 1)
  back.onclick = () => go(index - 1)
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !bar.hidden && !e.defaultPrevented && e.target !== $('search') && !$('sharing').open) close()
  })
  $('search').addEventListener('input', () => { if (!bar.hidden && steps[index] === 'poses') focus.refresh() })
  $('list').addEventListener('click', e => { if (e.target.closest('button')) mark('poses') })
  // Ignore automatic camera changes during resizing or loading a pose.
  let moving = false
  orbit.addEventListener('start', () => { moving = true })
  orbit.addEventListener('change', () => { if (moving) mark('camera') })
  orbit.addEventListener('end', () => { moving = false })
  $('sliders').addEventListener('change', () => mark('joints'))
  $('handPicker').addEventListener('click', e => {
    if (e.target.closest('.handGrid button, .handPair button')) mark('hands')
    else if (e.target.closest('.handControls button')) render()
  })

  return {
    mark, render,
    track() { if (!bar.hidden && steps[index] === 'joints') focus.refresh() },
    ready() {
      start.disabled = false
      if (new URLSearchParams(location.search).get('tutorial') === '1' && !location.hash) begin()
    },
    language(lang) {
      w = copy[lang]
      $('tourLabel').textContent = start.ariaLabel = w.label
      render()
    },
    follow(panel) {
      if (!bar.hidden && panelFor[index] !== panel) go(panelFor.indexOf(panel))
    }
  }
}
