// Display data, separate from the joint solver and length limits.
// Colours identify anatomical paths. They never encode activation.
import {flesh} from './flesh.js'
import {track} from './tracks.js'
import {followCage} from './breath.js'
import {lineScale} from './muscle.js'

import * as neck from './neck.js'
import * as trunk from './trunk.js'
import * as forearm from './forearm.js'
import * as lower from './lower.js'

const sets=[neck,trunk,forearm,lower]
const original={
  anterior:['三角筋 前部','Anterior deltoid',0xff9665],
  middle:['三角筋 中部','Middle deltoid',0xff574c],
  posterior:['三角筋 後部','Posterior deltoid',0xd63b61],
  clavicular:['大胸筋 鎖骨部','Pectoralis major · clavicular',0xe99930],
  sternal:['大胸筋 胸肋部','Pectoralis major · sternocostal',0xf5683c],
  serratus:['前鋸筋','Serratus anterior',0x12988d],
  trap:['僧帽筋 上部','Upper trapezius',0x00a49c],
  infra:['棘下筋','Infraspinatus',0x6960da],
  teres:['大円筋','Teres major',0xe89329],
  lat:['広背筋','Latissimus dorsi',0x237fbc],
  bic:['上腕二頭筋 長頭','Biceps · long head',0xf05537,16,.46,.32],
  triceps:['上腕三頭筋 長頭','Triceps · long head',0x197eb5],
  fdp:['深指屈筋 中指','Flexor digitorum profundus · middle',0x15877d,8,.28,.23],
  rf:['大腿直筋','Rectus femoris',0xf05537,20,.47,.36],
  ham:['大腿二頭筋 長頭','Biceps femoris · long head',0x128580,18,.46,.34],
  gas:['腓腹筋 内側頭','Gastrocnemius · medial',0xd7891f,16,.31,.25],
  fhl:['長母趾屈筋','Flexor hallucis longus',0x7855b5,9,.24,.19]
}
export const paths={...original,...neck.catalog,...trunk.catalog,...forearm.catalog,...lower.catalog}
export const groups={
  neck:'scmS scmC scalA scalM scalP',
  shoulder:'anterior middle posterior trap infra teres',
  front:'clavicular sternal serratus',
  back:'trap trapM trapL erector lat',
  abdomen:'rectus oblique',
  arm:'bic triceps',
  forearm:'brachio pronator fcr ecrl fdp',
  glutes:'glutMax glutMed',
  adductors:'addLong addShort addMag gracilis pectineus',
  thigh:'rf vm vl ham',
  calf:'gas soleus tibAnt fhl'
}
// The shoulder and back both include the upper trapezius. Filters can span
// several regions without duplicating a muscle in the full-body overlay.
export const regions=Object.keys(groups)
Object.assign(groups,{
  head:groups.neck+' trap',
  scapula:groups.shoulder+' lat',
  deltoid:'anterior middle posterior '+groups.arm,
  quads:'rf vm vl',
  pecs:'clavicular sternal',
  elbow:groups.arm+' brachio', hand:groups.forearm,
  spine:groups.back, chest:'serratus sternal lat oblique',
  breath:'serratus sternal scalA scalM scalP',
  hip:groups.glutes+' '+groups.adductors+' rf ham',
  pelvis:'glutMax glutMed addLong addMag rectus oblique erector',
  leg:[groups.glutes,groups.adductors,groups.thigh,groups.calf].join(' '), foot:groups.calf, knee:groups.thigh+' gas',
  all:[...new Set(regions.flatMap(name=>groups[name].split(' ')))].join(' ')
})
export const members=key=>(groups[key]??key).split(' ')
export const region=part=>part&&groups[part.replace(/[LR]$/,'')]?part.replace(/[LR]$/,''):'all'

// Draw-only copies. positions are metres in the same solved frame as the
// skin. One cache per side makes orbiting and paused inspection inexpensive.
const cache=new WeakMap()
// On elevation the simplified scapular guide can turn sharply outside
// the flank. Fair the sheet from the rib wall to the start of the wrap.
// Keep the two attachment rows and the winding around the arm intact.
function latissimus(body,side,rows){
  const {ix,O,H,m}=body
  const chest=m[ix.spine01].elements
  const axis=O[ix['lowerarm01.'+side]].clone().sub(O[ix['upperarm01.'+side]]).normalize()
  const up=axis.x*chest[4]+axis.y*chest[5]+axis.z*chest[6]
  const v=Math.max(0,Math.min(1,(up+.75)/1.41))
  const raised=v*v*(3-2*v)
  if(!raised)return
  const width=H[ix['upperarm01.L']].x
  const sign=side==='L'?1:-1
  const q=axis.clone(),prev=axis.clone()
  for(const row of rows){
    const a=Math.round(.26*(row.length-1)),b=Math.round(.84*(row.length-1))
    for(let j=a+1;j<b;j++){
      const u=(j-a)/(b-a),span=4*u*(1-u)
      q.copy(row[a]).lerp(row[b],u)
      const inward=sign*width*span*.096
      const upward=width*span*.051
      const depth=.2*width*span
      q.x+=upward*chest[4]-inward*chest[0]-depth*chest[8]
      q.y+=upward*chest[5]-inward*chest[1]-depth*chest[9]
      q.z+=upward*chest[6]-inward*chest[2]-depth*chest[10]
      row[j].lerp(q,.91*raised*span)
    }
    // Symmetric neighbour averages, retaining the pre-pass left point.
    for(let pass=0;pass<4;pass++){
      prev.copy(row[a])
      for(let j=a+1;j<b;j++){
        const u=(j-a)/(b-a)
        q.copy(prev).lerp(row[j+1],.5)
        prev.copy(row[j])
        row[j].lerp(q,.62*raised*4*u*(1-u))
      }
    }
  }
}

function bands(body,who,side,keys) {
  const ids=keys.filter(id=>original[id]?.length===3)
  if(!ids.length)return []
  let memo=cache.get(body)
  if(!memo)cache.set(body,memo={})
  const name=ids.join('/'), {m}=body
  const prev=memo[side]
  if(!prev||prev.name!==name||m.some((mat,i)=>!mat.equals(prev.pose[i]))) {
    const result=flesh(body,who,side,ids)
    memo[side]={name,pose:m.map(mat=>mat.clone()),result}
  }
  // followCage edits the current draw only. Preserve the uninflated cache.
  const rows=memo[side].result.map(m=>['sternal','serratus','lat'].includes(m.id)?
    {...m,fibres:m.fibres.map(row=>row.map(p=>p.clone()))}:m)
  followCage(body,rows)
  for(const m of rows)if(m.id==='lat')latissimus(body,side,m.fibres)
  return rows
}
// The length solver uses a string between the femur and heel. In deep
// flexion that chord can run through the tibia. Bend the drawn calf belly
// around the medial side of the shin, retaining the two original ends.
// This visual envelope never feeds back into the measured length.
function calfGuide(body,side,row){
  const bone=body.m[body.ix['lowerleg01.'+side]]
  const knee=body.at('lowerleg01.'+side),axis=body.at('foot.'+side).sub(knee)
  const size=axis.length()/.42
  axis.normalize()
  const back=axis.clone().set(0,0,-1).transformDirection(bone)
  back.addScaledVector(axis,-back.dot(axis)).normalize()
  const medial=back.clone().cross(axis).multiplyScalar(side==='L'?1:-1)
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}
  const station=[0]
  for(let i=1;i<row.length;i++)station.push(station.at(-1)+row[i].distanceTo(row[i-1]))
  for(let i=1;i<row.length-1;i++){
    const v=row[i].clone().sub(knee),t=station[i]/station.at(-1)
    const target=size*(.033+.013*Math.sin(Math.PI*Math.min(1,t/.73)))
    const shift=Math.max(0,target-v.dot(back))*smooth(t/.24)*smooth((.91-t)/.35)
    const wrap=Math.max(0,size*.035-v.dot(medial))*smooth(t/.12)*smooth((.42-t)/.27)
    row[i]=row[i].clone().addScaledVector(back,shift).addScaledVector(medial,wrap)
  }
}
function fans(body,who,side,keys){
  const result=bands(body,who,side,keys)
  for(const source of sets){
    const subset=keys.filter(id=>Object.hasOwn(source.catalog,id))
    if(subset.length)result.push(...source.guides(body,who,side,subset))
  }
  return result
}
export function arcLength(row){
  let length=0
  for(let i=1;i<row.length;i++)length+=row[i].distanceTo(row[i-1])
  return length
}

// Measure each strand once in the model's bind coordinates. A separate
// unposed frame keeps the baseline independent of the first pose viewed,
// the current breath and which filters have been opened on this model.
const lengths=new WeakMap()
function reference(body,who,side){
  if(!lengths.has(body))lengths.set(body,{})
  const sides=lengths.get(body)
  if(!sides[side]){
    const identity=v=>v.clone().identity()
    const {H,ix,rig,A,m,R}=body
    const rest={H,ix,rig,A,O:H,m:m.map(identity),R:R.map(identity)}
    const fansAtRest=fans(rest,who,side,members('all'))
    sides[side]=Object.fromEntries(fansAtRest.map(({id,fibres})=>[id,fibres.map(arcLength)]))
  }
  return sides[side]
}
export function routes(copy,who,side,keys) {
  const {body}=copy
  const result=fans(body,who,side,keys)
  if(result.length){
    const base=reference(body,who,side)
    for(let i=0;i<result.length;i++){
      const model=result[i]
      result[i]={...model,rest:base[model.id]}
    }
  }
  for(const id of keys)if(original[id]?.length>3){
    const raw=track(copy,id,side)
    const fibre=[]
    // Keep straight paths straight and preserve the original joint rollers.
    // Very short tangent spans at a change of contact do not need a stroke.
    for(const p of raw){
      const q=fibre.at(-1)
      if(q){
        const d=p.distanceTo(q)
        if(d<.0001&&p!==raw.at(-1))continue
        const count=Math.ceil(d/.012)
        for(let j=1;j<count;j++)fibre.push(q.clone().lerp(p,j/count))
      }
      fibre.push(p)
    }
    if(id==='gas')calfGuide(body,side,fibre)
    const ratio=['bic','ham','gas','rf'].includes(id)?lineScale(body,id,side).ratio:1
    result.push({id,side,fibres:[fibre],ratio:Math.min(1.24,Math.max(.82,ratio))})
  }
  return result
}
