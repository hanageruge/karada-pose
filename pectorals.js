// A broad anterior sheet, distinct from the narrow rib slips. Work in the
// skin's reference frame so the two borders move with the local axillary
// skin. The humeral end controls the balance of the two portions.
const cache=new WeakMap()
const ease=(x,a,b)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
const bell=(x,a,w)=>Math.exp(-(((x-a)/w)**2))

// In a closed armpit, adjacent skin triangles can face each other.
// Keep both the girth and the chest displacement small in this zone.
export function axillaClearance(x,down){
  return 1-.86*ease(Math.abs(x-1),.37,.105)*ease(down,.007,.039)*ease(down,.127,.089)
}

function template({body,bind,who}){
  const arm=body.H[body.ix['upperarm01.L']]
  const breadth=arm.x,scale=breadth/.176
  const rows=[[],[]]
  const [inner,outer]=body.rig.collar
  const female=who==='woman'
  for(let i=0;i<bind.length;i+=3){
    const x=Math.abs(bind[i])/breadth
    const y=(bind[i+1]-arm.y)/(female?.93:1)
    const z=(bind[i+2]-arm.z)/scale
    if(x>=1.1||y<-.191||y>.067||z<.008)continue
    const edge=axillaClearance(x,-y)*ease(z,.008,.047)*ease(x,1.065,.81)*ease(y,.065,.012)
    if(!edge)continue
    // From the sternal side out to the upper arm the inferior contour
    // turns upwards. End the sharper part of the fold before the armpit.
    const bottom=-.119+.022*bell(x,0,.22)+.064*ease(x,.46,.99)
    const h=y-bottom
    const base=edge*ease(h,-.03,.038)
    const med=ease(x,.00,.28)
    const belly=base*med*ease(x,.935,.456)*ease(y,.022,-.055)
    const shelf=bell(h,.039,.065)*belly
    const upper=edge*med*ease(x,1.02,.62)*bell(y,-.026+.015*x,.047)
    const border=edge*ease(x,.05,.23)*ease(x,.95,.68)*bell(h,-.011,.023)
    const centre=edge*bell(x,0,.106)*ease(y,.025,-.035)*ease(h,-.007,.037)
    const fold=edge*ease(x,.46,.81)*bell(h,.027,.034)
    const line=-.088+.083*x
    const fan=edge*ease(x,.024,.22)*ease(x,1.04,.75)*(
      bell(y,line,.034)-.53*bell(y,line-.046,.023))
    // V-shaped transition from sternum to the inner arm as the upper
    // limb approaches vertical. This is broad and above the lower fold.
    const plane=edge*ease(x,.005,.12)*ease(x,.93,.60)
    const seam=plane*(bell(y,.155*x-.098,.032)-.68*bell(y,.155*x-.054,.025))
    // The shallow collar ridge sits above the clavicular head. Its
    // centreline follows the two endpoints of this figure's clavicle.
    const t=(Math.abs(bind[i])-inner[0])/(outer[0]-inner[0])
    const axis=inner[1]+t*(outer[1]-inner[1])+.005*scale*Math.sin(2*Math.PI*t-.7)
    const v=(bind[i+1]-axis)/scale
    const collar= ease(t,-.08,.12)*ease(t,.98,.63)*ease(z,.015,.034)*(
      bell(v,0,.012)-.63*bell(v,-.017,.012)-.35*bell(v,.018,.016))
    if(belly+upper+border+centre+fold+Math.abs(fan)+Math.abs(seam)+Math.abs(collar)<.0005)continue
    rows[bind[i]<0?1:0].push(i,belly,shelf,upper,border,centre,fold,fan,seam,collar)
  }
  const fields={rows:rows.map(a=>new Float32Array(a)),scale}
  cache.set(bind,fields)
  return fields
}

export function pectorals(context,anchors,side,lift){
  const {body,bind,who,build,P,N,offset,detail}=context
  const {rows,scale}=cache.get(bind)??template(context)
  const sign=side==='L'?1:-1
  const chest=body.m[body.ix.spine01],arm=body.m[body.ix['armbone.'+side]]
  function fullness([origin,end],base){
    const a=origin.clone(),b=end.clone()
    a.x*=sign;b.x*=sign
    const rest=a.distanceTo(b)
    const len=a.applyMatrix4(base).distanceTo(b.applyMatrix4(arm))
    return Math.tanh(2.8*(rest-len)/rest)
  }
  const lower=fullness(anchors.sternal,chest)
  const top=fullness(anchors.clavicular,body.m[body.ix['collarbone.'+side]])
  const female=who==='woman'
  const mass=.18+.71*build.mass+.11*build.developed
  const sharp=.14+.24*build.lean+.28*build.cut
  const main=mass*(1+.26*lower-.48*lift)
  const cap=mass*(1+.21*top-.16*lift)
  const crease=sharp*(.55+.49*mass)*(1-.57*lift+.12*lower)
  const stretch=lift*lift
  const ridge=(.96+2.17*build.lean**1.6)*(1-.28*build.mass)*(1-.58*lift)
  const list=rows[sign>0?0:1]
  for(let k=0;k<list.length;k+=10){
    const i=list[k]
    // Use a softer lower boundary underneath the existing breast layer.
    const low=main*(6.9*list[k+1]+4.46*list[k+2])-crease*3.35*list[k+4]
    const high=cap*6.6*list[k+3]-sharp*2.22*list[k+5]
    const lateral=mass*(2.17+1.9*lift)*list[k+6]
    const sweep=stretch*mass*((.31+.41*build.cut)*list[k+7]+(.92+.68*build.cut)*list[k+8])
    const height=.001*scale*((female?.26:1)*low*(1-.46*stretch)+(female?.6:1)*(high+sweep)+(female?.71:1)*lateral)
    const bone=.001*scale*ridge*list[k+9]
    const h=(height+bone)*ease(P[i+1],.01,.06)
    if(detail)detail[i/3]+=h*(.07+.13*sharp)+.50*bone
    offset[i]+=N[i]*h
    offset[i+1]+=N[i+1]*h
    offset[i+2]+=N[i+2]*h
  }
}
