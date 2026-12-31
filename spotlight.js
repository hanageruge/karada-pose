// Put a coach mark next to the live control. The halo never intercepts input.
export function spotlight(card, readTarget) {
  const spot = document.createElement('div')
  spot.id = 'tourSpot'
  spot.hidden = true
  spot.setAttribute('aria-hidden', 'true')
  document.body.appendChild(spot)
  const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
  const px = n => Math.round(n) + 'px'
  const viewport = window.visualViewport
  let frame = 0, active = false, topic
  const resize = new ResizeObserver(refresh)

  function layout() {
    frame = 0
    if (card.hidden || !active) return
    const x = Math.max(0, viewport?.offsetLeft || 0), y = Math.max(0, viewport?.offsetTop || 0)
    const w = Math.min(innerWidth, viewport?.width || innerWidth)
    const h = Math.min(innerHeight, viewport?.height || innerHeight)
    const bounds = getComputedStyle(spot)
    const l = x + Math.max(10, parseFloat(bounds.paddingLeft))
    const r = x + w - Math.max(10, parseFloat(bounds.paddingRight))
    const t = y + Math.max(10, parseFloat(bounds.paddingTop))
    const b = y + h - Math.max(10, parseFloat(bounds.paddingBottom))
    const targets = [readTarget()].flat().filter(Boolean)
    const rects = targets.map(el => el.getBoundingClientRect?.() || el)
      .filter(a => a.right > a.left && a.bottom > a.top && a.left < x+w && a.top < y+h && a.right > x && a.bottom > y)
    const gap = 17
    let left = clamp(Math.min(...rects.map(a => a.left)) - 5, x+4, x+w-24)
    let top = clamp(Math.min(...rects.map(a => a.top)) - 5, y+4, y+h-24)
    let right = clamp(Math.max(...rects.map(a => a.right)) + 5, left+20, x+w-4)
    let bottom = clamp(Math.max(...rects.map(a => a.bottom)) + 5, top+20, y+h-4)
    if (!rects.length) {
      // Between frames a tab, a dialog or a filtered list may hide its anchor.
      spot.hidden = true
      delete card.dataset.side
      Object.assign(card.style, { width:px(Math.min(348,r-l)), left:px((l+r-Math.min(348,r-l))/2), top:px(t) })
      return
    }
    const above = top-t-gap, below = b-bottom-gap
    const side = Math.max(left-l, r-right) - gap
    const sideways = side >= 270 && (w >= 700 || Math.max(above, below) < 198)
    const width = Math.min(348, sideways ? side : r-l)
    card.style.width = px(width)
    card.style.maxHeight = px(b-t)
    const height = card.offsetHeight
    let cx, cy, edge, point
    if (sideways) {
      const onRight = r-right >= left-l
      edge = onRight ? 'left' : 'right'
      cx = onRight ? right+gap : left-gap-width
      cy = clamp((top+bottom-height)/2, t, b-height)
      point = clamp((top+bottom)/2-cy, 23, height-23)
    } else {
      const onTop = above >= below
      // For large canvases on small phones, crop the halo, never the actual control.
      const room = Math.max(48, b-t-gap-46)
      if (height > room) card.style.maxHeight = px(room)
      const ch = card.offsetHeight
      if (onTop) top = Math.max(top, t+ch+gap)
      else bottom = Math.min(bottom, b-ch-gap)
      edge = onTop ? 'bottom' : 'top'
      cx = clamp((left+right-width)/2, l, r-width)
      cy = onTop ? top-gap-ch : bottom+gap
      point = clamp((left+right)/2-cx, 23, width-23)
    }
    Object.assign(spot.style, {left:px(left), top:px(top), width:px(right-left), height:px(bottom-top)})
    Object.assign(card.style, {left:px(cx), top:px(cy)})
    card.style.setProperty('--tip-position', px(point))
    card.dataset.side = edge
    spot.hidden = false
    if (topic !== card.dataset.topic) {
      topic = card.dataset.topic
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        card.animate?.([{opacity:.45,transform:'scale(.975)'},{opacity:1,transform:'scale(1)'}], {duration:145,easing:'ease-out'})
        spot.animate?.([{outlineOffset:'7px'},{outlineOffset:'0px'}], {duration:185,easing:'ease-out'})
      }
    }
  }

  function refresh() {
    if (card.hidden) return
    if (!active) {
      active = true
      for (const el of [card, document.body, document.getElementById('stage')]) if (el) resize.observe(el)
      window.addEventListener('resize', refresh)
      document.addEventListener('scroll', refresh, true)
      viewport?.addEventListener('resize', refresh)
      viewport?.addEventListener('scroll', refresh)
    }
    if (!frame) frame = requestAnimationFrame(layout)
  }

  function clear() {
    active = false
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    topic = undefined
    spot.hidden = true
    delete card.dataset.side
    resize.disconnect()
    window.removeEventListener('resize', refresh)
    document.removeEventListener('scroll', refresh, true)
    viewport?.removeEventListener('resize', refresh)
    viewport?.removeEventListener('scroll', refresh)
  }
  return { refresh, clear }
}
