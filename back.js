// Draw-only study in the solved skeleton's frame. The anchors come from
// Body.bladeAxes, Body.shoulderBlade and Body.column (pose.js). All widths,
// amplitudes and cloth attenuation below are artistic estimates in mm.
// They do not represent measured muscle activity or individual moving ribs.
import {Vector3} from 'three'

function step(x,a,b) {
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
const bell=x=>Math.exp(-x*x)
const clamp=x=>Math.max(-1,Math.min(1,x))

// A local plane tangent to the rear wall of each half of the rib cage.
// The three points belong to the actual solved scapula, including its
// constrained motion when the user shrugs, reaches or locks the shoulder.
function blade(body,side,inverse) {
  const {m,ix,rig,O}=body, sign=side==='L'?1:-1
  const transform=m[ix['bladebone.'+side]]
  const points=rig.marks.map(([x,y,z])=>
    new Vector3(sign*x,y,z).applyMatrix4(transform).applyMatrix4(inverse).multiplyScalar(1000))
  const [corner,root,tip]=points
  const lift=clamp((corner.y-root.y-10)/73)
  const away=clamp((sign*root.x-rig.marks[1][0]*1000)/24)
  const shoulder=O[ix['upperarm01.'+side]]
  const direction=O[ix['lowerarm01.'+side]].clone().sub(shoulder).normalize()
  const arm=direction.clone().transformDirection(inverse)
  const raised=step(arm.y,-1,.72)
  const angle=.46+.15*away+.08*lift
  const sn=Math.sin(angle), cs=Math.cos(angle)
  // Project the triangle onto the tangent plane. Local axes u and v
  // run across the spine of the scapula and down its medial border.
  const lateral=p=>sign*cs*p.x+sn*p.z
  const start=lateral(root), ax=lateral(corner)-start, ay=corner.y-root.y
  const bx=lateral(tip)-start, by=tip.y-root.y
  const det=ax*by-ay*bx
  if(Math.abs(det)<1)return {sn,cs,raised,activity:0,shoulder,direction}
  return {sn,cs,start,y:root.y,raised,shoulder,direction,
    ux:by/det,uy:-bx/det,vx:-ay/det,vy:ax/det,
    activity:1+.31*raised-.16*away+.18*lift}
}

function relief(s,x,y,z) {
  if(!s.activity)return 0
  const a=s.cs*x+s.sn*z-s.start, b=y-s.y
  const u=s.ux*a+s.uy*b, v=s.vx*a+s.vy*b
  // Broad soft tissue, with a rounded trailing edge and inferior angle.
  const fan=bell((u-.23+.21*v)/.40)*bell((v-.41)/.50)
  const edge=bell((u-.035)/.17)*bell((v-.53)/.46)
  const tip=bell((u-.02)/.23)*bell((v-.91)/.22)
  const spine=bell((v-.04)/.16)*bell((u-.40)/.47)
  return s.activity*(5.9*fan+3.1*edge+3.6*tip+3.2*spine)
}

const segments=['L5','L4','L3','L2','L1','T12','T11','T10','T9','T8','T7','T6','T5','T4','T3','T2','T1','C7']
export function back({P,bind,body,who,part,offset}) {
  if(!['skin','sportsuit','shirt'].includes(part)||!body.rig?.marks)return
  const {H,O,ix,m}=body, chest=m[ix.spine01], e=chest.elements
  const inverse=chest.clone().invert(), f=inverse.elements
  const scale=who==='woman'?1:1.1, width=Math.abs(H[ix['upperarm01.L']].x)*1000
  const L=blade(body,'L',inverse), R=blade(body,'R',inverse)
  const column=segments.map(name=>{
    const j=ix['v.'+name]
    return {height:H[j].y*1000,point:O[j],axis:m[j].elements}
  })
  const low=column[0].height, high=column.at(-1).height
  const base=column[0].axis
  const relative=(i,j)=>base[i]*e[j]+base[i+1]*e[j+1]+base[i+2]*e[j+2]
  const bend=clamp(relative(8,4)*1.7), lean=clamp(relative(0,4)*2.1), twist=clamp(relative(0,8)*2)
  const cloth=part==='shirt'?.54:part==='sportsuit'?.73:1
  for(let i=0;i<bind.length;i+=3) {
    const y=1000*bind[i+1]
    if(y<=low-20||y>=high+19)continue
    const x=1000*bind[i], z=1000*bind[i+2], r=Math.abs(x)
    if(r>=width*1.09||z>82)continue
    const sign=x<0?-1:1, s=x<0?R:L
    const h=(y-low)/(high-low)
    // The sleeve and inner arm can be in contact with the side wall.
    // Leave that contact strip intact, opening up the exposed ribs
    // only once the arm has cleared the torso.
    const edge=r/width
    const underarm=step(edge,.51,.71)*step(z/width,-.71,-.37)
    const open=step(s.raised,.20,.84)
    const clear=1-underarm*(1-open*step(h,.77,.52))
    const mask=step(h,-.04,.17)*step(y,high+19,high-18)*step(edge,.91,.69)*clear
    const rear=step(z,35,-20)
    const flank=step(r,width*.42,width*.72)*step(z,82,45)*step(h,.83,.59)
    if(!mask||!(rear+flank))continue
    const X=P[i],Y=P[i+1],Z=P[i+2]
    const cx=(f[0]*X+f[4]*Y+f[8]*Z+f[12])*1000
    const cy=(f[1]*X+f[5]*Y+f[9]*Z+f[13])*1000
    const cz=(f[2]*X+f[6]*Y+f[10]*Z+f[14])*1000
    const a=Math.abs(cx)
    // Keep the central furrow on the moving column, even in a twist.
    let j=0
    while(j<column.length-2&&column[j+1].height<y)j++
    const l=column[j],u=column[j+1]
    const t=Math.min(1,Math.max(0,(y-l.height)/(u.height-l.height))),q=1-t
    const A=l.axis,B=u.axis
    const dx=X-l.point.x*q-u.point.x*t,dy=Y-l.point.y*q-u.point.y*t,dz=Z-l.point.z*q-u.point.z*t
    const side=1000*(dx*(A[0]*q+B[0]*t)+dy*(A[1]*q+B[1]*t)+dz*(A[2]*q+B[2]*t))
    const dist=Math.abs(side)/scale
    const strain=clamp(side/29)*(.6*lean+.4*twist)
    const dorsal=rear*bell((h-.43)/.51)
    const groove=bell(dist/17)
    const extensor=bell((dist-31-9*h)/23)*step(dist,0,23)
    const spines=bell(dist/11)*(.65+.35*Math.cos(2*Math.PI*t))
    const columnDepth=dorsal*((4.4-2.4*bend+1.5*strain)*extensor
      -(1.4-.9*bend)*groove+Math.max(0,bend)*1.95*spines)
    const active=step(h,.36,.61)*step(r,12,43)
    // Avoid amplifying the existing compressed patch at the axilla.
    const free=step(r,width*1.04,width*.68)
    const scapula=active*step(z,29,-14)*relief(s,a,cy,cz)*(.32+.68*free)
    // The lower rib wall emerges as the arm reaches; the overlapping
    // oblique arcs are intentionally broader than one rib spacing.
    const arc=(h-.51)*390 + .31*cz + 15*strain
    const cage=flank*step(h,.22,.43)*step(h,.76,.54)
      * (1.1+.74*s.raised+.52*strain+.7*bell(arc/22)+1.2*bell((arc-44)/22))
    const fold=flank*bell((h-.62)/.18)*step(z,35,-18)*(1.8+1.35*s.raised)
    const across=sign*(scapula*s.sn*.53 + (fold*.52+cage)*(.25+.75*free)*(.26+.74*s.raised))
    const behind=scapula*s.cs+fold*.72+cage*.21
    // A retracted shoulder may put a sleeve against the shoulder blade
    // itself. Ease cloth motion near the length of the upper arm.
    let sleeve=1
    if(part!=='skin'&&open<1) {
      const D=s.direction,K=s.shoulder
      const x=(X-K.x)*1000,y=(Y-K.y)*1000,z=(Z-K.z)*1000
      const along=D.x*x+D.y*y+D.z*z
      const gap=(x*x+y*y+z*z-along*along)/(width*width)
      sleeve-=step(along/width,.18,.43)*step(gap,.48,.25)*(1-open)
    }
    const gain=.001*scale*cloth*mask*sleeve
    offset[i]+=gain*(across*e[0]-behind*e[8]-columnDepth*(q*A[8]+t*B[8]))
    offset[i+1]+=gain*(across*e[1]-behind*e[9]-columnDepth*(q*A[9]+t*B[9]))
    offset[i+2]+=gain*(across*e[2]-behind*e[10]-columnDepth*(q*A[10]+t*B[10]))
  }
}
