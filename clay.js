// Draw-only refinement for the plain cast. Use the posed skin, after shoulder
// subdivision and the hand corrections, so midpoints follow both endpoints.
import { BufferAttribute, BufferGeometry, Mesh } from 'three'

import {ankleSkin} from './ankle.js'
import {toeSkin} from './toes.js'
import {foldHip} from './hip-fold.js'
import {limbAttribute} from './limb-shade.js'
import {slipAttribute} from './slips.js'
import {posed,surface as tissue} from './tissue.js'

const surfaces = new WeakMap()

// The foot close-up samples the same surface that is being drawn.
export function castPosition(mesh) {
  return surfaces.get(mesh.geometry)?.draw.attributes.position
}

function smooth(x, low, high) {
  const t = Math.min(1, Math.max(0, (x-low)/(high-low)))
  return t*t*(3-2*t)
}

function layout(source,bind) {
  const n = source.attributes.position.count, faces = source.index.array
  // UV duplicates need identical interpolated normals and edge points.
  const first = new Map(), welded = new Uint32Array(n)
  for (let i=0;i<3*n;i+=3) {
    const p=i<bind.length ? bind : source.attributes.position.array
    const key=(i<bind.length ? 'v' : 'm')+p[i]+','+p[i+1]+','+p[i+2]
    if (!first.has(key)) first.set(key,i)
    welded[i/3]=first.get(key)
  }
  const cuts = new Map(), triangles = [], edges = []
  const midpoint = (a,b) => {
    const k = a < b ? a*n+b : b*n+a
    if (!cuts.has(k)) {
      cuts.set(k,n+edges.length/2)
      edges.push(3*a,3*b)
    }
    return cuts.get(k)
  }
  for (let i=0;i<faces.length;i+=3) {
    const a=welded[faces[i]]/3, b=welded[faces[i+1]]/3, c=welded[faces[i+2]]/3
    const x=midpoint(a,b), y=midpoint(b,c), z=midpoint(c,a)
    triangles.push(a,x,z, x,b,y, z,y,c, x,y,z)
  }
  const count = n+edges.length/2
  const draw = new BufferGeometry()
  const attr = () => new BufferAttribute(new Float32Array(3*count),3)
  draw.setAttribute('position',attr())
  draw.setAttribute('normal',attr())
  draw.setIndex(triangles)
  const cast = new Mesh(draw,null)
  cast.frustumCulled = false
  cast.matrixAutoUpdate = false
  const data = {cast,draw, limit:new Float32Array(count), edges:Uint32Array.from(edges), sum:new Float32Array(n*3)}
  surfaces.set(source,data)
  return data
}

// Reorient in the chest frame. Taper the existing standard shoulder study
// out of the picture on the raised side and keep hands outside its support.
function shoulderStudy({pose,body,who},matrices) {
  if (who !== 'woman') return
  const amount = ['L','R'].map(s => {
    const {x,z} = pose.q['upperArm'+s]
    return .011*smooth(Math.acos(Math.max(-1,1-2*(x*x+z*z))),85*Math.PI/180,18*Math.PI/180)
  })
  return {amount, chest:matrices[body.ix.spine01].elements}
}

function narrow(p, i, {amount,chest:e}) {
  const x=p[i]-e[12],y=p[i+1]-e[13],z=p[i+2]-e[14]
  const u=x*e[0]+y*e[1]+z*e[2], a=Math.abs(u)
  if (a<=.126 || a>.26) return
  const v=x*e[4]+y*e[5]+z*e[6]
  const r=Math.hypot(a-.147,v-.368)
  if (r>=.111) return
  const d=Math.sign(u)*amount[u>0?0:1]*smooth(a,.126,.21)*smooth(r,.111,.067)
  p[i]-=d*e[0]; p[i+1]-=d*e[1]; p[i+2]-=d*e[2]
}

// A narrow triangle can invert if an edge follows a strong curvature.
// Limit each of the three displacements to 10% of the shortest altitude,
// using the stricter limit at shared edges. Midpoint children have half
// the parent's altitude. Even a 2x change in separation stays below it.
function clearance(p,F,limit) {
  limit.fill(.0018)
  for(let t=0;t<F.length;t+=12) {
    const a=3*F[t], b=3*F[t+4], c=3*F[t+8]
    const x=p[b]-p[a], y=p[b+1]-p[a+1], z=p[b+2]-p[a+2]
    const u=p[c]-p[a], v=p[c+1]-p[a+1], w=p[c+2]-p[a+2]
    const nx=y*w-z*v, ny=z*u-x*w, nz=x*v-y*u
    const side=Math.max(x*x+y*y+z*z,u*u+v*v+w*w,(x-u)**2+(y-v)**2+(z-w)**2)
    const bound=.10*Math.sqrt((nx*nx+ny*ny+nz*nz)/(side||1))
    for(let k=t+9;k<t+12;k++)if(limit[F[k]]>bound)limit[F[k]]=bound
  }
}

// At full flexion there may be only a few original skin rings across
// the patella. Relax their subdivided edges and the original corners
// together, strictly on the front. Never bridge the back of the joint.
function roundPatella(surface,P){
  const {draw}=surface,h=draw.attributes.legChart.array
  if(!surface.knee){
    const F=draw.index.array,rows=new Map()
    for(let k=0;k<F.length;k++){
      const v=F[k],j=4*v
      // Only the bind-space front mask is invariant across poses.
      if(h[j+2]<3400)continue
      if(!rows.has(v))rows.set(v,{i:3*v,j,adj:[],x:0,y:0,z:0})
      rows.get(v).adj.push(3*F[k%3===2?k-2:k+1])
    }
    if(!rows.size)return
    surface.knee=Array.from(rows.values())
  }
  const rows=surface.knee
  for(const row of rows){
    const {i,j}=row
    row.mask=smooth(h[j+2],3400,17000)*smooth(Math.abs(h[j+1]),8800,4200)
      *smooth(Math.abs(h[j+3]),0,5200)*smooth(P[i+1],.008,.035)
  }
  for(let pass=0;pass<3;pass++){
    for(const row of rows){
      const {i,mask,adj}=row
      if(!mask)continue
      let dx=0,dy=0,dz=0,w=0
      for(const a of adj){
        const x=P[a]-P[i],y=P[a+1]-P[i+1],z=P[a+2]-P[i+2]
        const weight=1/Math.sqrt(x*x+y*y+z*z+.000008)
        dx+=weight*x;dy+=weight*y;dz+=weight*z;w+=weight
      }
      const amount=.66*mask/w
      row.x=dx*amount;row.y=dy*amount;row.z=dz*amount
    }
    for(const {i,x,y,z,mask} of rows)if(mask){P[i]+=x;P[i+1]+=y;P[i+2]+=z}
  }
}

function refine(mesh,figure,bind,key) {
  const source = mesh.geometry
  const surface=surfaces.get(source) ?? layout(source,bind)
  const {cast,draw,edges,limit,sum}=surface
  const enabled=figure.softTissue!==false
  if (key != null && key===surface.key && surface.enabled===enabled) return cast
  surface.enabled=enabled
  surface.key=key
  const a=source.attributes.position.array
  const P=draw.attributes.position.array,N=draw.attributes.normal.array
  const matrices=figure.body.m
  const study=shoulderStudy(figure,matrices)
  posed(source,matrices,P,N)
  if(study)for(let i=0;i<a.length;i+=3) {
    if(i>=bind.length||bind[i+1]>.17&&bind[i+1]<.55&&Math.abs(bind[i])<.34)narrow(P,i,study)
  }
  const chart=enabled?tissue(source,bind,P,N,figure.body,figure.who,'skin'):null
  if(chart)foldHip(figure,chart,P,N)
  for(const name of ['palmField','digitField']){
    const field=source.attributes[name]
    if(field&&!draw.hasAttribute(name))limbAttribute(draw,field.array,edges,3,name,4)
  }
  const grip=source.attributes.gripField
  if(grip&&surface.gripVersion!==grip.version){
    limbAttribute(draw,grip.array,edges,3,'gripField',4)
    surface.gripVersion=grip.version
  }
  toeSkin(source,chart,figure,P,N,draw,edges)
  ankleSkin(source,chart,figure,P,N,draw,edges)
  limbAttribute(draw,chart?.limbShade,edges,3)
  limbAttribute(draw,chart?.legChart,edges,3,'legChart',4)
  slipAttribute(draw,chart?.slips,a.length/3,edges,3)
  // Average only nearby orientations. Sharp folds and small details retain
  // their authored normals. Smooth large transitions around flexed joints.
  sum.fill(0)
  for(let k=0;k<edges.length;k+=2){
    const i=edges[k],l=edges[k+1]
    const weight=.34*Math.max(0,N[i]*N[l]+N[i+1]*N[l+1]+N[i+2]*N[l+2]-.48)
    for(let t=0;t<3;t++) {
      sum[i+t]+=weight*N[l+t]
      sum[l+t]+=weight*N[i+t]
    }
  }
  for(let i=0;i<a.length;i+=3) {
    const x=N[i]+sum[i], y=N[i+1]+sum[i+1], z=N[i+2]+sum[i+2]
    const f=1/(Math.sqrt(x*x+y*y+z*z)||1)
    N[i]=x*f; N[i+1]=y*f; N[i+2]=z*f
  }
  // Approximate the curve between endpoints along the halfway normal.
  // Suppress interpolation at creases and on the smallest facial edges.
  clearance(P,draw.index.array,limit)
  for(let k=0,m=a.length;k<edges.length;k+=2,m+=3) {
    const i=edges[k],l=edges[k+1]
    const x=N[i]+N[l],y=N[i+1]+N[l+1],z=N[i+2]+N[l+2]
    const length=Math.sqrt(x*x+y*y+z*z)
    const bulge=(P[i]-P[l])*(N[i]-N[l])+(P[i+1]-P[l+1])*(N[i+1]-N[l+1])+(P[i+2]-P[l+2])*(N[i+2]-N[l+2])
    const max=limit[m/3]
    const amount=smooth(length,1.76,1.98)*smooth(max,.00022,.0008)*Math.max(-max,Math.min(max,.10*bulge))
    for(let t=0;t<3;t++) {
      N[m+t]=(N[i+t]+N[l+t])/(length||1)
      P[m+t]=.5*(P[i+t]+P[l+t])+amount*N[m+t]
    }
  }
  if(chart?.legChart)roundPatella(surface,P)
  draw.attributes.position.needsUpdate=draw.attributes.normal.needsUpdate=true
  return cast
}

export function renderClay(mesh,figure,bind,render,key) {
  const cast=refine(mesh,figure,bind,key)
  cast.material=mesh.material
  cast.receiveShadow=mesh.receiveShadow
  cast.castShadow=mesh.castShadow
  cast.matrix.identity()
  cast.matrixWorldNeedsUpdate=true
  const parent=mesh.parent
  try {
    mesh.visible=false
    parent.add(cast)
    render()
  } finally {
    parent.remove(cast)
    mesh.visible=true
  }
}
