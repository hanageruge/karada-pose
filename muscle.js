// Surface cues for the existing figure, in metres. The shape curves are
// artistic estimates, NOT measurements of muscle activation, load or force.
// The paths follow the same segments as model/muscle.js (bic/tri, rf/ham,
// gas). No change to joint centres, reach limits or stored pose data.
// Convert the change of the solved muscle path into a radial cue.
// Circular cylinder approximation: pi r^2 L = pi r0^2 L0. A path
// includes tendons and the skin is not a cylinder, so this is one
// term of the envelope only. Never interpret this as force or effort.
export function lineScale(body,id,side) {
  const m=body.muscles
  const rest=m?.long[id]?.rest
  if(!(rest>0))return {rest:0,length:0,ratio:1}
  const points=m.line(id,side)
  let length=0
  for(let i=1;i<points.length;i++)length+=points[i-1].distanceTo(points[i])
  const ratio=length>0?Math.sqrt(rest/length):1
  return {rest,length,ratio}
}
const radial=(body,id,side)=>.22*Math.tanh((lineScale(body,id,side).ratio-1)/.22)
const charts = new WeakMap()
const unit = x => Math.max(0, Math.min(1, x))
function ramp(x,a,b) {
  const t = unit((x-a)/(b-a))
  return t*t*(3-2*t)
}
const hill = (x,center,width) => ramp(Math.abs(x-center),width,0)
const bend = (a,b) => Math.acos(Math.max(-1,Math.min(1,a.dot(b)))) * 180/Math.PI

// Assign by rest anatomy, never by the nearest *posed* bone. A hand on the
// thigh or folded across the upper arm must not pick up the neighbouring bulge.
function chart(body,bind,part) {
  const {H,ix}=body
  const sides=[]
  for(const side of ['L','R']) {
    const sign=side==='L'?1:-1, id=k=>ix[k+'.'+side]
    const arm=id('upperarm01'), elbow=id('lowerarm01'), wrist=id('wrist')
    const leg=id('upperleg01'), knee=id('lowerleg01'), ankle=id('foot')
    const rest=(a,b)=>H[b].clone().sub(H[a]).normalize()
    const hinge=rest(arm,elbow).cross(rest(elbow,wrist)).normalize()
    const toe=rest(ankle,id('toe2-1')).setY(0).normalize()
    const finger=id('finger3-1'), knuckle=id('finger3-2')
    const across=rest(id('finger5-1'),id('finger2-1'))
    const fingerAxis=rest(finger,knuckle)
    const segment=(a,b,bone,isArm,t0,t1,radius)=>{
      const start=H[a], axis=rest(a,b), length=start.distanceTo(H[b])
      const front=isArm?hinge.clone().cross(axis):toe.clone()
      front.addScaledVector(axis,-front.dot(axis)).normalize()
      const indices=[], stations=[], weights=[]
      const excluded=isArm?part==='jeans':part==='shirt'
      if(!excluded)for(let i=0;i<bind.length;i+=3) {
        const lateral=sign*bind[i]
        if(lateral<(isArm ? .135 : .022))continue
        const x=bind[i]-start.x, y=bind[i+1]-start.y, z=bind[i+2]-start.z
        const h=x*axis.x+y*axis.y+z*axis.z, t=h/length
        if(t<=t0||t>=t1)continue
        const r2=x*x+y*y+z*z-h*h
        if(r2>=radius*radius)continue
        const w=ramp(r2,radius*radius,.55*radius*radius)*
          (isArm?ramp(lateral,.135,.193):ramp(lateral,.022,.073))
        indices.push(i);stations.push(t);weights.push(w*ramp(t,t0,t0+.09)*ramp(t,t1,t1-.06))
      }
      return {a,b,bone:id(bone),front,indices,stations,weights}
    }
    sides.push({sign,across,toe,wrist,ankle,finger,knuckle,fingerAxis,
      upper:segment(arm,elbow,'armbone',true,.32,.89,.078),
      lower:segment(elbow,wrist,'ulnabone',true,.11,.82,.066),
      thigh:segment(leg,knee,'thighbone',false,.22,.87,.132),
      calf:segment(knee,ankle,'lowerleg01',false,.12,.82,.094)})
  }
  charts.set(bind,sides)
  return sides
}

// Work in the solved bone frame even at full extension, where a cross
// product of the posed segments would vanish and flip direction.
function frame(body,row,sign) {
  const origin=body.O[row.a], axis=body.O[row.b].clone().sub(origin)
  const length=axis.length()
  axis.divideScalar(length)
  const front=row.front.clone().transformDirection(body.m[row.bone])
  const outside=front.clone().cross(axis).multiplyScalar(sign)
  return {origin,axis,front,outside,length}
}

// Approximate clearance of the other half of this limb, especially the
// forearm over a shortened biceps and the calf against a folded thigh.
function space(P,i,{origin,axis,length},radius) {
  const x=P[i]-origin.x,y=P[i+1]-origin.y,z=P[i+2]-origin.z
  const h=Math.min(length,Math.max(0,x*axis.x+y*axis.y+z*axis.z))
  return ramp((x-h*axis.x)**2+(y-h*axis.y)**2+(z-h*axis.z)**2,radius**2,(radius+.033)**2)
}

// Radial displacements keep the two copies of a UV seam together, even
// where their authored normals differ. The caller updates normals once.
export function muscle({P,bind,body,who,part,offset,studio,fair}) {
  if(!['skin','shirt','sportsuit','jeans'].includes(part))return
  const sides=charts.get(bind)??chart(body,bind,part)
  const scale=.001*(who==='woman' ? .87 : 1)*(studio ? .91 : 1)
  for(const {upper,lower,thigh,calf,sign,across,toe,wrist,ankle,finger,knuckle,fingerAxis} of sides) {
    const u=frame(body,upper,sign), f=frame(body,lower,sign)
    const q=frame(body,thigh,sign), c=frame(body,calf,sign)
    const elbow=ramp(bend(u.axis,f.axis),11,117)
    const knee=ramp(bend(q.axis,c.axis),3,114)
    const hip=ramp(q.axis.dot(q.axis.clone().set(0,0,1).transformDirection(body.m[body.ix.root])),.05,.97)
    const pointing=c.axis.dot(toe.clone().transformDirection(body.m[ankle]))
    const plantar=ramp(pointing,.03,.72), dorsal=ramp(-pointing,.035,.48)
    const thumb=across.clone().transformDirection(body.m[wrist])
    const palm=f.axis.clone().cross(thumb).normalize().multiplyScalar(sign)
    const hand=body.O[finger].clone().sub(body.O[wrist]).normalize()
    const digit=body.O[knuckle].clone().sub(body.O[finger]).normalize()
    const curl=bend(digit,fingerAxis.clone().transformDirection(body.m[wrist]))
    const flex=hand.dot(palm)
    const close=ramp(curl,10,72)
    const turn=ramp(thumb.dot(f.outside),-.85,.85)

    function add(row,{origin,axis,front,outside},opposite,radius,profile) {
      const {indices,stations,weights}=row
      for(let k=0;k<indices.length;k++) {
        const i=indices[k]
        if(i>=P.length)continue
        const x=P[i]-origin.x, y=P[i+1]-origin.y, z=P[i+2]-origin.z
        const h=x*axis.x+y*axis.y+z*axis.z
        const a=x-h*axis.x,b=y-h*axis.y,d=z-h*axis.z
        const r=Math.sqrt(a*a+b*b+d*d)
        if(r<.003)continue
        const face=(a*front.x+b*front.y+d*front.z)/r
        const outer=(a*outside.x+b*outside.y+d*outside.z)/r
        if(fair&&row===upper&&part==='skin') {
          const t=stations[k],mask=ramp(t,.28,.48)*ramp(t,.8,.58)*ramp(face,-.46,.72)
          fair[i/3]=Math.max(fair[i/3],.68*elbow*mask*weights[k])
        }
        const mm=profile(stations[k],face,outer,1000*r)
        if(!mm)continue
        const gain=scale*weights[k]*mm/r*(mm>0?space(P,i,opposite,radius)*ramp(P[i+1],.006,.035):1)
        offset[i]+=gain*a;offset[i+1]+=gain*b;offset[i+2]+=gain*d
      }
    }

    // One rounded crest migrating toward the shoulder. Narrow distally
    // and lengthen the rear contour instead of scaling the entire arm.
    const side=sign>0?'L':'R'
    if(elbow&&upper.indices.length) {
      // Skin receives the solid's contact below. Keep the inexpensive
      // radial estimate only for garments without a skin field.
      const bic=part==='skin'?0:radial(body,'bic',side),tri=radial(body,'tri',side)
      const onset=ramp(elbow,0,.47)
      add(upper,u,f,.045,(t,z,x,r)=>{
        const belly=hill(t,.62-.084*elbow,.29)
        const front=ramp(z+.09*x,-.51,.95)
        const peak=part==='skin'?0:(elbow*(3.8+1.3*turn)+1.10*r*bic*onset)*belly
        const rear=.34*r*tri*onset*ramp(-z,.01,.95)
        return front*(peak-elbow*1.45*hill(t,.785,.104))+
          hill(t,.65,.22)*(elbow*2.3*ramp(x,.22,1)+rear)
      })
    }
    // The forearm also responds when only the wrist or fingers move.
    // Follow the palm across pronation. A fist can be loose or tight.
    if(elbow||close||Math.abs(flex)>.04) {
      const toward=palm.dot(f.front), side=palm.dot(f.outside)
      const shorten=close*1.8+2.25*ramp(flex,.04,.88), extend=2.15*ramp(-flex,.04,.88)
      add(lower,f,u,.049,(t,z,x)=>{
        const inner=ramp(toward*z+side*x,-.72,.72)
        const wristShape=(inner*shorten+(1-inner)*extend)*hill(t,.416,.26)
        return wristShape+elbow*hill(t,.35,.235)*(1+3.45*ramp(.76*z+.65*x,-.4,.96))-
          elbow*hill(t,.66,.16)*.65*ramp(z,-.62,.63)
      })
    }
    if((knee||hip)&&thigh.indices.length) {
      const mix=ramp(knee+hip,0,.5)
      const ham=radial(body,'ham',side)*mix,rf=radial(body,'rf',side)*mix
      add(thigh,q,c,.067,(t,z,x,r)=>{
        const back=(2.7*knee-1.1*hip+.42*r*ham)*hill(t,.51,.305)*ramp(-z,-.2,.9)
        const outer=hill(t,.49,.30)*ramp(.83*x+.55*z,-.23,.95)
        const inner=hill(t,.68,.185)*ramp(-.55*x+.83*z,.04,.95)
        const centre=(1.9*hip-.77*knee+.33*r*rf)*hill(t,.49,.26)*ramp(z,.4,.97)
        return back+centre+(4.8*knee+1.2*hip)*outer+3.5*knee*inner
      })
    }
    if((knee||plantar||dorsal)&&calf.indices.length) {
      const short=.62*knee+plantar-.51*dorsal
      const gas=radial(body,'gas',side)*ramp(knee+plantar+dorsal,0,.45)
      add(calf,c,q,.081,(t,z,x,r)=>{
        const rear=ramp(-z,-.43,.95)
        const belly=hill(t,.39-.053*short-.028*x,.249)
        return rear*((2.8*short+.91*r*gas)*belly-short*1.2*hill(t,.64,.146))+
          2.4*dorsal*hill(t,.42,.28)*ramp(.59*z+.81*x,.12,.96)
      })
    }
  }
}
