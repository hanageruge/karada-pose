// Shape the skin in a moving frame centred on the elbow or knee. The
// longitudinal coordinate stays with the skin through contact and twist.
// Metres throughout. Widths and falloffs are visual controls for these
// two meshes, not clinical measurements or a soft-body simulation.
import {legPoint,legCavity} from './limb-shade.js'
import {Vector3} from 'three'

function smooth(x,a,b) {
  const u=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return u*u*(3-2*u)
}
const hill=(u,r)=>Math.exp(-(u*u)/(r*r))
const positive=(x,s)=>.5*(x+Math.sqrt(x*x+s*s))
const charts=new WeakMap()

function chart(bind,body,part) {
  const joints=[]
  for(const side of ['L','R'])for(const arm of [true,false]) {
    if((arm&&part==='jeans')||(!arm&&part==='shirt'))continue
    const {H,ix,A}=body
    const bone=name=>ix[name+'.'+side]
    const upper=bone(arm?'upperarm01':'upperleg01'),mid=bone(arm?'lowerarm01':'lowerleg01')
    const end=bone(arm?'wrist':'foot'),guide=bone(arm?'armbone':'thighbone')
    const axis=new Vector3(1,0,0).applyQuaternion(A[(arm?'upperArm':'thigh')+side])
    const a=H[mid].clone().sub(H[upper]).normalize()
    const b=H[end].clone().sub(H[mid]).normalize()
    const down=a.add(b).normalize()
    const outward=down.clone().cross(axis).normalize().multiplyScalar(arm?-1:1)
    const p=new Vector3(), rows=[]
    for(let i=0;i<bind.length;i+=3) {
      p.fromArray(bind,i).sub(H[mid])
      if(p.lengthSq()>(arm?.126:.217)**2)continue
      const x=p.dot(axis),t=p.dot(down),z=p.dot(outward)
      const w=smooth(Math.abs(x),arm?.060:.102,arm?.042:.072)
        *smooth(Math.abs(t),arm?.118:.182,arm?.067:.102)
        *smooth(Math.abs(z),arm?.105:.137,arm?.078:.100)
      if(w)rows.push({i,t,x,z,w})
    }
    joints.push({arm,axis,upper,mid,end,guide,rows,side})
  }
  charts.set(bind,joints)
  return joints
}

export function hinges({P,bind,body,who,part,offset,blend,fair,build,detail,limbShade,legChart}) {
  const {O,R}=body, male=who==='man', cloth=part!=='skin'
  const p=new Vector3()
  for(const {arm,axis,upper,mid,end,guide,rows,side} of charts.get(bind)??chart(bind,body,part)) {
    const centre=O[mid],u=centre.clone().sub(O[upper]).normalize(),v=O[end].clone().sub(centre).normalize()
    const bend=Math.acos(Math.max(-1,Math.min(1,u.dot(v))))*180/Math.PI
    const moving=smooth(bend,7,96)
    const study=!arm&&!cloth&&!!build
    if(!moving&&!study)continue
    const tone=study?(.32+.53*build.lean+.15*build.cut)*(male?1:.89):0
    const separate=smooth(bend,65,14)
    const deep=smooth(bend,74,151)
    const press=smooth(bend,arm?52:48,arm?118:115)
    const across=axis.clone().applyQuaternion(R[guide])
    const out=u.add(v).normalize().cross(across).normalize().multiplyScalar(arm?-1:1)
    const down=across.clone().cross(out).multiplyScalar(arm?-1:1)
    const cap=arm?null:new Vector3().fromArray(body.rig.cap)
    if(cap){
      cap.x*=body['side'+side]
      cap.applyMatrix4(body.m[body.ix['kneecap.'+side]]).sub(centre)
    }
    const capSide=cap?.dot(across)??0
    const capHeight=cap?.dot(down)??0
    const capDepth=cap?.dot(out)??0
    for(const {i,x,t,z,w} of rows) {
      p.fromArray(P,i).sub(centre)
      const along=p.dot(down), h=p.dot(out), lat=p.dot(across)
      const front=smooth(z,arm?-.016:-.012,arm?.021:.032)
      const inner=smooth(z,arm?-.002:-.009,arm?-.032:-.048)
      if(study){
        // In the patellar frame the superior margin is wider and softer
        // than the apex. Carry the apex into a short tendon, leaving two
        // offset pockets on either side rather than encircling the cap.
        const sign=body['side'+side],scale=male?1:.93
        const l=((lat-.81*capSide)*sign-(male?.005:-.003))/scale
        const y=(along-.68*capHeight+.011-.008*moving)/scale
        const taper=hill(t,.095)*front*w
        const dome=hill(l+.12*y,.026-.004*Math.tanh(y/.022))*hill(y,.027)
        const track=l-.005-1.8*(y-.040)**2
        const tendon=hill(track,.014)*hill(y-.044,.027)
        const sideWeight=smooth(Math.abs(l),.004,.018)
        const edge=Math.abs(l+.12*y)-(.028-.006*Math.tanh(y/.023))
        const arc=hill(y-.005+.25*l,.030)*sideWeight
        const flank=arc*hill(edge,.013)
        const pocket=hill(Math.abs(track)-.016,.011)*hill(y-.034+.22*l,.018)
        const top=hill(l+.004,.025)*hill(y+.039+.28*l,.016)
        const valley=(1-.51*moving)*(3.28*flank+1.52*top+2.02*pocket)
        const ridge=(5.26-2.65*moving)*dome+(1.83+.61*moving)*tendon
        const relief=.001*tone*taper*(ridge-valley)
        const safe=smooth(P[i+1],.008,.032)
        offset[i]+=safe*relief*out.x
        offset[i+1]+=safe*relief*out.y
        offset[i+2]+=safe*relief*out.z
        detail[i/3]+=1.65*relief
        // Two oblique tendon paths meet the upper calf at different
        // heights. Fade the displacement before the contact solve closes.
        const lateral=(x*sign-(male?.001:-.002))/scale
        const strength=(.66+.54*build.lean+.14*build.cut)*scale
        const capMix=front*hill(t,.096)
        fair[i/3]=Math.max(fair[i/3],w*front*safe*(.17+.43*deep)*hill(t,.083))
        legPoint(legChart,i,1000*(lateral+(l-lateral)*capMix),1000*(t+(y-t)*capMix),
          front-inner,sign*w*strength*(1-.37*moving*front-.92*press*inner),smooth(t,.125,.073))
        const rear=w*inner*hill(t,.098)*(1-.95*press)
        const medial=hill(lateral+.024-.18*t,.013)*hill(t+.026,.058)
        const outer=hill(lateral-.031-.055*t,.012)*hill(t+.010,.055)
        const hollow=hill(lateral-.002,.023)*hill(t+.01-.15*lateral,.035)
        const fold=hill(t+.006+.12*lateral,.011)*hill(lateral,.034)
        const bank=2.64*medial+2.29*outer-1.86*hollow
        const lift=.001*rear*tone*safe*bank*separate
        offset[i]-=lift*out.x
        offset[i+1]-=lift*out.y
        offset[i+2]-=lift*out.z
        // Preserve posterior edge interpolation once contact closes.
        const route=x*sign
        const edgeRear=Math.abs(route)-.034+.13*t
        const cord=hill(edgeRear,.014)*hill(t+.025-.22*route,.046)
        const hollowRear=hill(x,.026)*hill(t+.008,.033)
        const toneRear=(.18+.56*build.lean+.26*build.cut)*(male?1:.89)
        const held=.001*w*inner*hill(t,.075)*(1-.94*press)*toneRear*(2.24*cord-1.4*hollowRear)
        const highlight=.001*rear*tone*(1.48*bank-1.3*fold*moving)
        detail[i/3]+=held+(highlight-held)*separate
        const cavity=.001*tone*(taper*valley*.97+rear*(1.10*hollow+2.16*fold*moving))
        limbShade[i]=legCavity(limbShade[i]+cavity)
        if(Math.abs(t)<.065&&front){
          limbShade[i+1]=edge/.010
          limbShade[i+2]=.00155*tone*taper*arc*(1-.58*moving)
        }
      }
      if(!moving)continue
      let dz=0,dy=0,dx=0
      if(front) {
        // The flexed outside loses depth under a weighted matrix blend.
        // Use the model's moving patella as a guide for the rounded cap.
        // At the elbow the narrower peak runs into the proximal ulna.
        const a=along-(arm?.003:capHeight*.46)
        const b=lat-(arm?0:capSide*.77)
        const crest=hill(a,arm?.029:.045)*hill(b,arm?.023:.034)
        const radius=arm ? (male?.029:.031) : capDepth+.015+(cloth?.006:0)
        const roll=radius+(arm?.003:.004)*crest
          -a*a/(arm?.090:.174)-b*b/(arm?.115:.187)
        const window=hill(t,arm?.050:.085)
        const loss=positive(roll-h,.002)
        dz=front*window*(Math.min(arm?.010:.021,loss)*.89+.0023*crest)
        dy=front*window*(arm?-.001:.003)*deep
      }
      // Gently spread soft tissue toward either side of a compressed
      // crease. The two surfaces approach a shared profile from opposite
      // sides. Taper the correction into each shaft to avoid a hard ridge.
      if(inner){
        const sideSign=Math.tanh(t/(arm?.012:.016))
        const depth=smooth(-h,arm?.006:.010,arm?.029:.052)
        if(arm) {
          const crossing=positive(.0015-sideSign*along,.003)
          dy+=inner*sideSign*press*depth*Math.min(.018,crossing)*.41
        } else {
          // The calf reaches farther into the fold than the thigh. Bias
          // the contact curve toward the thigh and soften both ends of
          // the clamp so the crease can roll as the knee bends.
          const contact=-(male?.014:.010)*press-.005*hill(h+.090,.047)
          const crossing=.002-sideSign*(along-contact)
          // Expand the contact area only past a deep bend. Subtract the
          // existing push along the joint bisector from the available
          // travel so a change in build cannot stack two corrections.
          const close=cloth?0:smooth(bend,102,143)
          const taken=sideSign*(offset[i]*down.x+offset[i+1]*down.y+offset[i+2]*down.z)
          const margin=.006*smooth(-h,.099,.151)-.0013*sideSign
          const limit=.029+(margin-taken)*close
          const squash=positive(crossing,.005)-positive(crossing-limit,.005)
          const contactDepth=smooth(-h,.010,.052-.018*close)
          const area=smooth(z,-.009,-.048+.012*close)
          dy+=area*sideSign*press*contactDepth*squash*(.92+.09*close)
          const spread=hill(Math.abs(t)-.075,.061)*hill(z+.029,.043)
          dx+=inner*deep*spread*Math.tanh(x/.036)*.0036
        }
        const seam=hill(t,arm?.010:.019)
        const lip=hill(Math.abs(t)-(arm?.019:.036),arm?.012:.024)
        dz+=inner*press*((arm?.002:.003)*seam-.0015*lip)*hill(x,arm?.026:.041)
      }
      const edges=hill(t,arm?.041:.066)*smooth(Math.abs(x),.004,arm?.028:.043)
      dx+=edges*Math.tanh(x/.012)*((arm?.0022:.0037)+inner*deep*.002)
      const k=w*moving
      offset[i]+=k*(dz*out.x+dy*down.x+dx*across.x)
      offset[i+1]+=k*(dz*out.y+dy*down.y+dx*across.y)
      offset[i+2]+=k*(dz*out.z+dy*down.z+dx*across.z)
      blend[i/3]=k*smooth(Math.abs(t),arm?.082:.12,arm?.030:.049)*(.5+.32*front)
      // Relax the contact patch across rings, including the calf edge
      // beyond the central crease. Retain the authored shading farther out.
      const fold=arm?0:.78*k*inner*press
      fair[i/3]=Math.max(fair[i/3],blend[i/3]*(1-.72*inner),fold)
    }
  }
}
