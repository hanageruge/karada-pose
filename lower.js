// Representative fibre bundles on the solved Karada Pose bones. Attachment
// samples are rounded bind-space mm on the project's CC0 skeleton. See
// dev/m1/sites*.json (triangle/barycentric), dev/m0/sites.mjs and the extra
// iliac, pubic and proximal femoral probes. Widths and offsets are estimates.
// Full anatomy references: TeachMeAnatomy, lower-limb/muscles/, sections
// gluteal-region, thigh/{medial,anterior}-compartment and leg/{anterior,
// posterior}-compartment. The paths are for illustration, not a force model.
import {legPoint,legCavity} from './limb-shade.js'
import {Vector3 as V,Quaternion,CatmullRomCurve3} from 'three'
import {lineScale} from './muscle.js'

export const catalog={
  glutMax:['大殿筋','Gluteus maximus',0xdb594f],
  glutMed:['中殿筋','Gluteus medius',0x118d98],
  addLong:['長内転筋','Adductor longus',0xc95180],
  addShort:['短内転筋','Adductor brevis',0x6562bf],
  addMag:['大内転筋','Adductor magnus',0x166b98],
  gracilis:['薄筋','Gracilis',0x0d9d85],
  pectineus:['恥骨筋','Pectineus',0xc87b20],
  vm:['内側広筋','Vastus medialis',0x8d4db7],
  vl:['外側広筋','Vastus lateralis',0x167dba],
  tibAnt:['前脛骨筋','Tibialis anterior',0xce5268],
  soleus:['ヒラメ筋','Soleus',0x177e97]
}
const sites={
  man:{
    crest:[[63,160,-38],[36,126,-66],[30,97,-63],[12,53,-86],[8,19,-71]],
    rough:[[149,-2,-17],[142,-39,-9],[138,-70,-5]],
    ilium:[[103,134,43],[97,163,-10],[66,159,-35]],
    trochanter:[[148,35,-13],[151,10,-21]],
    pubis:[[15,20,43],[24,27,44],[30,26,38]],
    ramus:[[17,13,34],[25,14,27],[29,13,18]],
    ischium:[[29,8,9],[54,-30,-36]],
    pecten:[[25,32,42],[42,35,28]],
    ridge:[[125,-26,-17],[129,-54,-9],[126,-76,-2]],
    linea:[[129,-97,-1],[131,-138,4],[134,-177,7],[134,-208,10],[135,-242,12],[117,-337,17]],
    pes:[[141,-423,18]],
    vm:[[116,13,-2],[128,-75,-4],[131,-157,6],[133,-230,12]],
    vl:[[148,35,-13],[141,-64,-4],[140,-145,5],[144,-221,11]],
    inner:[[124,-350,55],[123,-363,53]],
    outer:[[151,-349,57],[154,-359,57]],
    shin:[[167,-393,38],[171,-447,27],[175,-498,23],[179,-554,20]],
    medialFoot:[[163,-777,59]],
    soleal:[[148,-420,2],[181,-437,-7],[189,-404,-7]],
    heel:[[185,-783,-43],[191,-784,-43],[196,-785,-41]]
  },
  woman:{
    crest:[[68,92,-21],[45,58,-45],[31,25,-47],[14,-8,-56],[9,-41,-48]],
    rough:[[125,-58,8],[121,-90,18],[117,-118,23]],
    ilium:[[108,63,55],[95,91,0],[75,92,-18]],
    trochanter:[[125,-35,6],[126,-48,5]],
    pubis:[[16,-43,66],[23,-34,67],[30,-37,57]],
    ramus:[[17,-47,60],[25,-47,48],[24,-53,37]],
    ischium:[[26,-63,26],[48,-87,-13]],
    pecten:[[29,-30,59],[40,-25,48]],
    ridge:[[102,-78,6],[106,-95,18],[109,-128,25]],
    linea:[[110,-143,27],[109,-171,33],[110,-203,36],[111,-230,39],[113,-257,40],[99,-339,42]],
    pes:[[119,-420,46]],
    vm:[[98,-55,25],[108,-129,26],[109,-193,36],[110,-250,41]],
    vl:[[125,-35,6],[120,-107,22],[119,-166,31],[122,-240,39]],
    inner:[[104,-352,80],[103,-363,80]],
    outer:[[131,-351,81],[133,-360,82]],
    shin:[[146,-396,61],[145,-446,52],[146,-497,47],[149,-548,41]],
    medialFoot:[[129,-780,70]],
    soleal:[[124,-423,30],[154,-441,19],[163,-402,21]],
    heel:[[142,-780,-2],[149,-781,-3],[156,-780,-2]]
  }
}

const mix=(a,b,t)=>a+(b-a)*t
const lerp=(a,b,t)=>a.clone().lerp(b,t)
const clamp=t=>Math.min(1,Math.max(0,t))
function ease(x,a,b){
  const t=clamp((x-a)/(b-a))
  return t*t*(3-2*t)
}
function point(row,t){
  if(row.length===1)return new V(...row[0])
  const x=clamp(t)*(row.length-1),j=Math.min(row.length-2,Math.floor(x))
  return new V(...row[j]).lerp(new V(...row[j+1]),x-j)
}

// The left-side table is mirrored *before* applying the actual rotations.
// Sweep across a joint on an arc, rather than taking a chord through it.
export function guides(body,who,side,keys){
  if(!keys.some(k=>Object.hasOwn(catalog,k)))return []
  const {H,m,ix}=body,s=side==='L'?1:-1,female=who==='woman',a=sites[who]
  const j=name=>ix[name+'.'+side]
  const hip=H[j('thighbone')],knee=H[j('lowerleg01')],ankle=H[j('foot')]
  const root=m[ix.root],femur=m[j('thighbone')],cap=m[j('kneecap')]
  const shin=m[j('lowerleg01')],foot=m[j('foot')]
  const size=female?.89:1
  const seat=female?.97:.73,hipWidth=female?1:.72
  const delta=(x,y,z)=>new V(s*x,y,z).multiplyScalar(.001*size)
  const mark=(bone,name,t)=>point(a[name],t).multiply(new V(s*.001,.001,.001)).applyMatrix4(bone)
  const thigh=(t,x,z)=>lerp(hip,knee,t).add(delta(x,0,z)).applyMatrix4(femur)
  const leg=(t,x,z)=>lerp(knee,ankle,t).add(delta(x,0,z)).applyMatrix4(shin)
  const turn=matrix=>new Quaternion().setFromRotationMatrix(matrix)
  function joint(centre,A,B){
    const p=centre.clone().applyMatrix4(A),q=centre.clone().applyMatrix4(B)
    const start=turn(A),end=turn(B)
    return (t,x,y,z)=>delta(x,y,z).applyQuaternion(start.clone().slerp(end,t)).add(lerp(p,q,t))
  }
  const socket=joint(hip,root,femur),patella=joint(knee,femur,cap)
  const instep=joint(ankle,shin,foot)
  const bend=ease(turn(femur).angleTo(turn(shin)),.15,2.35)
  const stretch=ease(turn(root).angleTo(turn(femur)),.07,2.1)
  const out=[]
  function fan(id,count,n,make){
    if(!keys.includes(id))return
    const fibres=Array.from({length:count},(_,i)=>{
      const u=i/(count-1)
      const p=make(u,u*2-1)
      // Round the transition from the pelvis into the moving thigh.
      // Both attachments stay fixed, including in a deep squat.
      if(id.startsWith('add')||id==='gracilis'){
        const smooth=p.slice(1,-1).map((q,i)=>lerp(q,lerp(p[i],p[i+2],.5),.48))
        p.splice(1,smooth.length,...smooth)
      }
      return new CatmullRomCurve3(p).getPoints(n)
    })
    out.push({id,side,fibres})
  }

  // The broad posterior sheet slides around the hip while the upper
  // lateral fibres approach the iliotibial tract on the proximal thigh.
  // In flexion the posterior sheet becomes taut. Its lower fibres
  // wrap on the back/lateral side of the greater trochanter, rather
  // than following the rotation of the entire thigh under the pelvis.
  const forward=new V(0,-1,0).transformDirection(femur).dot(new V(0,0,1).transformDirection(root))
  const taut=ease(forward,.05,.96)
  fan('glutMax',7,22,u=>{
    const start=mark(root,'crest',u),end=mark(femur,'rough',u)
    const upper=socket(.08,-22-30*u,73-95*u,(-45-23*u)*seat)
    const back=socket(.33,1-27*u,42-92*u,(-58-13*u)*seat)
    const sweep=socket(.61,19-18*u,14-94*u,(-58-2*u)*seat)
    const outer=socket(.87,35-17*u,-7-89*u,(-31-5*u)*seat)
    const across=socket(.31,5-18*u,37-56*u,-51-13*u)
    const rim=socket(.53,34-6*u,12-26*u,-44-4*u)
    const distal=socket(.86,48-3*u,-14-34*u,-13-10*u)
    return [start,lerp(upper,lerp(start,across,.52).add(delta(0,0,-9).applyQuaternion(turn(root))),taut),
      lerp(back,across,taut),lerp(sweep,rim,taut),lerp(outer,distal,taut),end]
  })
  fan('glutMed',7,16,(u,v)=>{
    const start=mark(root,'ilium',u),end=mark(femur,'trochanter',u)
    const middle=socket(.32,(34-10*u)*hipWidth-4*stretch,51-8*u,3-23*v)
    const lift=lerp(start,middle,.46).add(delta(6,0,0).applyQuaternion(turn(root)))
    return [start,lift,middle,socket(.64,(45-4*u)*hipWidth-3*stretch,23-8*u,2-13*v),end]
  })

  // Longus fans over brevis. The ischial fibres of magnus continue to
  // the medial distal femur. Only gracilis descends beyond the knee.
  fan('pectineus',5,14,(u,v)=>[
    mark(root,'pecten',u),socket(.22,-51+6*v,-16,46-6*v),
    socket(.72,-21+6*v,-48-11*v,21-7*v),mark(femur,'ridge',u)
  ])
  fan('addShort',5,15,(u,v)=>[
    mark(root,'ramus',u),socket(.32,-57,-36,23-10*v),
    thigh(.20+.05*v,-25,4-8*v),mark(femur,'linea',.04+.23*u)
  ])
  fan('addLong',7,20,(u,v)=>[
    mark(root,'pubis',u),socket(.29,-62+5*v,-44,44-9*v),
    thigh(.235+.04*v,-48+3*v,28-9*v),thigh(.37+.073*v,-30,8-6*v),
    mark(femur,'linea',.28+.42*u)
  ])
  fan('addMag',7,23,(u,v)=>{
    const end=.24+.76*u
    return [mark(root,'ischium',u),socket(.29,-61+9*u,-57-22*u,-4-28*u),
      thigh(.255+.145*u,-54,-7-18*u),thigh(.345+.38*u,-37,-7-13*u),
      mark(femur,'linea',end)]
  })
  fan('gracilis',5,29,(u,v)=>[
    mark(root,'ramus',u),socket(.44,-62,-58,17-7*v),
    thigh(.39,-60,5-8*v),thigh(.64,-55,-10-6*v),
    thigh(.84-.10*bend,-52,-20-4*v),thigh(.96-.13*bend,-42,-20-3*v),
    leg(.036+.025*bend,-35,-14-2*v),leg(.105,-24,-2*v),mark(shin,'pes',0)
  ])

  for(const id of ['vm','vl']){
    const dir=id==='vm'?-1:1
    fan(id,7,27,(u,v)=>{
      const sink=dir===1?15:3
      const edge=dir===1?'outer':'inner'
      return [mark(femur,id,u),thigh(.27+.464*u,dir*(29+7*u)+4-sink*.43,21-14*u),
        thigh(.53+.267*u,dir*(32+14*u)+4-sink*.72,42-24*u),
        thigh(.756+.115*u,dir*(26+14*u)+2-sink*.68,37-15*u-5*bend),
        patella(.065,dir*(20+9*u)-sink*.49,40,32-9*u-9*bend),
        patella(.42,dir*(19+9*u)-sink*.36,23,40-6*u-10*bend),
        patella(.77,dir*(17+5*u)-sink*.31,11,40-4*u-12*bend),mark(cap,edge,u)]
    })
  }
  fan('tibAnt',5,27,(u,v)=>[
    mark(shin,'shin',u),leg(.2+.36*u,24+4*v,17-5*v),
    leg(.55+.10*u,17+2*v,18-3*v),leg(.78,6+3*v,18),
    instep(.18,1+2*v,24,28),instep(.59,-10+2*v,2,33),
    mark(m[j('ray1')],'medialFoot',0)
  ])
  fan('soleus',7,26,(u,v)=>[
    mark(shin,'soleal',u),leg(.29,6+24*v,-28+5*v*v),
    leg(.46,4+28*v,-36+9*v*v),leg(.61,2+19*v,-31+6*v*v),
    leg(.78,3+7*v,-31),instep(.26,6+3*v,26,-29),
    mark(m[j('heel')],'heel',u)
  ])
  return out
}

// The corresponding surface is deliberately low frequency. Deep adductors
// support one broad volume under longus. No individual stripes are added
// over brevis or pectineus. Rest-region masks are never recomputed in a pose.
const charts=new WeakMap()
const bell=x=>Math.exp(-x*x)
function chart(body,bind,who){
  const H=k=>body.H[body.ix[k+'.L']]
  const hip=H('upperleg01'),knee=H('lowerleg01'),ankle=H('foot')
  const size=who==='woman'?.091:.1
  function segment(a,b){
    const axis=b.clone().sub(a),length=axis.length()
    axis.normalize()
    const outside=new V().crossVectors(new V(0,0,1),axis).normalize()
    const front=new V().crossVectors(axis,outside)
    return {a,axis,length,outside,front}
  }
  const thigh=segment(hip,knee),calf=segment(knee,ankle)
  // Match the central axis of the existing rectus femoris relief.
  // Work in the bind frame so folds and skin contacts cannot swap sides.
  const rf=body.muscles?.points
  const origin=rf?.aiis?.at,cap=rf?.patella?.at
  const rectus=origin&&cap?lerp(origin,cap,.5).sub(hip):thigh.front.clone()
  rectus.addScaledVector(thigh.axis,-rectus.dot(thigh.axis)).normalize()
  const bearing=Math.atan2(rectus.dot(thigh.outside),rectus.dot(thigh.front))
  const contours=[[],[]],hips=[[],[]]
  const lists=Array.from({length:8},()=>[])
  const p=new V(),d=new V()
  function add(region,i,x,y,z){
    if(Math.abs(x)+Math.abs(y)+Math.abs(z)>.013)
      lists[region+(bind[i]<0?4:0)].push(i,.001*x,.001*y,.001*z)
  }
  function limb(seg,i){
    const {a,axis,length,outside,front}=seg
    d.subVectors(p,a)
    const h=d.dot(axis),t=h/length
    if(t<.075||t>.94)return
    d.addScaledVector(axis,-h)
    const radius=d.length()
    const shank=seg===calf
    if(radius<.009||radius>(shank?.092:.136))return
    d.divideScalar(radius)
    const x=d.dot(outside),z=d.dot(front)
    // A common angular coordinate for each pair of bellies. Preserve
    // both sides of the valley even when it falls between two vertices.
    const maskX=ease(p.x,.013,.054)*ease(radius,shank?.092:.136,shank?.083:.111)
    if(maskX){
      const theta=Math.atan2(x,z)
      const across=shank?x:theta-(bearing+.15*(.49-t))
      contours[bind[i]<0?1:0].push(i,shank?1:0,t,x,z,across,maskX)
    }
    if(t<.1||t>.88)return
    const ridge=(u,v,width)=>{
      const q=((x-u)**2+(z-v)**2)/(width*width)
      return Math.exp(-.5*q)*(1-.52*q)
    }
    const mask=ease(t,.1,.24)*ease(t,.88,.755)*ease(p.x,.013,.054)
    if(shank){
      // Tibialis anterior flanks the tibial crest. The soleus is visible
      // lower than gastrocnemius, on either side of the heel cord.
      const rise=mask*bell((t-.39)/.28)*ridge(.65,.76,.44)
      const side=mask*bell((t-.57)/.24)*ridge(.83,-.56,.43)
      const inside=mask*bell((t-.6)/.21)*ridge(-.78,-.63,.47)
      add(2,i,1.77*rise,1.74*side+1.36*inside,0)
    }else{
      const inner=mask*bell((t-.69)/.185)*ridge(-.66,.75,.45)
      const lateral=mask*bell((t-.49)/.303)*ridge(.89,.46,.49)
      const deep=bell((t-.34)/.3)*ridge(-.93,-.37,.66)
      const long=bell((t-.31)/.22)*ridge(-.79,.61,.42)
      const gracilis=bell((t-.47)/.28)*ridge(-1,.1-.42*t,.31)
      add(1,i,2.73*inner,2.24*lateral,mask*(1.09*deep+1.63*long+.87*gracilis))

      // One soft bed for intermedius. Leave the distal cap and common
      // tendon smooth. The two valleys taper into the front of the knee
      // at different levels, following the unequal vastus bellies.
      if(z<-.18||t<.15||t>.85)return
      const theta=Math.atan2(x,z)
      const rfAxis=bearing+.15*(.49-t)
      const outer=1.14-.52*(t-.43),medial=-.98+.93*(t-.45)
      const edge=mask*ease(t,.15,.31)*ease(t,.85,.735)*ease(z,-.18,.31)
      const hill=(angle,width,station,len)=>edge*bell((theta-angle)/width)*bell((t-station)/len)
      const vm=hill(medial,.39,.685,.156)
      const vl=hill(outer,.45,.50,.266)
      const middle=hill(.06,1.09,.505,.29)
      const medialGap=hill(mix(medial,rfAxis,.49),.224,.598,.196)
      const lateralGap=hill(mix(outer,rfAxis,.48),.241,.486,.242)
      const central=hill(rfAxis,.327,.49,.24)
      const short=hill(rfAxis,.378,.421,.192)
      // Store amplitudes in mm. A shortened belly rises and shifts
      // proximally, while a long one spreads over the front of the thigh.
      add(3,i,1.88*vm+1.49*vl+.46*middle,
        1.27*central-2.54*medialGap-2.8*lateralGap,2.73*short-1.97*central)
    }
  }
  for(let i=0;i<bind.length;i+=3){
    p.fromArray(bind,i)
    p.x=Math.abs(p.x)
    if(p.x>.265||p.y>hip.y+.13||p.y<ankle.y)continue
    if(p.y<hip.y)limb(p.y>knee.y?thigh:calf,i)
    const u=(p.x-hip.x)/size,v=(p.y-hip.y)/size,r=(hip.z-p.z)/size
    if(v<=-1.78||v>=1.3||u>1.13)continue
    // Mirrored bind coordinates, in tenths of a metre on the larger rig.
    // Remember the region in the bind frame even for a folded leg.
    const under=ease(r,-.31,.086)*bell((v+.82)/.345)
    const cover=ease(p.x,.014-.007*under,.043-.018*under)*ease(v,1.3,.88)*ease(v,-1.78,-1.29)*ease(u,1.13,.90)
    if(cover)hips[bind[i]<0?1:0].push(i,u,v,r,cover)
    if(v<=-1.38)continue
    const mask=ease(p.x,.009,.041)*ease(v,1.35,.91)*ease(v,-1.38,-.91)
    const dorsal=mask*ease(r,.19,.65)
    const belly=dorsal*bell((u+.29)/.63)*bell((v+.21+.36*u)/.58)
    const flank=mask*ease(u,-.06,.43)*bell((v-.46)/.46)*bell((r-.025)/.44)
    add(0,i,2.88*belly,0,2.23*flank)
  }
  // The neutral shank is upright. A resting toe already points slightly
  // down by an amount specific to the rig.
  const neutral=-H('toe2-1').clone().sub(ankle).normalize().y
  const table={hips:hips.map(l=>Float32Array.from(l)),fields:lists.map(l=>Float32Array.from(l)),contours:contours.map(l=>Float32Array.from(l)),neutral}
  charts.set(bind,table)
  return table
}

export function relief({body,bind,P,N,offset,part,who,detail,limbShade,build,fair,adductors,legChart},strength=1){
  if(part!=='skin'||!(strength>0))return
  const {hips,fields,contours,neutral}=charts.get(bind)??chart(body,bind,who)
  const scale=Math.min(strength,1.3)*(who==='woman'?.89:1)
  const hipAxis=body.m[body.ix.root].elements
  for(const side of ['L','R']){
    const joint=n=>body.O[body.ix[n+'.'+side]]
    const H=joint('upperleg01'),K=joint('lowerleg01'),A=joint('foot'),T=joint('toe2-1')
    const a=K.clone().sub(H).normalize(),b=A.clone().sub(K).normalize()
    const kneeCos=a.dot(b),hipCos=-(a.x*hipAxis[4]+a.y*hipAxis[5]+a.z*hipAxis[6])
    const bend=ease(kneeCos,.98,-.74)
    const hip=ease(hipCos,.95,-.26)
    const spread=ease(body['side'+side]*(a.x*hipAxis[0]+a.y*hipAxis[1]+a.z*hipAxis[2]),.01,.75)
    const point=b.dot(T.clone().sub(A).normalize())
    const plantar=ease(point,.15,.78),dorsal=ease(point,.14,-.38)
    function move(region,x,y,z,start,end,radius,accent=0){
      const list=fields[(side==='L'?0:4)+region]
      const dx=end.x-start.x,dy=end.y-start.y,dz=end.z-start.z
      const inv=1/(dx*dx+dy*dy+dz*dz||1)
      for(let k=0;k<list.length;k+=4){
        const i=list[k]
        let amount=scale*(x*list[k+1]+y*list[k+2]+z*list[k+3])
        if(amount>0){
          // Keep opposing surfaces apart through deep flexion. Do not
          // push a seated or kneeling contact below the floor.
          const u=P[i]-start.x,v=P[i+1]-start.y,w=P[i+2]-start.z
          const t=clamp((u*dx+v*dy+w*dz)*inv)
          amount*=ease((u-t*dx)**2+(v-t*dy)**2+(w-t*dz)**2,radius**2,(radius+.06)**2)
            *ease(P[i+1],.006,.04)
        }
        if(detail)detail[i/3]+=amount*accent
        offset[i]+=amount*N[i]
        offset[i+1]+=amount*N[i+1]
        offset[i+2]+=amount*N[i+2]
      }
    }
    // Continuous pose cues only. No time derivative, so an identical
    // posture has the same surface after scrubbing in either direction.
    const flex=ease(kneeCos,.995,.33)
    const raise=ease(hipCos,.98,.33)
    const open=ease(spread,.08,.76)
    const ankle=point-neutral
    const up=ease(ankle,-.018,-.36),down=ease(ankle,.018,.45)
    // A sideways step should not open the fold like forward hip flexion.
    // Resolve the thigh against the moving pelvis, separately on each side.
    const forward=a.x*hipAxis[8]+a.y*hipAxis[9]+a.z*hipAxis[10]
    const tuck=ease(forward,.03,.72)*ease(hipCos,1,-.12)
    const lifted=1-(1-flex)*(1-.72*raise)
    const squat=raise*flex
    move(0,1.1-.41*hip+.19*squat,0,.86+.3*spread+.21*open,K,A,.068,.22*(open+squat))
    move(1,.92+.15*bend,.9+.19*bend,.6+.38*spread-.24*hip+.29*open,K,A,.067)
    move(2,.86+.46*dorsal+.34*up,.82+.36*plantar+.26*down-.07*up,0,H,K,.081,.32*(up+down))
    const short=Math.tanh((lineScale(body,'rf',side).ratio-1)/.068)
    if(lifted>0)move(3,flex*(1-.19*bend)+.17*squat,lifted,lifted*short,K,A,.067,1.29)

    // Broad fullness follows mass. A thin covering can still show the
    // shoulders of the muscle without adding that volume to the outline.
    const line=.16+.56*build.lean+.28*build.cut
    const bulk=.26+.74*build.mass
    // Body type, pose bulge and the individual vasti have already
    // contributed to offset. Let them share the same forward depth.
    const capacity=(who==='woman'?.89:1)*(.0053+.0029*build.mass+.00042*short)
    const gas=Math.tanh((lineScale(body,'gas',side).ratio-1)/.12)
    // Distinguish a supported heel rise from a foot pointing in the air.
    const heel=joint('heel')
    const pushOff=ease(T.y,.10,.046)*ease(heel.y,.043,.107)*(1-.72*bend)
    const recoil=.36*down+.30*gas+.20*bend-.36*up+.40*pushOff
    const list=contours[side==='L'?0:1]
    for(let k=0;k<list.length;k+=7){
      const i=list[k],shank=list[k+1],t=list[k+2],x=list[k+3],z=list[k+4],u=list[k+5]
      const mask=list[k+6]
      let volume,depth,distance,fine
      if(!shank){
        // A longer lateral arc, a lower medial drop. Narrow the channel
        // as it approaches the shared tendon, then let it die away.
        const front=ease(z,-.08,.49),back=ease(-z,-.02,.45)
        const medial=ease(u,.22,-.22)
        const span=ease(t,.15,.36)*ease(t,.86+.048*medial,.64+.11*medial)
        const path=.58-.36*(t-.36)-.067*medial+.059*short
        distance=(Math.abs(u)-path)/(.20+.047*bend)
        const mid=front*span*bell(u/.39)
        const drop=front*bell((t-.761+.031*short)/.128)*bell((x+.56-.76*(t-.72))/.34)
        const arc=bell((t-.507+.03*bend)/.263)*bell((x-.85+.5*(t-.53))/.32)*ease(z,-.32,.26)
        const taper=ease(t,.92,.81)*ease(t,.125,.26)
        volume=taper*((3.62-.92*bend)*drop+(1.97-.62*bend)*arc+.68*mid)
        const edge=front*span*(1-.21*lifted+.1*short)*(.84+.16*ease(t,.44,.68))
        depth=1.29*edge*bell(distance*.72)
        fine=1.57*edge*ease(t,.82,.75)
        // Between the posterior thigh and the lateral sweep, change
        // the relief with hip flexion independently of the knee.
        const flank=bell((z+.24-.48*(t-.5))/.32)*ease(x,.35,.83)
        const sweep=bell((x-.39+.52*(t-.57))/.39)*bell((t-.54+.035*bend)/.26)
        const lower=bell((x+.55+.89*(t-.67))/.33)*bell((t-.62)/.215)
        const split=bell((x+.11+.56*(t-.6))/.25)*bell((t-.655)/.203)
        const taut=1-.48*hip+.34*bend
        volume+=back*taper*taut*(2.35*sweep+1.79*lower)
        // Carry the medial belly lower and in towards the cap without
        // broadening the entire distal thigh.
        volume+=taper*bell((t-.792)/.105)*bell((x+.84)/.31)*ease(z,-.17,.45)*2.28
        depth+=.64*flank*span*(.63+.37*hip)+.88*back*taper*split*taut
      }else{
        // In the bind chart x is the lateral direction cosine. Allow the
        // heads to sweep around the sides as they shorten. The medial
        // belly descends farther, then feeds into a broad aponeurosis.
        const back=ease(-z,-.16,.58),front=ease(z,-.03,.54)
        const v=t+.052*recoil
        const span=ease(t,.10,.23)*ease(t,.82,.58)
        const inner=bell((x+.27-.42*(v-.37))/.39)*bell((v-.389)/.165)
        const outer=bell((x-.54+.51*(v-.32))/.355)*bell((v-.300)/.148)
        const crest=front*bell((x-.59+.54*(t-.38))/.32)*bell((t-.40)/.248)
        const achilles=back*bell((x+.04)/.22)*bell((t-.714)/.179)
        const narrowing=bell((t-.69)/.154)*ease(Math.abs(x),.32,.84)
        const mass=back*(1+.28*recoil+.44*pushOff)*(5.35*inner+4.57*outer)
        // A shallow offset saddle and two unequal sweeps into soleus.
        const divide=x-.134+.35*(v-.31)
        const skirt=bell((v-.508-.058*Math.tanh(-divide/.31))/.055)
        const join=back*skirt*bell((x-.09)/.64)
        const wrap=bell((Math.abs(x)-.78)/.28)*bell((z+.52)/.41)
        const base=wrap*bell((t-.566)/.164)*(1.34+1.17*pushOff)
        volume=span*(-1.85*narrowing+mass+base+(.89+1.46*up)*crest+1.57*achilles)
        distance=divide/.178
        const cleft=back*span*bell((v-.352)/.167)*(1.14+.39*recoil+.48*pushOff)
        const shin=front*span*bell((x-.12+.49*(t-.38))/.24)*(.54+.46*up)
        const heel=ease(t,.87,.75)*back*bell((Math.abs(x)-.50)/.26)*bell((t-.68)/.123)
        depth=2.45*cleft*bell(distance*.78)+1.32*shin+1.18*heel+join*(1.38+1.38*pushOff)
        fine=1.96*cleft*ease(t,.17,.25)
      }
      // Reuse opposing-limb clearance for the posterior surface. Reduce
      // the fine shadow too, before the knee closes on itself.
      const dx=P[i]-K.x,dy=P[i+1]-K.y,dz=P[i+2]-K.z
      const axis=shank?a:b
      const proj=dx*axis.x+dy*axis.y+dz*axis.z
      const h=shank?Math.min(0,proj):Math.max(0,proj)
      const space=(dx-axis.x*h)**2+(dy-axis.y*h)**2+(dz-axis.z*h)**2
      const room=ease(space,(shank?.081:.067)**2,(shank?.142:.128)**2)
      const clear=1-(1-room)*ease(z,.28,-.21)
      if(shank){
        const strength=(.57+.46*build.lean+.10*build.cut)*(who==='woman'?.86:1)
        legPoint(legChart,i,64*(x-.134),390*(t+.042*recoil),z,
          body['side'+side]*strength*(1+.72*pushOff+.12*recoil)*mask*clear*ease(t,.77,.61))
      }
      // Ease long, angular edges along each shaft. The fold and joint
      // keep their own fairing; preserve contacts, the ankle and the hip.
      const shaft=shank?ease(t,.145,.28)*ease(t,.80,.57):ease(t,.145,.29)*ease(t,.82,.66)
      const smooth=shank?.18:.13+.22*ease(-x,.49,.94)*ease(t,.61,.34)
      fair[i/3]=Math.max(fair[i/3],shaft*smooth*mask*clear*ease(P[i+1],.015,.06))
      const unit=.001*scale*mask*clear
      let amount=unit*(bulk*volume-.82*line*depth)*ease(P[i+1],.006,.039)
      if(!shank){
        // Wrap the limit around the lateral sweep. Release it earlier
        // on the medial side, keeping the low drop above the patella.
        const medial=ease(-x,.10,.72)
        const outside=ease(x,.14,.91)
        const across=ease(z,-.08-.47*outside,.61-.50*outside)
        const span=ease(t,.102,.272)*ease(t,.782-.066*medial,.493-.057*medial)
        const weight=span*across
        const push=offset[i]*N[i]+offset[i+1]*N[i+1]+offset[i+2]*N[i+2]+amount
        // Broaden the transition into the pelvis on the flexed leg.
        // Move the crest toward the hip, with a smaller change for a
        // thin profile. Taper both terms out above the patella.
        const crest=bell((t-.365+.104*tuck)/.236)
        const settle=(.56+1.02*build.mass+2.17*tuck+.40*open)*crest*(.83+.17*outside)
        amount-=unit*weight*settle
        // Soften the angular step at the upper adductor belly, with
        // enough roll-off to preserve the inner edge of the knee.
        const inner=ease(-x,.51,.93)*bell((z+.14)/.52)
        const mid=bell((t-.40)/.102)*inner*ease(t,.18,.29)*ease(t,.62,.49)
        amount-=unit*mid*(4.56-1.33*open)
        const easeIn=mid*ease(mask,0,.39)*clear*ease(P[i+1],.018,.05)
        fair[i/3]=Math.max(fair[i/3],.41*easeIn)
        // The sharp turn on the inside of each rig occurs at a
        // different level. Follow the moving thigh around the front
        // of this ring without thinning the drop above the knee.
        const peak=who==='woman'?.483:.417
        const end=who==='woman'?ease(t,.575,.492):ease(t,.59,.55)
        const turn=bell((t-peak)/.14)*ease(t,.236,.303)*end
          *ease(-x,.52,.94)*bell((z-.14)/.62)*ease(mask,0,.24)
        adductors[i/3]=.75*turn*clear*ease(P[i+1],.018,.05)
        if(push>0){
          const ratio=push/capacity
          const limited=push*(1-.24*ease(push,0,.004))/Math.sqrt(1+ratio*ratio)
          amount-=mask*weight*(push-limited)
        }
      }
      for(let j=i;j<i+3;j++)offset[j]+=amount*N[j]
      if(detail)detail[i/3]+=unit*line*(.74*volume-1.24*depth)
      if(limbShade){
        const cavity=unit*line*1.08*depth
        limbShade[i]=shank?legCavity(cavity):cavity
        limbShade[i+1]=Math.min(4,Math.max(-4,distance))
        limbShade[i+2]=unit*line*fine
      }
    }

    const reach=ease(-forward,.025,.46)
    const stretch=tuck+.27*(1-tuck)*open
    // In the sagittal plane of the pelvis, turn the thigh direction
    // through 90 degrees. This normal follows the underside in a squat
    // even if the whole figure is pitched, rolled or facing away.
    const underside=new V().setFromMatrixColumn(body.m[body.ix.root],1).multiplyScalar(forward)
      .addScaledVector(new V().setFromMatrixColumn(body.m[body.ix.root],2),hipCos).normalize()
    const seat=hips[side==='L'?0:1]
    for(let k=0;k<seat.length;k+=5){
      const i=seat[k],u=seat[k+1],v=seat[k+2],r=seat[k+3],mask=seat[k+4]
      // The lower edge is short on the outside. Its high point and
      // the much broader gluteal volume follow different arcs.
      const rear=ease(r,.155,.55),front=ease(-r,.29,.72)
      const arc=v+.825-.115*u+.32*(u+.28)**2-.086*stretch
      const seam=rear*bell((u+.346)/.51)*ease(u,.36,.03)
      const fold=seam*bell(arc/(.177+.093*stretch))*(1-.84*stretch+.12*reach)
      const cap=rear*bell((u+.30-.105*open)/(.57+.14*stretch))
        *bell((v+.286+.235*u-.15*stretch)/(.49+.174*stretch))
      const outer=ease(u,-.11,.44)*bell((r-.086)/.506)
      const yoke=outer*bell((v-.28+.33*r+.15*open)/.646)
      // Merge into the posterior thigh below the fold. Keep the two
      // long slopes distinct, never drawing a full ring around the leg.
      const tail=rear*bell((u-.025+.24*(v+1.2))/.495)*bell((v+1.40)/.614)
      const inner=ease(-u,.06,.47)*bell((v+1.27)/.609)
      const fan=inner*bell((r+.487+.28*(v+1.15))/.487)
      const channel=front*bell((u+.299-.229*(v+1.03))/.198)*bell((v+1.20)/.61)
      const crease=front*bell((v+.379-.72*u-.14*tuck)/(.219+.063*tuck))*bell((u+.053)/.55)
      // Let the outer hip roll toward the front of the thigh without
      // filling the fold where the thigh approaches the abdomen.
      const rim=ease(u,.015,.39)*bell((r+.237-.32*v)/.43)*bell((v+.34)/.77)
      const bridge=rim*(1.54+3.46*tuck+1.08*open)
      const volume=bridge+cap*(3.54-1.24*stretch+.82*reach)+yoke*(1.63+1.34*open)
        +tail*(1.55+.69*bend-.78*tuck)+fan*(.81+2.58*open+.54*tuck)
      const depth=fold*3.52+crease*(.44+1.76*tuck+.48*open)+channel*(.51+.97*open)
      // Gate by distance to the lower leg and ground, even for deep poses.
      const dx=P[i]-K.x,dy=P[i+1]-K.y,dz=P[i+2]-K.z
      const h=Math.max(0,dx*b.x+dy*b.y+dz*b.z)
      const space=(dx-b.x*h)**2+(dy-b.y*h)**2+(dz-b.z*h)**2
      const room=ease(space,.068**2,.128**2)*ease(P[i+1],.006,.04)
      const unit=.001*scale*mask*room
      // At the compressed thigh/abdomen crease the original skin can
      // almost fold over. Retain the shading cue without moving slivers.
      const pinch=1-ease(tuck,.12,.79)*ease(-r,.23,.72)
      const amount=unit*pinch*(bulk*volume-(.48+.52*line)*depth)
      for(let j=i;j<i+3;j++)offset[j]+=amount*N[j]
      if(detail)detail[i/3]+=unit*line*pinch*(.54*volume-.94*depth)
      if(limbShade)limbShade[i]+=unit*line*(.59*depth+.15*fold)
      // Limit the tenting of the last posterior ring under deep flexion.
      // Ease into the correction over 29 mm, leaving the midline alone.
      const drop=(H.x-P[i])*underside.x+(H.y-P[i+1])*underside.y+(H.z-P[i+2])*underside.z
      const lift=unit*6.1*tuck*ease(drop,.081,.110)*ease(r,-.30,.155)*ease(r,.65,.34)
        *bell((v+.88)/.224)*bell((u+.70)/.30)
      offset[i]+=lift*underside.x
      offset[i+1]+=lift*underside.y
      offset[i+2]+=lift*underside.z
      // Round the lower edge in flexion and ease the outer hip into the thigh.
      const beneath=ease(r,-.318,.10)*bell((v+.891)/.225)*bell((u+.665)/.36)
      const smooth=ease(r,.06,.46)*bell((v+.42)/.68)*(.034+.125*tuck)
        +beneath*(.029+.41*tuck)+rim*(.05+.119*tuck+.058*open)
      fair[i/3]=Math.max(fair[i/3],mask*room*smooth)
    }
  }
}
