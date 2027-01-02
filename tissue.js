// Shared by the public mannequin, its image exporter and the private editor.
// Inputs are skinned metres in Body.m's coordinate frame. Offsets live for
// one draw only, after shoulder/hand/physique corrections and before shading.
import {back} from './back.js'
import {ribSurface} from './breath.js'
import {pressBiceps} from './biceps.js'
import {muscle} from './muscle.js'
import {hinges} from './hinge.js'

import {exposure,editorProfile} from './build-profile.js'
import {definition,contour} from './definition.js'
import {relief as neck} from './neck.js'
import {relief as trunk} from './trunk.js'
import {relief as forearm,wristVolume} from './forearm.js'
import {relief as lower} from './lower.js'

function ease(x,a,b){
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

const accent=new WeakMap()
export function withDefinition(copies,draw,profile) {
  const owner=copies[0]
  const build=exposure(profile??editorProfile(owner.buildSettings,owner.proportions))
  const previous=new Map()
  for(const {body} of copies){
    if(!previous.has(body))previous.set(body,accent.get(body))
    accent.set(body,build)
  }
  try{return draw()}
  finally {for(const [body,value] of previous)value?accent.set(body,value):accent.delete(body)}
}

const charts=new WeakMap()
function plan(g,base) {
  const n=g.attributes.position.count, length=3*n
  // The same extra shoulder and leg vertices may be present on the hand
  // clone. Recover material coordinates from their actual split edges.
  const bind=new Float32Array(length)
  bind.set(base.subarray(0,length))
  let k=base.length
  for(const [a,b] of g.userData.splitEdges??[]) {
    for(let c=0;c<3;c++)bind[k++]=(bind[3*a+c]+bind[3*b+c])*.5
  }
  if(k<length)throw Error('Missing rest coordinates for split skin edges')
  const weld=new Uint32Array(n), table=new Map()
  for(let i=0;i<n;i++) {
    const j=3*i,key=bind[j]+','+bind[j+1]+','+bind[j+2]
    if(!table.has(key))table.set(key,j)
    weld[i]=table.get(key)
  }
  const faces=Uint32Array.from(g.index.array,i=>weld[i])
  // Compact one-ring neighbours in material coordinates. Reuse across
  // drags. UV duplicates contribute once, even along the inner crease.
  const order=new Uint32Array(n+1)
  for(const i of faces)order[1+i/3]+=2
  for(let i=1;i<=n;i++)order[i]+=order[i-1]
  const at=order.slice(), neighbours=new Uint32Array(faces.length*2)
  for(let i=0;i<faces.length;i+=3)for(let k=0;k<3;k++) {
    const a=faces[i+k]/3
    neighbours[at[a]++]=faces[i+(k+1)%3]
    neighbours[at[a]++]=faces[i+(k+2)%3]
  }
  const array=()=>new Float32Array(length)
  const data={bind,faces,weld,order,neighbours,offset:array(),next:array(),before:array(),after:array(),
    slips:{},relief:new Float32Array(n),active:new Uint8Array(n),blend:new Float32Array(n),fair:new Float32Array(n),scale:new Float32Array(n)}
  charts.set(g,data)
  return data
}

// Share curvature between the rings leading up to the bend. Use the
// supplied region mask. The head, fingers, feet and UVs are untouched.
function roundBend(P,{offset,next,weld,order,neighbours},blend,vertices,passes=3) {
  const count=vertices?.length??blend.length
  for(let pass=0;pass<passes;pass++) {
    // Outside a local patch the same fixed boundary is valid for all passes.
    if(!vertices||!pass){
      for(let k=0;k<next.length;k++)next[k]=P[k]+offset[k]
    }else{
      for(const v of vertices)for(let k=3*v;k<3*v+3;k++)next[k]=P[k]+offset[k]
    }
    for(let row=0;row<count;row++) {
      const v=vertices?vertices[row]:row
      const i=3*v
      if(!blend[v]||weld[v]!==i)continue
      const a=next[i],b=next[i+1],c=next[i+2]
      let x=0,y=0,z=0,n=0
      for(let k=order[v];k<order[v+1];k++) {
        const j=neighbours[k]
        const u=next[j]-a,t=next[j+1]-b,r=next[j+2]-c
        const weight=1/Math.sqrt(.000025+u*u+t*t+r*r)
        x+=weight*u;y+=weight*t;z+=weight*r;n+=weight
      }
      const amount=blend[v]*(pass===0?.84:.57)/(n||1)
      offset[i]+=amount*x;offset[i+1]+=amount*y;offset[i+2]+=amount*z
    }
  }
}

// When the shoulder slides forward out of the fitted range, the skin
// spanning the anterior fold is pulled by both the arm and the chest.
// Diffuse that bend across adjacent rings only. Use the rest shoulder
// to keep the opposite wall of the armpit and the chest out of the mask.
function roundShoulder(P,t,body){
  const mix=body.skinSheet?.relief
  if(!mix)return
  const {bind,weld,blend}=t
  const intoChest=body.m[body.ix.spine01].clone().invert()
  for(let k=0;k<2;k++){
    const bone=body.ix[k?'upperarm01.R':'upperarm01.L']
    const socket=body.H[bone],width=Math.abs(socket.x)
    const reach=body.O[bone].clone().applyMatrix4(intoChest).z-socket.z
    const amount=ease(reach/width,.055,.285)*ease(mix[k].gain,1,0)
    if(!amount)continue
    const cap=t.cap??={weights:new Float32Array(weld.length),sides:[]}
    if(!cap.sides[k]){
      const vertices=[],mask=[]
      for(let v=0;v<weld.length;v++){
        const i=3*v
        if(weld[v]!==i)continue
        const x=bind[i]/socket.x,y=(bind[i+1]-socket.y)/width,z=(bind[i+2]-socket.z)/width
        if(x<=.77)continue
        const d=Math.hypot(x-1.08,y+.32,z-.225)
        const w=ease(x,.77,.96)*ease(d,.63,.25)
        if(w){vertices.push(v);mask.push(w)}
      }
      cap.sides[k]={vertices,mask}
    }
    const {vertices,mask}=cap.sides[k]
    for(let j=0;j<vertices.length;j++){
      const v=vertices[j],w=amount*mask[j]
      cap.weights[v]=w
      blend[v]=Math.max(blend[v],.90*w)
    }
    roundBend(P,t,cap.weights,vertices,12)
  }
}

function normals(p,F,out) {
  out.fill(0)
  for(let i=0;i<F.length;i+=3) {
    const a=F[i],b=F[i+1],c=F[i+2]
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
    const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
    const s=1/Math.sqrt(nx*nx+ny*ny+nz*nz+1e-16)
    for(let k=i;k<i+3;k++) {
      const j=F[k]
      out[j]+=s*nx;out[j+1]+=s*ny;out[j+2]+=s*nz
    }
  }
}

// A folded inner crease can already contain slivers. Limit against the
// local *input* triangle in this frame, never against an upright pose.
// Solve the projected area constraint along its gradient. The three
// gradients sum to zero: the centre of a moving patch stays in place.
// Recheck neighbours and fall back locally if the patch is singular.
// Rebuild from this frame only, so forward and reverse seeking agree.
function protect(p,t) {
  const {faces:F,next:q,scale,offset}=t
  for(let i=0;i<q.length;i++)q[i]=p[i]+offset[i]
  for(let pass=0;pass<18;pass++) {
    let safe=true
    scale.fill(1)
    for(let i=0;i<F.length;i+=3) {
      const a=F[i],b=F[i+1],c=F[i+2]
      const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
      const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
      const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
      const X=q[b]-q[a],Y=q[b+1]-q[a+1],Z=q[b+2]-q[a+2]
      const U=q[c]-q[a],V=q[c+1]-q[a+1],W=q[c+2]-q[a+2]
      const proj=nx*(Y*W-Z*V)+ny*(Z*U-X*W)+nz*(X*V-Y*U)
      const area=nx*nx+ny*ny+nz*nz
      if(proj>=.11*area)continue
      safe=false
      if(pass<6) {
        // d [ n . ((B-A) x (C-A)) ] / d B = (C-A) x n
        const bx=V*nz-W*ny,by=W*nx-U*nz,bz=U*ny-V*nx
        const cx=ny*Z-nz*Y,cy=nz*X-nx*Z,cz=nx*Y-ny*X
        const ax=-bx-cx,ay=-by-cy,az=-bz-cz
        const norm=ax*ax+ay*ay+az*az+bx*bx+by*by+bz*bz+cx*cx+cy*cy+cz*cz
        const r=Math.min((.115*area-proj)/(norm+1e-28),.002/Math.sqrt(norm+1e-28))
        q[a]+=r*ax;q[a+1]+=r*ay;q[a+2]+=r*az
        q[b]+=r*bx;q[b+1]+=r*by;q[b+2]+=r*bz
        q[c]+=r*cx;q[c+1]+=r*cy;q[c+2]+=r*cz
      } else {
        const r=pass>9?0:.88/(1-proj/area)
        for(let k=i;k<i+3;k++)scale[F[k]/3]=Math.min(scale[F[k]/3],r)
      }
    }
    if(safe)return
    if(pass<6)continue
    // A hard reset at just one vertex can flip its neighbours in turn.
    // On stubborn folds taper the reset over the surrounding welded rings.
    if(pass>=10){
      const {order,neighbours}=t
      const rings=pass-5
      for(let k=0;k<rings;k++)for(let i=0;i<scale.length;i++){
        if(scale[i]>k/rings+1e-6)continue
        for(let j=order[i];j<order[i+1];j++){
          const v=neighbours[j]/3
          scale[v]=Math.min(scale[v],(k+1)/rings)
        }
      }
    }
    for(let i=0;i<scale.length;i++)if(scale[i]<1) {
      for(let j=3*i;j<3*i+3;j++)q[j]=p[j]+scale[i]*(q[j]-p[j])
    }
  }
  // The clay renderer reserves extra space after the original positions
  // for its subdivided edge points. Only the source vertices belong here.
  q.set(p.subarray(0,q.length))
}

// Recover the slope of fine moving ridges lost to the averaged
// normals of the base mesh. Use physical edge lengths in the current pose,
// so highlights follow the skin when the camera or the whole body turns.
// Damped tangent-plane fit. Never fit across non-neighbouring surfaces.
function creaseNormal(t,N,i,j){
  const {relief:h,next:p,order,neighbours}=t
  const v=j/3,nx=N[i],ny=N[i+1],nz=N[i+2]
  let gx=0,gy=0,gz=0,w=0
  for(let k=order[v];k<order[v+1];k++){
    const b=neighbours[k]
    const x=p[b]-p[j],y=p[b+1]-p[j+1],z=p[b+2]-p[j+2]
    const dot=x*nx+y*ny+z*nz
    const length=x*x+y*y+z*z
    const dh=h[b/3]-h[v]
    const weight=dh/(length+.000075)
    gx+=weight*(x-dot*nx)
    gy+=weight*(y-dot*ny)
    gz+=weight*(z-dot*nz)
    w++
  }
  const g=gx*gx+gy*gy+gz*gz
  if(!g)return
  // Bound the angular accent even where a wrinkle nearly closes.
  const scale=5.7/Math.sqrt(w*w+g*820)
  const x=nx-gx*scale,y=ny-gy*scale,z=nz-gz*scale
  const inv=1/Math.sqrt(x*x+y*y+z*z)
  N[i]=x*inv;N[i+1]=y*inv;N[i+2]=z*inv
}

export function surface(geometry,base,P,N,body,who,part,studio=false,manual=false) {
  const t=charts.get(geometry)??plan(geometry,base)
  const {bind,offset,next,blend,fair,before,after,weld,faces}=t
  offset.fill(0)
  blend.fill(0)
  fair.fill(0)
  const context={bind,offset,blend,fair,P,N,body,who,part,studio}
  if(!manual)muscle(context)
  contour(context)
  back(context)
  ribSurface(context)
  const defined=part==='skin'&&accent.has(body)
  t.ankleLean=accent.get(body)?.lean??.5
  t.slips.rows=null
  if(t.limbShade)t.limbShade.fill(0)
  if(t.legChart)t.legChart.fill(0)
  if(defined){
    context.build=accent.get(body)
    context.slips=t.slips
    t.relief.fill(0)
    context.detail=t.relief
    context.limbShade=t.limbShade??=new Float32Array(bind.length)
    context.legChart=t.legChart??=new Int16Array(4*weld.length)
    const strength=context.build.relief
    definition(context,strength)
    neck(context,strength)
    trunk(context,strength)
    forearm(context,strength)
    context.adductors=t.adductors??=new Float32Array(weld.length)
    context.adductors.fill(0)
    lower(context,strength)
  }
  wristVolume(context,geometry)
  hinges(context)
  roundBend(P,t,fair)
  // Apply this last, so the inner-thigh smoothing cannot feed back
  // through the knee fairing and change the outline below the thigh.
  if(defined)roundBend(P,t,context.adductors)
  if(part==='skin')pressBiceps(context,t)
  if(defined)roundShoulder(P,t,body)
  protect(P,t)
  normals(P,faces,before)
  normals(next,faces,after)
  for(let v=0;v<weld.length;v++) {
    const j=weld[v],i=3*v
    // Preserve the authored normal and add the change in local slope.
    // Around a bend the skinned normal itself can point into the fold.
    const a=before[j],b=before[j+1],c=before[j+2]
    const x=after[j],y=after[j+1],z=after[j+2]
    const d=a*a+b*b+c*c, e=x*x+y*y+z*z
    if(d>1e-6&&e>1e-6) {
      const l=1/Math.sqrt(d),r=1/Math.sqrt(e)
      const w=1-blend[j/3]
      const u=x*r+w*(N[i]-a*l),v1=y*r+w*(N[i+1]-b*l),v2=z*r+w*(N[i+2]-c*l)
      const m=1/(Math.sqrt(u*u+v1*v1+v2*v2)||1)
      N[i]=u*m; N[i+1]=v1*m; N[i+2]=v2*m
    }
    if(defined)creaseNormal(t,N,i,j)
    t.active[v]=P[i]!==next[j]||P[i+1]!==next[j+1]||P[i+2]!==next[j+2]||
      blend[j/3]>0||Math.abs(x-a)+Math.abs(y-b)+Math.abs(z-c)>.00001
    P[i]=next[j];P[i+1]=next[j+1];P[i+2]=next[j+2]
  }
  return t
}

// Match the byte-weighted Three.js draw, including rigid points that
// were already posed by an earlier local refinement.
export function posed(geometry,matrices,P,N) {
  const {position,normal,skinIndex,skinWeight}=geometry.attributes
  const a=position.array,b=normal.array,j=skinIndex.array,w=skinWeight.array
  const scale=normal.normalized ? 1/127 : 1
  for(let i=0,h=0;i<a.length;i+=3,h+=4) {
    const x=a[i],y=a[i+1],z=a[i+2],u=b[i]*scale,v=b[i+1]*scale,r=b[i+2]*scale
    let px=0,py=0,pz=0,nx=0,ny=0,nz=0
    for(let k=h;k<h+4;k++)if(w[k]) {
      const m=matrices[j[k]].elements,t=w[k]/255
      px+=t*(x*m[0]+y*m[4]+z*m[8]+m[12])
      py+=t*(x*m[1]+y*m[5]+z*m[9]+m[13])
      pz+=t*(x*m[2]+y*m[6]+z*m[10]+m[14])
      nx+=t*(u*m[0]+v*m[4]+r*m[8])
      ny+=t*(u*m[1]+v*m[5]+r*m[9])
      nz+=t*(u*m[2]+v*m[6]+r*m[10])
    }
    P[i]=px;P[i+1]=py;P[i+2]=pz
    const f=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1)
    N[i]=nx*f;N[i+1]=ny*f;N[i+2]=nz*f
  }
}
