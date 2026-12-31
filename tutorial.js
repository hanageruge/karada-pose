// The visitor works directly on the figure. Changing steps only opens panels.
const copy = {
  ja: {
    label: '使い方', back: '戻る', next: '次へ', done: '完了', end: '使い方を閉じる',
    poses: ['ポーズを選ぶ', '一覧から好きな絵を選びます。「走る」などの言葉でも探せます。', 'ポーズが変わりました。「次へ」で横から見てみましょう。'],
    camera: ['回転と拡大', '背景を左右にドラッグ。指2本を広げるか、ホイールで拡大できます。', '正面と横から見比べて、ひじやひざの曲がり方に注目しましょう。'],
    joints: ['関節を動かす', 'ひじや手の白い点をドラッグ。動かす場所を選ぶと、角度も調整できます。', '動かせました！「戻す」で一つ前の形に戻せます。'],
    hands: ['手の形を変える', '「手の形」を開き、左手か右手を選んでピースなどを試しましょう。', '指の形が変わりました。「左右反転」でポーズ全体を反転できます。'],
    save: ['保存とシェア', '「絵を保存」で今の角度を画像に。「ポーズをシェア」で投稿文も作れます。', '後から編集するなら「ポーズを保存（JSON）」でデータを残せます。'],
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
    blocked: 'This hand is holding a prop. Try the other hand or choose another pose.',
    compact: 'Pick an elbow or another body part and drag a slider to change the angle.'
  }
}
const steps = ['poses', 'camera', 'joints', 'hands', 'save']
const panelFor = ['poses', 'poses', 'adjust', 'adjust', 'save']

export function tutorial({ $, tab, orbit, tight }) {
  const start = $('tourStart'), bar = $('tour'), back = $('tourBack'), next = $('tourNext'), end = $('tourEnd')
  const tried = new Set()
  let w, index = 0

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
    $('tourTip').textContent = busy ? w.blocked : done ? after : key === 'joints' && tight() ? w.compact : tip
    $('tourPrevLabel').textContent = back.ariaLabel = w.back
    $('tourNextLabel').textContent = last ? w.done : w.next
    end.title = end.ariaLabel = w.end
    back.disabled = index === 0
  }

  function go(i) {
    index = i
    const panel = panelFor[i]
    if ($(panel).hidden) tab(panel)
    render()
    if (steps[i] !== 'camera') $(panel).scrollTop = 0
    if (steps[i] === 'hands') $('handOpen').scrollIntoView({ block: 'nearest' })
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
