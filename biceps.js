// Two proximal attachments, one deforming belly and a common distal tendon.
// Local coordinates are lateral, distal and anterior (millimetres on the
// reference arm). The same sections drive the solid and the skin contact.
import {Vector3 as V,CatmullRomCurve3} from 'three'

const clamp=x=>Math.min(1,Math.max(0,x))
function smooth(x,a,b){
  const u=clamp((x-a)/(b-a))
  return u*u*(3-2*u)
}
const mix=(a,b,t)=>a+(b-a)*t
const bell=(x,c,w)=>Math.exp(-(((x-c)/w)**2))
const PI=Math.PI
// Estimated coracoid tips from dev/g1-catalog*.json, in bind metres.
// The existing long-head solver supplies both ends and the groove.
const tips={
  man:[.141422659,.492667943,.029716834],
  woman:[.112116553,.392483652,.039438389]
}
function sectionModel(body,who,side,build){
  const sign=side==='L'?1:-1,female=who==='woman',s=female?.92:1
  const ix=name=>body.ix[name+'.'+side]
  const socket=new V(...body.rig.socket)
  socket.x*=sign
  const O=body.carry('armbone.'+side,socket)
  const q=body.R[ix('armbone')].clone().multiply(body.A['upperArm'+side])
  const inv=q.clone().invert()
  const X=new V(sign,0,0).applyQuaternion(q)
  const H=new V(0,-1,0).applyQuaternion(q)
  const Z=new V(0,0,1).applyQuaternion(q)
  const unit=s*.001
  const local=p=>p.clone().sub(O).applyQuaternion(inv).multiply(new V(sign,-1,1)).divideScalar(unit)
  const world=p=>O.clone().addScaledVector(X,p.x*unit).addScaledVector(H,p.y*unit).addScaledVector(Z,p.z*unit)
  const route=body.muscles.line('bic',side)
  const length=route.slice(1).reduce((sum,p,i)=>sum+p.distanceTo(route[i]),0)
  const rest=body.muscles.long.bic.rest
  const short=Math.tanh(4*(1-length/rest))
  const E=body.O[ix('lowerarm01')],W=body.O[ix('wrist')]
  const flex=smooth(W.clone().sub(E).normalize().dot(H),.99,-.71)
  const mass=build?.mass??.5
  // Length lost to flexion draws the distal end towards the shoulder.
  // The nearer end and the peak also travel, but by different amounts.
  const start=49+3*short,end=219-49*short-14*flex
  const span=end-start
  const x0=female?-1:-3
  // Flexion broadens the oval and its longitudinal profile. Recover the
  // depth from the same target volume instead of stacking a second peak.
  // The slimmer base skin is already closer to the humerus. Resize
  // the solid with its envelope to avoid stronger contact on thin arms.
  // Keep more of the transverse width than the anterior projection.
  const scale=1-.16*smooth(mass,.95,.5)-.20*smooth(mass,.5,.25)
  const width=22*Math.sqrt(1+.47*(mass-.5))*(1+.218*flex)*(scale**.25)
  const target=(female?90200:119100)*(1+.47*(mass-.5))*scale/(s**3)
  // Normalize the integral of the elliptical sections. The tendons
  // and small septal indentation are outside this volume estimate.
  const count=36,rows=[],folded=smooth(flex,.72,1)
  let integral=0
  for(let j=0;j<=count;j++){
    const t=j/count,shape=Math.sin(PI*t)**(.63-.085*flex)
    const x=x0+(6-3*flex)*t**3
    // The folded forearm flattens the distal belly as the tendon
    // dives behind the surface crease towards the radius.
    const z=(female?8.7:12.8)+2.1*flex+1.3*short+1.7*bell(t,.57,.29)
      -3.5*folded-(5.4*flex+2.2*folded)*smooth(t,.59,1)
    const a=2.8+(width-2.8)*shape
    const c=shape*(1+flex*.115*bell(t,.54,.350))
    integral+=a*c
    rows.push({x,z,h:start+t*span,a,c,t})
  }
  const depth=(target*count/(span*PI)-rows.reduce((sum,r,i)=>sum+r.a*2.3*(i&&i<count?1:.5),0))/integral
  for(const r of rows)r.c=2.3+r.c*depth
  return {side,sign,route,body,who,unit,local,world,O,X,H,Z,E,W,flex,start,end,span,rows}
}

// One closed surface. The two proximal loops share the diameter of the
// first complete ring, so their junction leaves no internal end caps.
export function bicepsSolid(body,who,side,build){
  const {route,local,world,sign,rows,flex}=sectionModel(body,who,side,build)
  const v=[],f=[]
  const vertex=p=>v.push(world(p))-1
  const face=(a,b,c)=>f.push(sign===1?[a,b,c]:[a,c,b])
  const loop=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
  function strip(a,b){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length
      face(a[i],a[j],b[i])
      face(a[j],b[j],b[i])
    }
  }
  const half=16,divide=4,join=8,n=half*2
  const oval=(r,i)=>{
    const theta=PI*(i/half-.5),u=Math.cos(theta)
    const groove=1-.095*bell(u,0,.23)*smooth(r.t,.65,.24)
    return new V(r.x+r.a*u,r.h,r.z+r.c*Math.sin(theta)*groove)
  }
  let ring=loop(n,i=>vertex(oval(rows[join],i)))
  const middle=loop(divide-1,i=>vertex(oval(rows[join],half).lerp(oval(rows[join],0),(i+1)/divide)))
  const landmark=(bone,point)=>{
    const p=new V(...point)
    p.x*=sign
    return local(body.carry(bone+'.'+side,p))
  }
  const groove=landmark('armbone',body.rig.muscles.points.groove.slice(1))
  let k=0
  for(let i=1;i<route.length;i++)if(local(route[i]).distanceToSquared(groove)<local(route[k]).distanceToSquared(groove))k=i
  const fromRay=(path,i,prev)=>{
    const d=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(i-1,0)]).normalize()
    const x=prev.clone().addScaledVector(d,-prev.dot(d)).normalize()
    return {x,z:x.clone().cross(d).normalize()}
  }
  for(const branch of [0,1]){
    const dir=branch?-1:1
    const first=rows[0]
    const points=branch?[landmark('bladebone',tips[who]),new V(-19,20,19)]:
      route.slice(0,k+1).map(local)
    points.push(new V(first.x+dir*6,first.h,first.z))
    const path=new CatmullRomCurve3(points).getSpacedPoints(19)
    let last,x=new V(1,0,0)
    for(const [j,p] of path.entries()){
      const frame=fromRay(path,j,x)
      x=frame.x
      const a=branch?2.45:2.05
      const row=loop(half+divide,i=>{
        const angle=PI*(2*i/(half+divide)-.5+branch)
        const u=p.clone().addScaledVector(x,a*Math.cos(angle))
        return vertex(u.addScaledVector(frame.z,1.8*Math.sin(angle)))
      })
      if(last)strip(last,row)
      else{
        const pole=vertex(p)
        for(let i=0;i<row.length;i++)face(pole,row[(i+1)%row.length],row[i])
      }
      last=row
    }
    for(let j=1;j<join;j++){
      const r=rows[j],w=smooth(j,0,join)
      const row=loop(half+divide,i=>{
        const angle=PI*(2*i/(half+divide)-.5+branch)
        const near=new V(r.x+dir*6+(.40*r.a+1.2)*Math.cos(angle),r.h,r.z+r.c*.72*Math.sin(angle))
        const far=i<=half?oval(r,i+half*branch):oval(r,half*(1-branch)).lerp(oval(r,half*branch),(i-half)/divide)
        return vertex(near.lerp(far,w))
      })
      strip(last,row)
      last=row
    }
    strip(last,[...loop(half+1,i=>ring[(i+half*branch)%n]),...(branch?[...middle].reverse():middle)])
  }
  for(const r of rows.slice(join+1)){
    const row=loop(n,i=>vertex(oval(r,i)))
    strip(ring,row)
    ring=row
  }
  const r=rows.at(-1),end=local(route.at(-1))
  const guide=new V(mix(r.x,end.x,.34),mix(r.h,end.y,.48),mix(r.z,end.z,.18)-4.8*flex)
  const tendon=new CatmullRomCurve3([new V(r.x,r.h,r.z),guide,end]).getSpacedPoints(13)
  let x=new V(1,0,0)
  for(let j=1;j<tendon.length;j++){
    const frame=fromRay(tendon,j,x)
    x=frame.x
    const row=loop(n,i=>{
      const angle=PI*(i/half-.5)
      return vertex(tendon[j].clone().addScaledVector(x,2.8*Math.cos(angle)).addScaledVector(frame.z,2.3*Math.sin(angle)))
    })
    strip(ring,row)
    ring=row
  }
  const pole=vertex(end)
  for(let i=0;i<n;i++)face(pole,ring[i],ring[(i+1)%n])
  let volume=0
  const a=new V(),b=new V(),c=new V(),o=v[0]
  for(const [i,j,k] of f)volume+=a.subVectors(v[i],o).dot(b.subVectors(v[j],o).cross(c.subVectors(v[k],o)))/6
  return {id:'bic',side,v,f,volume}
}

// In the viewer this scopes an A/B comparison to a single synchronous draw.
let enabled=true
export function withBiceps(push,draw){
  const saved=enabled
  enabled=push
  try{return draw()}finally{enabled=saved}
}

const maxima=new WeakMap()
export const peakPushMM=(body,side)=>maxima.get(body)?.[side]??0

const masks=new WeakMap()

// A pressure footprint uses distances along the upper arm and around the
// upper arm, not a fixed number of mesh edges. Work in the bind pose so a
// bent wrist or a neighbouring patch of chest never receives this pressure.
function material(body,bind,{order,neighbours,weld}){
  const sets={L:[],R:[]}
  const [A,E,W]=['upperarm01','lowerarm01','wrist'].map(k=>body.H[body.ix[k+'.L']])
  const axis=E.clone().sub(A),length=axis.length()
  axis.normalize()
  const front=W.clone().sub(E)
  front.addScaledVector(axis,-axis.dot(front)).normalize()
  const outer=front.clone().cross(axis)
  const p=new V(),q=new V(),a=new V(),b=new V()
  for(let i=0;i<bind.length;i+=3){
    if(weld[i/3]!==i||Math.abs(bind[i])<.81*A.x)continue
    p.fromArray(bind,i).setX(Math.abs(bind[i])).sub(A)
    const h=p.dot(axis),t=h/length
    if(t<.16||t>.94)continue
    const r=p.addScaledVector(axis,-h).length()
    const mask=smooth(r,.082,.060)*smooth(p.dot(front)/(r||1),-.36,.46)*
      smooth(t,.16,.34)*smooth(t,.94,.78)
    if(!mask)continue
    // Weight the samples by adjacent triangle area, counting a UV seam once.
    let area=0
    q.fromArray(bind,i)
    for(let k=order[i/3];k<order[i/3+1];k+=2){
      a.fromArray(bind,neighbours[k]).sub(q)
      b.fromArray(bind,neighbours[k+1]).sub(q)
      area+=a.cross(b).length()
    }
    const angle=Math.atan2(p.dot(outer),p.dot(front))
    sets[bind[i]>0?'L':'R'].push({i,h,r,angle,mask,area})
  }
  for(const list of Object.values(sets)){
    for(const v of list){
      const weights=[]
      let sum=0
      for(const u of list){
        const along=(v.h-u.h)/(.079*length)
        const across=(v.angle-u.angle)*(v.r+u.r)/(.128*length)
        const d=along*along+across*across
        if(d>10)continue
        const w=Math.exp(-.5*d)*u.area
        weights.push(u.i,w)
        sum+=w
      }
      for(let j=1;j<weights.length;j+=2)weights[j]/=sum||1
      v.kernel=new Float32Array(weights)
    }
  }
  masks.set(bind,sets)
  return sets
}

// The skin reacts to the same oval sections as the solid. The allowance
// around each section approximates soft tissue thickness for the drawing.
export function pressBiceps({P,N,bind,body,who,build,offset,studio,detail},chart){
  const max={L:0,R:0}
  maxima.set(body,max)
  if(!enabled||!body.muscles)return
  const sets=masks.get(bind)??material(body,bind,chart)
  const {next}=chart
  const mass=build?.mass??.5,lean=build?.lean??.5
  for(const side of ['L','R']){
    const list=sets[side]
    if(!list.length)continue
    const {rows,unit,O,X,H,Z,E,W,start,span}=sectionModel(body,who,side,build)
    const p=new V(),fore=W.clone().sub(E).normalize(),n=new V()
    const angle=Math.acos(Math.min(1,Math.max(-1,fore.dot(H))))*180/PI
    const deep=Math.min(18,Math.max(0,angle-132))
    const pad=5.6+1.35*(.5-lean)
    const limit=17+6*mass
    // Scratch slots per vertex hold pressure squared, clearance and the
    // transverse component of the section normal. protect() refills next.
    for(const {i,mask} of list){
      p.fromArray(P,i).add(n.fromArray(offset,i)).sub(O)
      const t=(p.dot(H)/unit-start)/span
      const at=clamp(t)*(rows.length-1),k=Math.min(rows.length-2,Math.floor(at)),u=at-k
      const a=rows[k],b=rows[k+1]
      const x=p.dot(X)/unit-mix(a.x,b.x,u),z=p.dot(Z)/unit-mix(a.z,b.z,u)
      const width=mix(a.a,b.a,u),depth=mix(a.c,b.c,u)
      const gap=p.add(O).sub(E)
      gap.addScaledVector(fore,-Math.max(0,gap.dot(fore)))
      const room=smooth(gap.length()/unit,34-.48*deep,65+.60*deep)
      const facing=smooth(n.fromArray(N,i).dot(Z),-.46,.40)
      const dx=x/(width*width),dz=Math.max(z,2)/(depth*depth)
      next[i+2]=dx/Math.hypot(dx,dz)
      next[i+1]=mask*facing*room*smooth(t,-.16,.26)*smooth(t,1.14,.79)
      next[i]=0
      if(t<=.12||t>=1)continue
      const rho=Math.hypot(x/width,z/depth)
      if(rho<.01)continue
      const intrusion=pad+Math.hypot(x,z)*(1/rho-1)
      if(intrusion<=0)continue
      const mm=(intrusion<11?intrusion:11+(limit-11)*Math.tanh((intrusion-11)/(limit-11)))*
        smooth(intrusion,0,4)
      const w=mask*facing*smooth(t,.12,.34)*smooth(t,1,.76)
      next[i]=(mm*w)**2
    }
    for(const {i,kernel} of list){
      if(!next[i+1])continue
      let meanSquare=0
      for(let k=0;k<kernel.length;k+=2)meanSquare+=kernel[k+1]*next[kernel[k]]
      const mm=.16*Math.sqrt(next[i])+.92*Math.sqrt(meanSquare)
      if(!mm)continue
      // Tilt away from the centre on both flanks. Blend with the actual
      // skin normal to retain a smooth transition at the two tendon ends.
      const lateral=next[i+2]
      n.fromArray(N,i).multiplyScalar(.39)
        .addScaledVector(X,.61*lateral)
        .addScaledVector(Z,.61*Math.sqrt(Math.max(0,1-lateral*lateral))).normalize()
      const amount=unit*mm*next[i+1]*(studio?.91:1)
      max[side]=Math.max(max[side],amount*1000)
      if(detail)detail[i/3]+=amount*.03
      offset[i]+=n.x*amount
      offset[i+1]+=n.y*amount
      offset[i+2]+=n.z*amount
    }
  }
}
