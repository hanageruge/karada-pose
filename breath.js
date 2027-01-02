// Draw-time rib motion for the two existing pose-bones/1 meshes.
// All numbers are visual controls for these models. No inferred lung volume.
// Bind axes: +X left, +Y up, +Z anterior. Lengths in metres.
import {Vector3,Quaternion,Triangle,BufferAttribute} from 'three'

const rad=Math.PI/180
const clamp=x=>Math.max(0,Math.min(1,x))
function ease(a,b,x){
  const t=clamp((x-a)/(b-a))
  return t*t*(3-2*t)
}
// The two sets of bones share topology (see build_bones.py). Each interval
// is one whole connected component; sternum starts at 49137. A weight-based
// cut would also move vertebrae and lose the anterior parts of the ribs.
const bounds=[36762,37198,37635,38126,38620,39133,39652,40196,40742,41300,41861,42479,
  43094,43716,44334,44896,45465,46005,46553,47167,47782,48149,48519,48826,49137,49481,50151]

// Rotation vector in degrees at the end of the demonstration inspiration.
// Pump, bucket and horizontal opening components. The lower two pairs have
// free anterior ends and rotate mainly around the vertical axis.
export const modes=[
  [4.1,1.1,0],[4.8,1.6,0],[5.0,2.0,0],[4.9,2.5,0],
  [4.6,3.1,0],[4.2,3.8,0],[3.7,4.4,0],[3.1,4.9,0],
  [2.5,5.2,0],[1.9,4.9,0],[0,-.45,4.6],[0,-.38,5.1]
]
export function rotation(number,side,level) {
  const [p,b,c]=modes[number-1],s=side==='L'?1:-1
  const axis=new Vector3(-p,s*c,s*b)
  const degrees=axis.length()*clamp(level)
  return new Quaternion().setFromAxisAngle(axis.normalize(),degrees*rad)
}

const cages=new WeakMap(),current=new WeakMap()
const vector=(attr,i)=>new Vector3().fromBufferAttribute(attr,i)
function prepare(body,g) {
  const {position:P,skinIndex:J,skinWeight:W}=g.attributes
  if(P.count!==63783 || g.index.count!==380934)throw Error('Unexpected skeleton topology')
  const draw=g.clone()
  const ribs=[],samples=[]
  const top=body.H[body.ix['v.T1']],low=body.H[body.ix['v.T12']]
  const span=top.y-low.y
  const notch=vector(P,49137)
  for(let i=49138;i<49481;i++)if(P.getY(i)>notch.y)notch.fromBufferAttribute(P,i)
  notch.x=0
  const width=Math.abs(body.H[body.ix['upperarm01.L']].x)
  for(let k=0;k<24;k++) {
    const number=1+(k>>1),side=k%2?'R':'L',s=k%2?-1:1
    const start=bounds[k],end=bounds[k+1]
    const joint=body.ix['v.T'+number], aim=body.H[joint].clone()
    aim.y+=.007
    let closest=Infinity,extent=0
    const d=[]
    for(let i=start;i<end;i++) {
      const p=vector(P,i)
      closest=Math.min(closest,d[i-start]=p.distanceTo(aim))
      extent=Math.max(extent,s*p.x)
    }
    if(extent<.04)throw Error('Unexpected rib component '+number+side)
    // The head is the small posterior patch closest to the matching vertebra.
    const head=new Vector3()
    let n=0
    for(let i=start;i<end;i++)if(d[i-start]<closest+.004){
      head.add(vector(P,i));n++
    }
    head.divideScalar(n)
    const tie=new Float32Array(end-start)
    const anchor=new Float32Array(end-start)
    const regions=Array.from({length:12},()=>[])
    for(let i=start;i<end;i++){
      const p=vector(P,i), h=p.clone().sub(head)
      const angle=Math.atan2(h.z,Math.abs(p.x))
      // All anterior costal strips, including the narrow shared margin,
      // approach the SAME motion near the sternum. Floating ribs stay free.
      if(number<=10)tie[i-start]=ease(.10,.88,angle)
      anchor[i-start]=ease(.005,.021,h.length())
      const phi=Math.atan2(Math.abs(p.x)-.012,(top.z+.058)-p.z)
      regions[Math.floor(clamp((phi+.1)/3.3)*11)].push(i)
    }
    // A small set of actual points for interpolating the surface field.
    // Use the original bone weights to carry each displacement into its pose.
    for(const ids of regions)if(ids.length) {
      const mid=ids.reduce((v,i)=>v.add(vector(P,i)),new Vector3()).divideScalar(ids.length)
      const i=ids.reduce((a,b)=>vector(P,a).distanceToSquared(mid)<vector(P,b).distanceToSquared(mid)?a:b)
      const p=vector(P,i), weights=[]
      for(let j=4*i;j<4*i+4;j++)if(W.array[j])weights.push([J.array[j],W.array[j]/255])
      samples.push({i,p,weights,delta:new Vector3()})
    }
    ribs.push({start,end,head,number,side,tie,anchor,joint})
  }
  const cage={g,draw,ribs,notch,span,width,top,low,samples,level:-1,maps:new WeakMap()}
  cages.set(g,cage)
  return cage
}

function update(cage,level) {
  if(cage.level===level)return
  const {g,draw,notch,ribs,span}=cage
  const {position:P,normal:N}=g.attributes
  const {position:q,normal:n}=draw.attributes
  const moving=new Vector3(),front=new Vector3(),norm=new Vector3(),other=new Vector3()
  const pitch=new Quaternion().setFromAxisAngle(new Vector3(-1,0,0),2.15*rad*level)
  const shift=new Vector3(0,.021,.014).multiplyScalar(span*level).add(notch)
  const toFront=i=>front.fromBufferAttribute(P,i).sub(notch).applyQuaternion(pitch).add(shift)
  for(const {number,side,head,start,end,tie,anchor} of ribs){
    const turn=rotation(number,side,level)
    for(let i=start;i<end;i++){
      const w=tie[i-start],a=anchor[i-start]
      const p=moving.fromBufferAttribute(P,i)
      const v=norm.fromBufferAttribute(N,i)
      if(a&&level) {
        p.sub(head).applyQuaternion(turn).add(head)
        v.applyQuaternion(turn)
        if(w){
          p.lerp(toFront(i),w)
          v.lerp(other.fromBufferAttribute(N,i).applyQuaternion(pitch),w)
        }
        if(a<1){
          p.lerp(front.fromBufferAttribute(P,i),1-a)
          v.lerp(other.fromBufferAttribute(N,i),1-a)
        }
        v.normalize()
      }
      q.setXYZ(i,p.x,p.y,p.z)
      n.setXYZ(i,v.x,v.y,v.z)
    }
  }
  for(let i=bounds[24];i<bounds[26];i++){
    const p=level?toFront(i):moving.fromBufferAttribute(P,i)
    const v=norm.fromBufferAttribute(N,i).applyQuaternion(pitch)
    q.setXYZ(i,p.x,p.y,p.z)
    n.setXYZ(i,v.x,v.y,v.z)
  }
  q.needsUpdate=n.needsUpdate=true
  cage.level=level
}

// Phase and selection live outside pose serialization and outside the IK rig.
// Run after the optional hand pass so that hand corrections survive.
export function breathe(me,copies,level,highlight,draw,anchors=false) {
  if(!level&&!highlight&&!anchors)return draw()
  const source=me.parts.find(p=>p.userData.name==='bones')
  if(!source)return draw()
  const saved=[]
  try{
    for(const copy of copies) {
      const mesh=copy===me?source:copy.parts.get(source)
      const g=(mesh??source).geometry
      const cage=cages.get(g)??prepare(copy.body,g)
      update(cage,clamp(level))
      current.set(copy.body,cage)
      if(!mesh?.visible||(!level&&!highlight))continue
      const {position}=g.attributes,attrs=cage.draw.attributes
      // Hands and wrists may have changed while paused at a fixed phase.
      for(const name of ['position','normal']){
        const a=g.attributes[name].array
        attrs[name].array.set(a.subarray(0,3*bounds[0]))
        attrs[name].array.set(a.subarray(3*bounds[26]),3*bounds[26])
        attrs[name].needsUpdate=true
      }
      saved.push([mesh,g,mesh.material])
      mesh.geometry=cage.draw
      if(highlight) {
        if(!cage.tint) {
          cage.tint=mesh.material.clone()
          cage.tint.vertexColors=true
          cage.tint.color.set(0xffffff)
          cage.draw.setAttribute('color',new BufferAttribute(new Float32Array(position.count*3),3))
        }
        if(highlight!==cage.selected){
          const attr=attrs.color
          for(let i=0;i<attr.count;i++)attr.setXYZ(i,.74,.69,.58)
          for(const r of cage.ribs) if(r.number===highlight)for(let i=r.start;i<r.end;i++)attr.setXYZ(i,.035,.70,.57)
          attr.needsUpdate=true
          cage.selected=highlight
        }
        mesh.material=cage.tint
      }
    }
    return draw()
  }finally{
    for(const copy of copies)current.delete(copy.body)
    for(const [mesh,g,m] of saved){mesh.geometry=g;mesh.material=m}
  }
}

// Bind-space distances keep a hand resting on the chest out of the field.
// Cache a sparse Gaussian interpolation of nearby rib samples per mesh.
function surfaceMap(cage,bind) {
  const {width,top,low,span,samples}=cage
  const rows=[],indices=[],weights=[]
  const sigma=span*.151
  for(let i=0;i<bind.length;i+=3){
    const x=bind[i],y=bind[i+1],z=bind[i+2],r=Math.abs(x)
    const h=(y-low.y)/span
    if(h<-.56||h>1.1||r>width*1.03)continue
    const chest=ease(-.55,.05,h)*ease(1.10,.80,h)
      *ease(1.03,.77,r/width)*ease(-.25,.18,(z-top.z)/span+r/width*.26)
    if(!chest)continue
    const start=indices.length
    let sum=0,closest=Infinity
    for(let k=0;k<samples.length;k++){
      const {p}=samples[k]
      const d=((x-p.x)**2+(z-p.z)**2+1.45*(y-p.y)**2)/(sigma*sigma)
      if(d>=12)continue
      closest=Math.min(closest,d)
      const w=Math.exp(-.5*d)*ease(12,6,d)
      indices.push(k)
      weights.push(w)
      sum+=w
    }
    if(!sum)continue
    const gain=chest*ease(12,4,closest)/sum
    for(let k=start;k<indices.length;k++)weights[k]*=gain
    rows.push(i,start,indices.length)
  }
  const map={rows:new Uint32Array(rows),ids:new Uint16Array(indices),w:new Float32Array(weights)}
  cage.maps.set(bind,map)
  return map
}

export function ribSurface({body,part,bind,offset}) {
  const cage=current.get(body)
  if(!cage?.level||!['skin','sportsuit','shirt'].includes(part))return
  const {rows,ids,w}=cage.maps.get(bind)??surfaceMap(cage,bind)
  const P=cage.draw.attributes.position
  for(const {i,p,weights,delta} of cage.samples){
    const a=P.getX(i)-p.x,b=P.getY(i)-p.y,c=P.getZ(i)-p.z
    delta.set(0,0,0)
    for(const [j,mix] of weights){
      const e=body.m[j].elements
      delta.x+=mix*(e[0]*a+e[4]*b+e[8]*c)
      delta.y+=mix*(e[1]*a+e[5]*b+e[9]*c)
      delta.z+=mix*(e[2]*a+e[6]*b+e[10]*c)
    }
  }
  for(let k=0;k<rows.length;k+=3) {
    let x=0,y=0,z=0
    for(let j=rows[k+1];j<rows[k+2];j++){
      const d=cage.samples[ids[j]].delta,s=w[j]
      x+=s*d.x;y+=s*d.y;z+=s*d.z
    }
    const i=rows[k]
    offset[i]+=x;offset[i+1]+=y;offset[i+2]+=z
  }
}

// build_flesh.mjs projects the origins onto the bind mesh. Reconstruct
// just those barycentric coordinates, once per side of each skeleton.
// Keep the original bind coordinates in mm. This makes the assignment
// independent of the pose in which the layer was first turned on.
function attachmentFaces(g) {
  const groups=Array.from({length:25},()=>[]),F=g.index.array
  for(let k=0;k<F.length;k+=3) {
    const a=F[k]
    if(a<bounds[0]||a>=bounds[26])continue
    let group=0
    while(group<24&&a>=bounds[group+1])group++
    groups[group].push(k)
  }
  return groups
}

function attachments(cage,m) {
  const groups=cage.groups??=attachmentFaces(cage.g)
  const P=cage.g.attributes.position,F=cage.g.index.array
  const tri=new Triangle(),q=new Vector3(),p=new Vector3()
  const rows=[],side=m.side==='R'?1:0
  for(let i=0;i<m.n;i++) {
    if(m.id==='lat'&&i<m.n-3)continue
    // As in build_flesh.mjs: two slips on each rib I–IX, the last
    // three latissimus origins on XII, XI, X and the chest strip
    // on the sternum OR an inner end of ribs I–VI.
    const rib=m.id==='serratus'?1+(i>>1):m.id==='lat'?m.n+9-i:i===m.n-1?6:0
    const candidates=rib?[2*(rib-1)+side]:[24,side,2+side,4+side,6+side,8+side,10+side]
    p.fromArray(m.origins[i],1).multiplyScalar(.001)
    if(side)p.x*=-1
    let best=Infinity
    const weights=new Vector3()
    for(const group of candidates)for(const k of groups[group]) {
      tri.a.fromBufferAttribute(P,F[k])
      if(p.distanceToSquared(tri.a)>.04**2)continue
      tri.b.fromBufferAttribute(P,F[k+1]);tri.c.fromBufferAttribute(P,F[k+2])
      const error=tri.closestPointToPoint(p,q).distanceToSquared(p)
      if(error>=best||!tri.getBarycoord(q,weights))continue
      best=error
      rows[i]={k,weights}
    }
    if(!rows[i]||best>.003**2)throw Error('Check costal attachment '+m.id+'/'+m.side+i+' '+Math.sqrt(best))
  }
  return rows
}

// Pose the actual rib or sternum vertex. Shared by the interpolated
// shoulder anchors and the direct attachments in the neck and abdomen.
function addVertex(cage,body,i,w,d){
  const {skinIndex:J,skinWeight:W}=cage.g.attributes
  const Q=cage.draw.attributes.position
  const a=Q.getX(i),b=Q.getY(i),c=Q.getZ(i)
  for(let h=4*i;h<4*i+4;h++)if(W.array[h]) {
    const e=body.m[J.array[h]].elements,t=w*W.array[h]/255
    d.x+=t*(e[0]*a+e[4]*b+e[8]*c+e[12])
    d.y+=t*(e[1]*a+e[5]*b+e[9]*c+e[13])
    d.z+=t*(e[2]*a+e[6]*b+e[10]*c+e[14])
  }
  return d
}
export function cagePoint(body,index){
  const cage=current.get(body)
  return cage?addVertex(cage,body,index,1,new Vector3()):null
}
function originAt(cage,body,link,d) {
  d.set(0,0,0)
  for(let k=0;k<3;k++)addVertex(cage,body,cage.g.index.array[link.k+k],link.weights.getComponent(k),d)
  return d
}

// Only edit the current draw's copies of the guides. Keep the scapular
// and humeral ends fixed and taper the correction smoothly into the path.
export function followCage(body,models) {
  const cage=current.get(body)
  if(!cage)return
  const links=cage.links??=new Map(),d=new Vector3()
  for(const m of models) {
    if(m.id!=='serratus'&&m.id!=='sternal'&&m.id!=='lat')continue
    const key=m.side+m.id
    if(!links.has(key))links.set(key,attachments(cage,m))
    const rows=links.get(key)
    for(let i=0;i<m.n;i++)if(rows[i]) {
      const path=m.fibres[i]
      originAt(cage,body,rows[i],d).sub(path[0])
      for(let j=0;j<m.l-1;j++)path[j].addScaledVector(d,ease(.86,.035,j/(m.l-1)))
    }
  }
}

// A triangle touched in the viewer selects the pair at that level.
export function ribNumber(vertex) {
  if(vertex<bounds[0]||vertex>=bounds[24])return 0
  for(let n=1;n<=12;n++)if(vertex<bounds[2*n])return n
  return 0
}
