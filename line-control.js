import {members,region,regions,paths} from './pathways.js'
import {renderLines} from './line-render.js'
import {profiles} from './build-profile.js'
import {withDefinition} from './tissue.js'

const layers={
  off:['なし','Off'], relief:['陰影','Relief'], lines:['ライン','Lines'], bundle:['筋束','Fibres']
}
const sections={
  auto:['選択した関節','Selected joint'],all:['全身の筋','Full body'],
  neck:['首','Neck'],shoulder:['肩まわり','Shoulder'],front:['胸・脇','Chest'],back:['背中','Back'],
  abdomen:['お腹・脇腹','Abdomen'],arm:['上腕','Upper arm'],forearm:['前腕・手','Forearm and hand'],
  leg:['脚・足','Leg and foot'],glutes:['お尻','Glutes'],adductors:['内もも','Inner thigh'],thigh:['太もも','Thigh'],calf:['すね・ふくらはぎ','Lower leg']
}
const sides={LR:['両側','Both'],L:['左','Left'],R:['右','Right']}

export function lineControl(refresh,language,part,look,old){
  const pane=document.createElement('div')
  pane.id='muscle-controls'
  pane.innerHTML='<div><strong></strong><div role="group" id="muscle-mode"></div></div><div><select id="muscle-path"></select><select id="muscle-side"></select></div><small></small>'
  document.getElementById('breathing').after(pane)
  const [top,options,note]=pane.children,[title,buttons]=top.children,[path,side]=options.children
  const style=document.createElement('style')
  style.textContent=`
#muscle-controls{font-size:14px;line-height:1.45;display:grid;gap:5px;margin:5px 0 10px}
#muscle-controls>div:not([hidden]){display:flex;align-items:center;gap:8px}
#muscle-controls strong{font-weight:500}
#muscle-mode{display:flex;flex:auto;background:color-mix(in srgb,currentColor 6%,transparent);border-radius:11px;padding:2px}
#muscle-mode button{padding:1px 4px;min-height:40px;min-width:0;width:auto;flex:1;font:inherit;font-size:13px;white-space:nowrap;border:0;border-radius:9px;background:none;color:inherit;cursor:pointer}
#muscle-mode button[aria-pressed=true]{background:var(--pick,#166bba);color:#fff}
#muscle-controls select{font:inherit;min-width:0;min-height:42px;padding:0 8px;cursor:pointer}
#muscle-path{flex:1;width:0}#muscle-side{width:6em}
#muscle-controls small{font-size:12px;opacity:.82}
`
  document.head.append(style)
  const build=old?null:document.createElement('select')
  if(build){
    build.id='muscle-build'
    build.onchange=refresh
    pane.insertBefore(build,note)
  }
  const profile=()=>build?profiles[build.value]:undefined
  let mode='relief'
  for(const key in layers){
    const el=document.createElement('button')
    el.type='button'
    el.dataset.mode=key
    el.onclick=()=>{
      if(key!=='off'&&old)old()
      set(key)
    }
    buttons.append(el)
  }
  function set(value){
    mode=value
    labels()
    refresh()
  }
  function labels(){
    const i=language()==='ja'?0:1
    title.textContent=i?'Muscles':'筋肉'
    buttons.setAttribute('aria-label',title.textContent)
    for(const el of buttons.children){
      el.textContent=layers[el.dataset.mode][i]
      el.setAttribute('aria-pressed',String(mode===el.dataset.mode))
    }
    const fill=(el,list,label,init)=>{
      const before=el.value||init
      el.replaceChildren(...Object.entries(list).map(([key,m])=>new Option(m[i],key)))
      el.value=before
      el.setAttribute('aria-label',label)
    }
    if(build){
      fill(build,{standard:['標準','Standard'],slim:['細身','Slim'],muscular:['筋肉質','Muscular'],defined:['細身＋筋肉質','Lean and muscular']},i?'Skin build':'肌の体型','standard')
      build.hidden=mode==='off'
    }
    const selected=path.value||'neck'
    const group=(name,ids,menu)=>{
      const block=document.createElement('optgroup')
      block.label=name
      for(const id of ids)block.append(new Option(menu[id][i],id))
      return block
    }
    path.setAttribute('aria-label',i?'Muscle or region':'筋肉・部位')
    path.replaceChildren(group(i?'Regions':'部位で見る',Object.keys(sections),sections),
      ...regions.map(id=>group(sections[id][i],members(id).filter(k=>id!=='shoulder'||k!=='trap'),paths)))
    path.value=selected
    fill(side,sides,i?'Body side':'体の左右','LR')
    options.hidden=mode==='off'||mode==='relief'
    note.textContent=mode==='off'?(i?'Extra relief and guides are off.':'筋肉のラインと追加の起伏を消しています。'):
      mode==='relief'?(i?'For exposed skin. Choose a skin view.':'皮膚の起伏を強調します。肌の見える表示で確認できます。'):
      (i?'Illustrative paths. Colours identify muscles, not effort.':'色は筋の区別です。奥の経路は薄く透けます。')
  }
  path.onchange=side.onchange=refresh
  labels()
  return {
    set,labels,profile,active:()=>mode!=='off',
    draw(gl,camera,copies,who,draw){
      if(mode==='off')return draw()
      const result=withDefinition(copies,draw,profile())
      const limb=part()
      const automatic=path.value==='auto'
      const key=automatic?region(limb):path.value
      renderLines(gl,camera,copies,who,{mode,keys:members(key),sides:side.value,bones:look()==='bones'})
      return result
    }
  }
}
