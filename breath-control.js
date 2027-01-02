// Shared local editor control. Off on open. Playback never touches the
// pose/undo stacks, the small library pictures, or saved JSON.
import {breathe} from './breath.js'

export function breathControl(person,loadBones,refresh,language) {
  const pane=document.createElement('div')
  pane.id='breathing'
  pane.innerHTML='<label for="inspiration"></label><button type="button" id="breathPlay"></button><input id="inspiration" type="range" min="0" max="100" step="0.1" value="0"><output for="inspiration" aria-live="off">0%</output>'
  const [label,button,input,number]=pane.children
  const style=document.createElement('style')
  style.textContent=`
#breathing {display:grid;grid-template-columns:auto auto minmax(60px,1fr) 3.2em;align-items:center;gap:8px;margin:7px 0 5px;font-size:14px;line-height:1.4}
#breathing label {margin:0;display:block;color:inherit;font-weight:500}
#breathing button {width:auto;min-width:48px;min-height:42px;font-size:13px;border:1px solid color-mix(in srgb,currentColor 23%,transparent);border-radius:10px;padding:4px 10px}
#breathing input {height:42px;width:100%;min-width:0;margin:0;cursor:ew-resize;accent-color:var(--pick,#2081be)}
#breathing output {text-align:right;font-size:13px;font-variant-numeric:tabular-nums}
@media (max-width:350px){#breathing{gap:4px;font-size:13px}#breathing button{padding:4px 5px}}
`
  document.head.append(style)
  document.getElementById('look').after(pane)
  let playing=false,frame,phase=0,last=null,level=0
  const pending=new WeakSet()
  function labels(){
    const ja=language()==='ja'
    label.textContent=ja?'呼吸':'Breath'
    button.textContent=playing?(ja?'一時停止':'Pause'):(ja?'再生':'Play')
    button.setAttribute('aria-pressed',String(playing))
    input.setAttribute('aria-label',ja?'吸気の割合（説明用）':'Inspiration level (illustrative)')
    pane.title=ja?'右へ動かすと吸気。画像に反映し、ポーズデータには保存しません。':'Slide right to inhale. Included in images, not in pose data.'
  }
  function set(value){
    level=value
    input.value=level*100
    number.textContent=Math.round(level*100)+'%'
    refresh()
  }
  function tick(time){
    if(!playing)return
    if(last!==null)phase=(phase+Math.min(125,time-last)*Math.PI/3400)%(2*Math.PI)
    last=time
    set(.5-.5*Math.cos(phase))
    frame=requestAnimationFrame(tick)
  }
  // A large manual seek can leave one frame of the preceding contact
  // shadow. Once at rest, draw one more frame using the final skin buffers.
  let settle
  function play(on){
    cancelAnimationFrame(settle)
    cancelAnimationFrame(frame)
    playing=on
    last=null
    if(on)frame=requestAnimationFrame(tick)
    else settle=requestAnimationFrame(()=>requestAnimationFrame(refresh))
    labels()
  }
  button.onclick=()=>play(!playing)
  input.oninput=()=>{
    play(false)
    const t=input.valueAsNumber/100
    phase=Math.acos(1-2*t)
    set(t)
  }
  document.addEventListener('visibilitychange',()=>{last=null})
  labels()
  function value(anchors=false){
    const me=person()
    if((!level&&!anchors)||!me)return 0
    if(me.parts.some(p=>p.userData.name==='bones'))return level
    if(!pending.has(me)) {
      pending.add(me)
      Promise.resolve(loadBones(me)).then(refresh).catch(error=>{
        play(false)
        set(0)
        console.error(error)
      }).finally(()=>pending.delete(me))
    }
    return 0
  }
  return {labels,value,play,render:(copies,draw,anchors=false)=>breathe(person(),copies,value(anchors),0,draw,anchors)}
}
