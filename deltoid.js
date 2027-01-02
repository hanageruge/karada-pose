// Surface study of the shoulder and proximal arm. Heights are drawing
// controls, not measurements of muscle force, volume or activity.
import {lineScale} from './muscle.js'

function ease(x,a,b){
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
const bell=(x,c,w)=>Math.exp(-(((x-c)/w)**2))

// Keep broad, overlapping territories on the unposed skin. The shoulder
// can rotate past the ears, so neither world axes nor the nearest limb
// in the current pose can identify the front of the arm reliably.
export function shoulderReference(body,arm,bands){
  const {origin,axis,length}=arm
  const front=body.H[body.ix['wrist.L']].clone().sub(body.H[body.ix['lowerarm01.L']])
  front.addScaledVector(axis,-front.dot(axis)).normalize()
  const outer=front.clone().cross(axis)
  const anchors=['anterior','middle','posterior'].map(id=>{
    const m=bands[id],row=m.fibres[m.n>>1]
    const start=row[0],end=row.at(-1)
    return {start,end,rest:start.distanceTo(end),bone:m.origins[m.n>>1][0].split('.')[0]}
  })
  const tip=anchors[1].end.clone().sub(origin).dot(axis)/length
  return {front,outer,anchors,tip}
}

export function shoulderChart(bind,arm,{front,outer,anchors,tip}){
  const {origin,axis,length}=arm
  const rows=[[],[]],p=axis.clone()
  for(let i=0;i<bind.length;i+=3){
    const x=Math.abs(bind[i])
    if(x<.72*origin.x)continue
    p.fromArray(bind,i).setX(x).sub(origin)
    const h=p.dot(axis),t=h/length
    if(t<-.30||t>.76)continue
    p.addScaledVector(axis,-h)
    const r=p.length()
    if(r<.012||r>.101)continue
    const u=p.dot(outer)/r,z=p.dot(front)/r
    const w=ease(x/origin.x,.72,1.04)*ease(t,-.30,-.08)*ease(t,.76,.56)*
      ease(u,-.48,.13)*ease(r/length,.41,.275)
    if(!w)continue
    rows[bind[i]<0?1:0].push(i,w,t,u,z)
  }
  return {anchors,tip,rows:rows.map(r=>new Float32Array(r)),scale:length/.238}
}

// Use the same three signed corrections in the viewer and in the mesh.
export function deltoidFactors(body,anchors,side){
  const sign=side==='L'?1:-1
  const move=(point,bone)=>{
    const p=point.clone()
    p.x*=sign
    return p.applyMatrix4(body.m[body.ix[bone+'.'+side]])
  }
  return anchors.map(({start,end,bone,rest})=>{
    const length=move(start,bone).distanceTo(move(end,'armbone'))
    return Math.tanh(4*(1-length/rest))
  })
}

export function shoulder({body,P,N,offset,detail,limbShade,build,studio,fair},chart,side,lift,flex,short,E,W){
  const sign=side==='L'?1:-1
  const {anchors,tip,rows,scale}=chart
  const list=rows[sign>0?0:1]
  const [a,m,b]=deltoidFactors(body,anchors,side)
  const tri=Math.tanh(5*(lineScale(body,'tri',side).ratio-1))
  const size=scale*(studio?.82:1)*.001
  const mass=.38+.71*build.mass
  const cut=.16+.37*build.lean+.47*build.cut
  // Low contrast on relaxed arms. Keep the roll above each edge broad
  // even when the sharper separation is visible on a leaner build.
  const separation=cut*(.42+.58*mass)*(1+.14*flex)
  const accent=size*build.armContrast
  const dx=W.x-E.x,dy=W.y-E.y,dz=W.z-E.z,inv=1/(dx*dx+dy*dy+dz*dz||1)
  for(let k=0;k<list.length;k+=5){
    const i=list[k],weight=list[k+1],t=list[k+2],u=list[k+3],z=list[k+4]
    const front=ease(z,-.12,.88),back=ease(-z,-.12,.88)
    const sidewall=ease(u,-.18,.96)
    const strain=a*front+b*back+m*(1-front-back)
    const crown=bell(t,.130+.060*lift-.022*strain,.265+.032*lift)
    const tail=tip-.16*(1-sidewall)-.022*z-.021*strain
    const taper=ease(t,tail+.114,tail-.175)
    const cap=(5.9+2.25*lift+1.85*strain)*crown*(.64+.36*sidewall)*taper
    // A staggered lower edge, ending later on the outer face. Leave
    // the long head of triceps broader than the shortening biceps.
    const bridge=ease(t,.15,.395)
    const anterior=front*bell(t,.55-.064*short,.208)*(1.7+1.54*flex)
    const posterior=back*bell(t,.52+.038*flex,.225)*(2.8+1.55*tri-.62*flex)
    // A round cap should flatten into the outer upper arm instead of
    // sitting on a narrow neck. Move the fullness down the lateral face.
    // Keep the existing clavicle and the far end of the biceps untouched.
    const band=ease(t,.07,.175)*ease(t,.70,.58)
    const lateral=band*sidewall*(1-.45*lift)
    const sweep=mass*lateral*(-3.7*bell(t,.168+.04*lift,.170)
      +2.7*bell(t,.535-.048*flex,.173))
    // The anterior fold runs diagonally outwards from the axilla.
    // Its posterior counterpart is longer and lower. Both disappear
    // before reaching the lateral midline, leaving an unbroken tip.
    // Let the front edge curve into the outer flank of the biceps.
    // Flexion shortens the approach instead of sinking a ring around
    // the arm. The front and rear shoulders never meet at the side.
    const frontEnd=tip-.326+.322*u-.038*u*u+.043*lift-.021*a-.037*short*u
    const backEnd=tip-.242+.269*u-.037*lift-.021*b
    const f=band*ease(u,-.08,.20)*ease(z,.26,.73)
    const r=band*ease(u,-.10,.22)*ease(-z,.22,.83)
    const width=.069+.012*flex-.018*u
    const frontDip=f*bell(t,frontEnd,width)
    const groove=frontDip+.51*r*bell(t,backEnd,.090)
    const roll=f*bell(t,frontEnd-.095,.105)+.72*r*bell(t,backEnd-.13,.119)
    // The flank falls away farther out as the biceps belly rises.
    const run=ease(t,.32,.50)*ease(t,.71,.54)*front
    const flank=run*bell(u,.75+.053*flex-.38*(t-.49),.235)
    const belly=run*bell(u,.28+.06*flex,.34)
    const slope=separation*(.76+.6*flex)*(.85*belly-1.19*flank)
    const transition=separation*(1+.17*strain)*(.65*roll-1.96*groove)+slope
    const seam=sidewall*bell(z,.02,.36)*bell(t,tip+.101,.144)
    const mm=mass*(cap+bridge*(anterior+posterior))+sweep+transition-.48*cut*seam
    const x=P[i]-E.x,y=P[i+1]-E.y,d=P[i+2]-E.z
    const s=Math.min(1,Math.max(0,(x*dx+y*dy+d*dz)*inv))
    const room=ease((x-dx*s)**2+(y-dy*s)**2+(d-dz*s)**2,.048**2,.084**2)
    const h=size*weight*mm*(mm>0?room:1)
    for(let j=0;j<3;j++)offset[i+j]+=h*N[i+j]
    if(limbShade){
      const depth=accent*weight*room
      limbShade[i]=depth*Math.max(0,-.72*transition)
      limbShade[i+1]=Math.min(4,Math.max(-4,(t-frontEnd)/(.058+.016*flex)))
      limbShade[i+2]=depth*separation*1.15*f*ease(t,.63,.48)
    }
    if(detail)detail[i/3]+=h*(.18+.18*cut)+accent*weight*transition*.91*room
    fair[i/3]=Math.max(fair[i/3],weight*.39*crown)
  }
}
