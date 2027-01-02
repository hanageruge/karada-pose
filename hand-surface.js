// Bind coordinates in the already fitted wrist frame. This chart moves
// with the skin, including at the web and at the distal interphalangeal joint.
import {Vector3 as V,BufferAttribute} from 'three'
const unit=x=>Math.min(1,Math.max(0,x))
const ramp=(x,l,r)=>{const t=unit((x-l)/(r-l));return t*t*(3-2*t)}
const bump=(x,w)=>Math.exp(-(x*x)/(w*w))
const charts=new WeakMap()
function material(h){
  if(charts.has(h))return charts.get(h)
  const chart=[],hinges=[]
  const digits=h.ds.map((d,j)=>{
    const p=d.pts[2],axis=d.dirs[2],pad=d.axes[2].clone().cross(axis).normalize()
    const across=pad.clone().cross(axis).normalize()
    const extent=Math.max(...h.skin.filter(e=>e.l===13+10*j).map(e=>e.p.clone().sub(p).dot(axis)))/h.k
    const shaft=d.dirs[0].clone().add(d.dirs[1]).normalize()
    const height=d.axes[2].clone().cross(shaft).normalize()
    const width=shaft.clone().cross(height)
    const pip={bone:10*j+11,points:[]}
    if(j)hinges.push(pip)
    return {p,axis,pad,across,extent,shaft,height,width,pip}
  })
  for(const e of h.skin)if(!e.fore){
    const x=e.p.x/h.k,y=e.p.y/h.k,z=e.p.z/h.k
    const j=Math.floor(e.l/10)-1
    const slot=chart[e.i]={palm:[x,y,z,ramp(x,-8,16)],digit:[-2.25,0,0,0]}
    if(j<0)continue
    const {p,axis,pad,across,extent}=digits[j]
    const offset=e.p.clone().sub(p).divideScalar(h.k)
    const s=offset.dot(axis),u=offset.dot(across),v=offset.dot(pad)
    const link=h.ds[j].pts[1].distanceTo(p)/h.k
    const r=[7.9,6.3,6.45,6,5.05][j]
    slot.digit=[s<0?s/link:s/extent,u/r,v/r,j?1:2]
    // Taper over both adjacent shafts to avoid pinching the hinge.
    // The same web triangle can belong to two different fingers. Keep
    // its whole rim out of the two competing local frames.
    if(j&&e.neighbors.every(n=>Math.floor(h.labels[n]/10)===j+1)){
      const {shaft,height,width,pip}=digits[j]
      const rel=e.p.clone().sub(h.ds[j].pts[1])
      const along=rel.dot(shaft)/(link*h.k)
      const weight=bump(along,.66)*ramp(along,-1.12,-.44)*ramp(along,1.16,.67)
      if(weight>.002)pip.points.push({
        i:e.i,
        lateral:width.clone().multiplyScalar(-.069*weight*rel.dot(width)),
        normal:height.clone().multiplyScalar(-.042*weight*rel.dot(height))
      })
    }
    slot.tip=ramp(s/extent,.53,.86)
    if(slot.tip){
      const cap=extent-s
      const padGain=bump(cap-3.7,4.4)*ramp(v,-2,3)
      const round=ramp(6.5-cap,0,6.5)
      slot.round=pad.clone().multiplyScalar(.98*padGain+.46*round)
        .addScaledVector(axis,-round*(.61+.76*(u/r)**2)-.12*bump(cap,1.5)+.61*padGain)
        .addScaledVector(across,-.095*u*round).multiplyScalar(h.k)
    }
  }
  const data={chart,hinges}
  charts.set(h,data)
  return data
}
export function handFields(g,rows){
  const n=g.attributes.position.count
  for(const [name,part] of [['palmField','palm'],['digitField','digit']]){
    const field=new Float32Array(n*4)
    for(const [i,h,j] of rows)field.set(material(h).chart[j][part],4*i)
    g.setAttribute(name,new BufferAttribute(field,4))
  }
}
// Alter only unsupported regions. Avoid moving the grips on props or
// touching the hand offsets fitted for poses from the shelf.
export function contour(h,input,p,release,pressure=0){
  const {name,g,fingers}=input
  if(fingers||p?.tool||p?.source?.[0]?.startsWith('lib/'))return
  const {chart,hinges}=material(h),k=h.k,tmp=new V()
  // The lateral direction follows the hinge. Leave room for the pad
  // to fold by reducing only the depth correction as the finger curls.
  for(const {bone,points} of hinges){
    const a=h.tf[bone].q,b=h.tf[bone+1].q
    const depth=1-ramp(a.angleTo(b),.24,1.36)
    for(const {i,lateral,normal} of points){
      tmp.copy(lateral).addScaledVector(normal,depth).applyQuaternion(a)
      h.v[i].add(tmp)
    }
  }
  const gain=(name==='fist'||name==='spread')?1:release
  if(!gain)return
  const wrap=(name==='fist'?g:0)*(1-release)+(release?release*Math.min(.1,p.grip[h.side]):0),free=1-ramp(wrap,.25,.78)
  for(const e of h.skin){
    if(e.fore)continue
    const slot=chart[e.i], [x,y,z]=slot.palm
    const pt=h.v[e.i]
    if(slot.tip&&free){
      // Relax only the outermost rings where the old tips ended in
      // corners. Limit against local edge lengths even on the nail rim.
      tmp.setScalar(0)
      let weight=0
      for(const i of e.neighbors){
        const d=h.v[i],w=1/Math.max(.1,pt.distanceToSquared(d))
        tmp.addScaledVector(d,w);weight+=w
      }
      e.buf.copy(tmp).divideScalar(weight).sub(pt).clampLength(0,1.2*k)
    }
    if(x<0||x>90||Math.abs(y)>36)continue
    const inner=ramp(z,6,15)
    const outer=1-ramp(z,-3,6)
    const edge=ramp(x,0,16)*(1-ramp(x,73,90))
    const thenar=bump(x-28,19)*bump(y-12-.36*(x-24),10)
    const heel=bump(x-33,23)*bump(y+19+.22*(x-23),10)
    const bowl=bump(x-42,16)*bump(y+4,12)
    const root=bump(x-62+.17*Math.max(0,-y),9)*bump(y,28)
    const tissue=1.78*thenar+1.25*heel-1.12*bowl+.68*root
    let heads=0
    for(let j=1;j<5;j++){
      const c=h.ds[j].pts[0],fx=c.x/k,fy=c.y/k
      heads+=bump(x-fx,8)*bump(y-fy,6)
    }
    pt.z+=k*gain*edge*(inner*free*tissue-outer*(1+.56*wrap)*heads)
    pt.y+=k*gain*edge*free*(.69*thenar-.56*heel)
  }
  if(free)for(const e of h.skin){
    const slot=chart[e.i]
    if(!slot?.tip)continue
    tmp.copy(slot.round).applyQuaternion(h.tf[e.l].q).addScaledVector(e.buf,.65)
    h.v[e.i].addScaledVector(tmp,gain*free*slot.tip)
  }
  closedHand(h,ramp(wrap,.43,1),pressure)
}

// Work in the moving wrist frame (mm at the smaller hand's scale).
// Use one continuous field on the two sides of a contact. Pulling a
// folded fingertip independently would separate it from the palm.
function closedHand(h,strength,pressure){
  if(!strength)return
  // The finger pads slide only near closure, once the tips have cleared
  // the palm. Starting this displacement too early folds the ring finger.
  const k=h.k,slide=ramp(strength,.8,1)
  for(const e of h.skin){
    if(e.fore)continue
    const p=h.v[e.i],x=p.x/k,y=p.y/k,z=p.z/k
    if(x<2)continue
    const edge=ramp(x,2,21),front=ramp(z,1,16),fingertips=ramp(z,18,39)
    const mound=front*edge*bump(x-21,15)
    const thumb=bump(y-10-.31*(x-24),12)
    const little=bump(y+20+.15*(x-24),10)
    const hollow=bump(y+4,10)*bump(x-33,17)
    // Stagger the exposed knuckle arc, then follow the two sides
    // of the folded hand towards each other.
    const top=ramp(x,61,82)
    const arc=1.1*bump(y,12)-2.3*bump(y-22,12)+1.5*bump(y+17,10)
    const step=ramp(x,46,72)*ramp(z,32,50)*bump(y-18,16)
    const tuck=bump(x-46,18)*fingertips*ramp(y,14,-7)
    const sweep=slide*ramp(z,24,35)*ramp(z,51,37)*bump(y+4,13)*bump(x-44,16)
    // Spread the thumb pad along the shaft. The crest and the index
    // pad follow the two sides of the diagonal fold.
    const pad=ramp(y,17,25)*ramp(y,37,26)*ramp(z,18,26)*bump(x-47,18)*bump(z-31,17)
    const crestEdge=ramp(y,5,22)*bump(z-36,9)*bump(x-76,12)
    const ball=ramp(y,9,22)*bump(x-68,13)*bump(z-6,10)
    const crease=ramp(y,10,21)*bump(z-28,9)*bump(x-65,13)
    // Carry the first web into the side of the index, then let the
    // exposed rim roll towards the thumb without lifting its tip.
    const bridge=ramp(y,14,25)*bump(x-63+.43*(z-18),16)*bump(z-19,13)
    const arcPad=ramp(y,11,22)*bump(x-72+.17*(z-30),11)*bump(z-30,10)
    p.x+=strength*k*(2.1*crestEdge-1.24*crease-5.1*sweep+5.1*pad
      +top*arc-2.3*step-1.8*tuck+1.8*mound*(thumb+little))
    // Redistribute the outside of the curled index over the bent joint.
    const fold=bump(x-60,12)*bump(z-29,12)*bump(y-18,9)*ramp(z,19,26)
    const lower=ramp(y,14,24)*bump(x-52,13)*bump(z-30,13)
    const wrap=ramp(y,20.6,25.5)*bump(x-57-.28*(z-16),13)*bump(z-18,13)
    const pinch=ramp(y,18,24)*bump(z-19-.58*(x-61),4.1)*bump(x-62,10)
    const padRound=ramp(y,13,22)*bump(x-58-.24*(z-30),8.9)*bump(z-31,9.8)*ramp(z,19,26)
    const web=ramp(y,19,29)*bump(x-39+.45*(z-22),11)*bump(z-24,16)
    p.y+=strength*k*(6*bridge+3.5*ball+4.35*arcPad+5.1*padRound
      +1.65*web+1.65*lower+3.1*fold-1.2*pinch
      +mound*(1.5*thumb-2.5*little)-.036*y*ramp(x,32,59)*fingertips)
    const heel=ramp(x,2,19)*bump(x-16,14)*bump(z-17,13)*ramp(y,5,21)
    p.z+=strength*k*(3.4*wrap+3.1*heel-2*sweep+mound*(7.3*thumb+8.5*little-1.6*hollow)-3*tuck)
  }
  // Close both sides of the shallow channel near contact with the same
  // monotone falloff. Keep the thumb tip and nail outside the field.
  if(pressure)for(const e of h.skin){
    if(e.fore)continue
    const p=h.v[e.i],y=p.y/k,z=p.z/k
    if(y<9||z<15||z>44)continue
    const dx=p.x/k-54.3+.09*(z-32)
    const margin=ramp(y,9,23)*ramp(z,15,28)*ramp(z,44,34)
    p.x-=k*pressure*.59*dx*bump(dx,8)*margin
  }
  // Round the exposed ridges only, away from the compressed fingertips.
  for(let pass=0;pass<2;pass++){
    for(const e of h.skin){
      if(e.fore)continue
      const p=h.v[e.i],x=p.x/k,y=p.y/k,z=p.z/k
      const crest=ramp(x+.44*Math.max(0,-y),60,76)*ramp(z,36,20)
      const side=ramp(x,47,75)*ramp(z,14,36)*ramp(z,51,43)
      const rim=bump(x-61,15)*bump(z-29,15)*ramp(y,14,21)*ramp(z,18,24)
      const w=strength*(.39*crest+.22*side+.37*rim)
      e.buf.setScalar(0)
      if(!w||!e.neighbors.length)continue
      let sum=0
      for(const i of e.neighbors){
        const v=h.v[i],u=1/Math.sqrt(k*k+p.distanceToSquared(v))
        e.buf.addScaledVector(v,u)
        sum+=u
      }
      e.buf.divideScalar(sum).sub(p).clampLength(0,k*2.25).multiplyScalar(w)
    }
    for(const e of h.skin)if(!e.fore)h.v[e.i].add(e.buf)
  }
  // Counter the thumb-base weight pulling the palm into the ring tip.
  if(pressure)for(const e of h.skin){
    if(e.fore||e.l)continue
    const x=e.p.x/k,y=e.p.y/k,z=e.p.z/k
    h.v[e.i].z-=1.08*k*pressure*bump(x-40,16)*bump(y+10,16)*bump(z-16,8)
  }
}

// Blend the normals across the narrow fold between the curled index
// and first web. Leave the back-facing surfaces and thumb ridge alone.
export function roundFoldNormal(h,i,pressure){
  const p=h.v[i],x=p.x/h.k,y=p.y/h.k,z=p.z/h.k
  if(x<33||x>86||y<8||z<7)return
  const n=h.normals[i],out=h.F.c[1]
  const w=ramp(y,9,18)*ramp(z,7,17)*bump(x-62,12)*bump(z-29,14)
  n.lerp(out,.65*pressure*w*ramp(n.dot(out),-.22,.45)).normalize()
}

// Two short folds in the moving wrist frame. Each hand can change grip
// independently. Reset its weight on release, even for reused geometry.
const creaseMaps=new WeakMap()
export function gripField(g,rows){
  let hands=creaseMaps.get(g)
  if(!hands){
    hands=new Map()
    for(const row of rows){
      const h=row[1]
      if(!hands.has(h))hands.set(h,{rows:[],signature:null})
      hands.get(h).rows.push(row)
    }
    creaseMaps.set(g,hands)
    g.setAttribute('gripField',new BufferAttribute(new Float32Array(4*g.attributes.position.count),4))
  }
  const field=g.getAttribute('gripField')
  let changed=false
  for(const [h,batch] of hands){
    const signature=h.squeeze?h.signature:null
    if(batch.signature===signature)continue
    batch.signature=signature
    for(const [i,,j] of batch.rows){
      const p=h.v[j],k=h.k
      field.setXYZW(i,p.x/k,p.y/k,p.z/k,h.squeeze)
    }
    changed=true
  }
  if(changed)field.needsUpdate=true
}
