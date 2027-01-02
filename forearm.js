// Four additional forearm paths. All distances and widths in this model
// are illustration settings, not estimates of force or muscle activation.
import {Vector3 as V} from 'three'

export const catalog={
  brachio:['腕橈骨筋','Brachioradialis',0xdf6139],
  pronator:['円回内筋','Pronator teres',0xc23d76],
  fcr:['橈側手根屈筋','Flexor carpi radialis',0x008a87],
  ecrl:['長橈側手根伸筋','Extensor carpi radialis longus',0x6a61bf]
}

// Selected vertices of the two local Karada skeletons in bind space, mm.
// Humeral ridge (4), medial epicondyle (2), ulna, radius (3), hand (2).
// Order matches the point IDs in WHOLE.md. Reflect before applying the
// actual bone transform. The reference hand is in a neutral orientation.
const landmarks={
  woman:[[265.79,260.98,23.79],[278.99,248.7,21.26],[300.43,241.71,15.78],[312.61,240.42,18.88],[274.46,198.89,25.83],[276.98,196.87,25.46],[303.55,199.59,33.51],[366.78,172.6,79.26],[375.24,158.39,95.07],[399.86,109.67,154.59],[408,77.29,185.66],[413.65,86.23,182.12]],
  man:[[302.07,344.27,5.24],[314.61,329.72,4.48],[341.66,317.23,7],[348.33,320.37,-1.02],[310.67,281.61,15.25],[311.85,277.29,12.41],[339.18,281.21,18.22],[411.32,254.57,80.01],[425.65,238.11,103.54],[455.33,194.1,181.63],[460.19,161.42,223.46],[473.26,168.07,221.53]]
}
const PI=Math.PI
const ease=(a,b,x)=>{
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
function axes(body,side){
  const sign=side==='L'?1:-1,at=k=>body.ix[k+'.'+side]
  const elbow=body.H[at('lowerarm01')],shaft=body.H[at('wrist')].clone().sub(elbow)
  const length=shaft.length(),axis=shaft.normalize()
  const outward=axis.clone().cross(elbow.clone().sub(body.H[at('upperarm01')])).normalize().multiplyScalar(sign)
  const front=axis.clone().cross(outward).multiplyScalar(sign)
  const radial=body.H[at('finger2-1')].clone().sub(body.H[at('finger5-1')])
  const rest=Math.atan2(radial.dot(front),radial.dot(outward))
  return {sign,at,elbow,length,axis,outward,front,rest}
}
function frame(body,side){
  const f=axes(body,side),{at,sign,axis}=f
  const q=body.R[at('ulnabone')],rel=q.clone().invert().multiply(body.R[at('wrist')])
  const half=Math.atan2(axis.x*rel.x+axis.y*rel.y+axis.z*rel.z,rel.w)
  f.turn=sign*Math.atan2(Math.sin(2*half),Math.cos(2*half))
  f.axis.applyQuaternion(q)
  f.outward.applyQuaternion(q)
  f.front.applyQuaternion(q)
  f.elbow=body.O[at('lowerarm01')]
  return f
}
// The guide turns progressively from the humeral frame to the radial
// frame, so a rotating hand does not pull the whole belly through the arm.
function spoke(f,t,angle,r){
  const theta=angle+(f.rest+f.turn)*ease(-.12,.95,t)
  return f.elbow.clone().addScaledVector(f.axis,t*f.length)
    .addScaledVector(f.outward,r*Math.cos(theta)).addScaledVector(f.front,r*Math.sin(theta))
}
const sample=(a,b,t)=>a.clone().lerp(b,t)
function curve(nodes){
  const out=[nodes[0]]
  for(let i=0;i<nodes.length-1;i++){
    const a=nodes[i],b=nodes[i+1]
    const u=b.clone().sub(nodes[i-1]??a),v=(nodes[i+2]??b).clone().sub(a)
    const step=.44*a.distanceTo(b)
    u.clampLength(0,2.5*step);v.clampLength(0,2.5*step)
    for(const t of [.25,.5,.75])out.push(sample(a,b,t*t*(3-2*t))
      .addScaledVector(u,.44*t*(1-t)**2).addScaledVector(v,-.44*(1-t)*t*t))
    out.push(b)
  }
  return out
}

export function guides(body,who,side,keys){
  const ids=keys.filter(id=>Object.hasOwn(catalog,id))
  if(!ids.length)return []
  const f=frame(body,side)
  const a=landmarks[who].map(([x,y,z],i)=>{
    const bone=i<6?'armbone':i===6?'ulnabone':i<10?'radiusbone':'wrist'
    return new V(x*f.sign,y,z).multiplyScalar(.001).applyMatrix4(body.m[f.at(bone)])
  })
  const along=(t,angle,mm)=>spoke(f,t,angle,.001*mm*(who==='woman'?.89:1))
  return ids.map(id=>{
    const fibres=[]
    for(let i=0;i<5;i++){
      const u=i/4,k=u-.5
      let knots
      if(id==='brachio')knots=[sample(a[0],a[1],u),along(.012,.12+.29*k,36),
        along(.24,.23+.42*k,38),along(.47,.16+.37*k,32),along(.75,.03+.11*k,22),a[9].clone()]
      if(id==='pronator')knots=[i===4?a[6]:sample(a[4],a[5],u),along(.115,1.86+.42*k,23),
        along(.245,1.15+.43*k,28),along(.37,.67+.34*k,24),sample(a[7],a[8],u)]
      if(id==='fcr')knots=[sample(a[4],a[5],u),along(.13,2.28+.27*k,27),
        along(.32,1.64+.38*k,33),along(.56,1.36+.26*k,26),along(.83,1.16+.12*k,20),
        along(.99,1.06+.08*k,17),a[10].clone()]
      if(id==='ecrl')knots=[sample(a[2],a[3],u),along(.082,-.43+.31*k,39),
        along(.27,-.48+.38*k,36),along(.57,-.49+.24*k,30),along(.86,-.47+.12*k,24),
        along(.99,-.52+.09*k,19),a[11].clone()]
      fibres.push(curve(knots))
    }
    return {id,side,fibres}
  })
}

// Assign by bind coordinates so crossing the other arm, face or chest
// cannot transfer its creases. The skin already follows part of the
// radial twist. Apply only the small residual relative shift of the peaks.
const charts=new WeakMap()
function chart(body,bind){
  const rows=[]
  for(const side of 'LR'){
    const f=axes(body,side),list=[],d=new V()
    for(let i=0;i<bind.length;i+=3){
      d.fromArray(bind,i).sub(f.elbow)
      const t=d.dot(f.axis)/f.length
      if(t<=.066||t>=.93)continue
      const a=d.dot(f.outward),b=d.dot(f.front),r=Math.hypot(a,b)
      if(r>.066||r<.009)continue
      list.push(i,t,Math.atan2(b,a)-f.rest*ease(-.12,.95,t),ease(.066,.21,t)*ease(.93,.55,t))
    }
    rows.push({side,list:new Float32Array(list)})
  }
  charts.set(bind,rows)
  return rows
}
function crest(d,width){
  const x=(1-Math.cos(d))/(width*width)
  return (1-.94*x)*Math.exp(-x)
}
export function relief({body,bind,who,offset,N,part,detail,limbShade,build},strength=1){
  if(part!=='skin'||!strength)return
  for(const {side,list} of charts.get(bind)??chart(body,bind)){
    const f=frame(body,side)
    const arm=f.elbow.clone().sub(body.O[f.at('upperarm01')]).normalize()
    const flex=(1-arm.dot(f.axis))*.5
    // Rotation and flexion have different peaks. Fade in smoothly
    // enough that the forearm does not pulse when it passes neutral.
    const turn=1-Math.cos(f.turn)
    const engagement=ease(.02,.76,flex+.53*turn)
    // The contour follows the radial side of the forearm. The angle
    // below already includes skin twist, so only carry the small drift
    // of the groove relative to the brachioradialis ridge.
    const drift=.083*Math.sin(f.turn)
    const visibility=(.21+.25*build.lean+.21*build.mass+.33*build.cut)*(.79+.21*engagement)
    const scale=strength*(who==='woman'?.00084:.001)*(1+.4*engagement)
    const accent=scale*build.armContrast
    for(let j=0;j<list.length;j+=4){
      const i=list[j],t=list[j+1],angle=list[j+2]-.14*f.turn*Math.sin(PI*t)
      const bump=(.94+.60*flex)*crest(angle-.17,.34)+.95*crest(angle+.55,.32)
        +(.76+.36*Math.sin(f.turn))*crest(angle-(2.3-3.9*t),.33)*ease(.55,.25,t)
        +.85*crest(angle-(2.44-2.45*Math.min(.53,t)),.34)
      // A shallow, tapering hollow towards the flexors with a wider
      // shoulder on the thumb side. Let it die out before the wrist.
      const edge=.87-.58*t+drift
      const belly=ease(.73,.22,t)*list[j+3]
      const slope=visibility*belly*(.56*crest(angle-.19,.46)
        -.83*crest(angle-edge,.32)-.52*crest(angle+.21-.10*t,.28))
      // The short elbow-side shadow angles across the outer forearm.
      // Keep the silhouette at the joint intact, even in deep flexion.
      const outer=angle+.55-1.47*t+.5*drift
      const fold=.73*visibility*list[j+3]*ease(.36,.16,t)*crest(outer,.29)
      const shade=slope-fold
      const h=scale*(bump*list[j+3]+.73*slope)
      if(limbShade)limbShade[i]=accent*.83*Math.max(0,-shade)
      if(detail)detail[i/3]+=.62*h*engagement+.87*accent*shade
      for(let k=i;k<i+3;k++)offset[k]+=N[k]*h
    }
  }
}

// Fit a continuous cross-section from the heel of the palm into the
// forearm. Width is proportional to this hand, not a fixed camera scale.
// Keep the ring offsets in the same material frame as each skin weight.
const armProfiles=new WeakMap()
function profile(body,bind,geometry){
  const {skinIndex:J,skinWeight:W}=geometry.attributes
  const rows=[],p=new V()
  for(const side of 'LR'){
    const id=name=>body.ix[name+'.'+side]
    const wrist=id('wrist'),near=id('lowerarm02'),far=id('lowerarm01')
    const w=body.H[wrist],shaft=w.clone().sub(body.H[far])
    const length=shaft.length()
    shaft.normalize()
    const across=new V(0,0,1).applyQuaternion(body.A['hand'+side])
    across.addScaledVector(shaft,-shaft.dot(across)).normalize()
    const depth=shaft.clone().cross(across).normalize()
    const hand=body.H[id('finger3-1')].distanceTo(w)
    for(let i=0;i<bind.length;i+=3){
      const j=i/3*4
      p.fromArray(bind,i).sub(w)
      const along=p.dot(shaft),u=-along/length,x=along/hand
      if(u>.89||x>.43||p.lengthSq()-along*along>.067**2)continue
      const weights=[]
      for(let k=j;k<j+4;k++)if(W.array[k]){
        const index=J.array[k]
        if(index===wrist||index===near||index===far)weights.push(index,W.array[k]/255)
      }
      if(!weights.length)continue
      const y=p.dot(across),z=p.dot(depth)
      // The natural centre of a transverse section drifts towards the
      // ulna. Subtract only the broad trend, preserving the two styloids.
      const dy=y+hand*.21*ease(0,.69,u)
      const taper=ease(.43,.018,x)*ease(.89,.48,u)
      const distal=ease(.44,.05,u)
      const muscle=ease(.09,.37,u)*ease(.78,.39,u)
      const a=taper*(.032+.055*distal+.029*muscle)
      const b=taper*(.021+.003*distal)
      const delta=across.clone().multiplyScalar(a*hand*Math.tanh(dy/(.18*hand)))
        .addScaledVector(depth,b*hand*Math.tanh(z/(.205*hand)))
      // Spread the palm-to-wrist change of slope over adjacent rings
      // on the little-finger side only. Use the posed surface for fairing.
      const edge=ease(.135,.25,-y/hand)*ease(-.42,-.06,x)*ease(.43,.16,x)
      // Replace the width lost to averaging before rotating the offset.
      delta.addScaledVector(across,-.019*edge*hand*ease(.32,.01,x))
      rows.push({i,weights,delta,edge})
    }
  }
  armProfiles.set(geometry,rows)
  return rows
}
export function wristVolume({body,bind,part,offset,fair,blend},geometry){
  if(part!=='skin')return
  const rows=armProfiles.get(geometry)??profile(body,bind,geometry)
  const m=new V()
  for(const {i,weights,delta,edge} of rows){
    if(edge){
      fair[i/3]=Math.max(fair[i/3],.86*edge)
      blend[i/3]=Math.max(blend[i/3],.54*edge)
    }
    for(let j=0;j<weights.length;j+=2){
      m.copy(delta).applyQuaternion(body.R[weights[j]])
      const w=weights[j+1]
      offset[i]+=m.x*w;offset[i+1]+=m.y*w;offset[i+2]+=m.z*w
    }
  }
}
