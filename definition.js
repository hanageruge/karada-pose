// Additional skin relief in metres. Heights and widths are illustration
// settings. They do not estimate activation, force or body composition.
// All projection happens in material space, never between touching limbs.
import {Matrix4,Vector3} from 'three'
import {shoulderReference,shoulderChart,deltoidFactors,shoulder} from './deltoid.js'
import {flesh} from './flesh.js'
import {pectorals,axillaClearance} from './pectorals.js'
import {slipHeight} from './slips.js'
import {lineScale} from './muscle.js'

const maps=new WeakMap(),references=new WeakMap()
function ramp(x,a,b){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
const taper=(t,a,b)=>ramp(t,a,a+(b-a)*.32)*ramp(t,b,b-(b-a)*.31)
const centre=m=>m.fibres[m.n>>1]

// Evaluate the existing generators on the bind skeleton. Neither the first
// pose drawn nor a previous animation frame may affect this projection.
function reference(body,who){
  const rest=Object.create(body)
  rest.m=body.m.map(()=>new Matrix4())
  const paths=Object.create(body.muscles)
  paths.body=rest
  const bands=Object.fromEntries(flesh(rest,who,'L').map(m=>[m.id,m]))
  const line=id=>paths.line(id,'L')
  const H=name=>body.H[body.ix[name+'.L']]
  const scale=H('upperarm01').x/.176
  const patches=[]
  // Integrate along a fibre. Only the transverse axis has a negative
  // lobe, so the sides fall into shallow grooves without beading along it.
  function trace(row,normal,width,mm,from=0,to=1){
    const out=new Vector3(...normal),sigma=width*scale*.001
    for(let k=1;k<row.length;k++){
      const t=(k-.5)/(row.length-1),weight=taper(t,from,to)
      if(!weight)continue
      const p=row[k-1].clone().lerp(row[k],.5)
      const axis=row[k].clone().sub(row[k-1])
      const along=Math.max(.018,sigma*1.15)
      const gain=mm*weight*axis.length()/(2.50663*along)
      const across=axis.clone().normalize().cross(out).normalize()
      const depth=across.clone().cross(axis).normalize()
      patches.push({p,axis:axis.normalize().divideScalar(along),
        across:across.divideScalar(sigma),depth,gain})
    }
  }
  const front=who==='woman'?.52:1
  trace(centre(bands.clavicular),[.2,.3,1],22,.54*front,0,.79)
  trace(centre(bands.sternal),[.4,0,1],31,.78*front,0,.76)
  trace(bands.sternal.fibres.at(-1),[.4,0,1],24,-.46*front,-.02,.65)
  trace(centre(bands.trap),[0,.6,-1],19,2.35,.15,.96)
  trace(centre(bands.infra),[.3,0,-1],21,2.8,-.22,.83)
  trace(centre(bands.teres),[.2,0,-1],17,2.25,-.32,.74)
  trace(centre(bands.lat),[.55,0,-1],26,2.95,.05,.78)
  trace(bands.lat.fibres.at(-1),[1,0,-.4],17,2.02,-.18,.7)
  // Lower slips on the side wall only, fading before the scapula.
  const slips=bands.serratus.fibres,levels=[]
  for(let j=8;j<=16;j+=2){
    const row=slips[j].map((p,i)=>p.clone().lerp(slips[j+1][i],.5))
    // Estimate the approach angle near the rib, before the long
    // converging portion that runs underneath the shoulder blade.
    const a=row[0],b=row[8]
    levels.push({y:a.y,z:a.z,slope:.29*(b.y-a.y)/(a.z-b.z)})
    if(j<16)trace(row,[1,0,.15],14,.48,-.31,.67)
  }
  // The eight simple paths have no belly surface. Around a limb project
  // their bearing about the bone, so a deep path cannot mark both sides.
  function limb(a,b,radius){
    const origin=H(a),axis=H(b).clone().sub(origin),length=axis.length()
    axis.normalize()
    return {origin,axis,length,radius,directions:[]}
  }
  const arm=limb('upperarm01','lowerarm01',.078),fore=limb('lowerarm01','wrist',.066)
  const thigh=limb('upperleg01','lowerleg01',.128),calf=limb('lowerleg01','foot',.093)
  function bearing(segment,path,start,end,width,mm,angle=0,travel=0){
    const {origin,axis,directions}=segment
    const pole=path[0].clone().lerp(path[1],.5).sub(origin)
    const across=pole.addScaledVector(axis,-axis.dot(pole)).normalize().applyAxisAngle(axis,angle)
    directions.push({across,start,end,factor:2/(width*width),mm,travel})
  }
  // Use the two neighbouring tracks to locate their lateral furrow.
  function divide(segment,i,j,start,end,width,mm){
    const a=segment.directions[i].across,b=segment.directions[j].across
    const across=a.clone().add(b).normalize()
    segment.directions.push({across,start,end,factor:2/(width*width),mm})
  }
  bearing(arm,line('bic').slice(-2),.34,.87,.51,3.15,0,.059)
  const tri=line('tri'),long=centre(bands.triceps)
  bearing(arm,[long[long.length>>1],tri.at(-1)],.26,.845,.56,2.63)
  divide(arm,0,1,.38,.87,.36,-1.41)
  bearing(fore,line('fdp'),.11,.78,.61,1.72)
  const rf=line('rf')
  bearing(thigh,rf,.15,.84,.42,3.55)
  // Keep only the transition here. lower.js adds the vastus lateralis.
  bearing(thigh,rf,.23,.86,.44,.47,-1.08)
  bearing(thigh,line('ham'),.17,.83,.52,3.28,0,.036)
  divide(thigh,1,2,.17,.88,.33,-1.06)
  const gas=line('gas')
  bearing(calf,gas,.154,.69,.4,2.89,.45,.034)
  bearing(calf,gas,.18,.74,.42,2.91,-.51,.037)
  // Only a broad, weak fullness over the deep distal flexor compartment.
  bearing(calf,line('fhl'),.36,.8,.69,.54)
  const ends=m=>[centre(m)[0],centre(m).at(-1)]
  const pecs={low:bands.sternal.fibres.at(-1)[0],clavicular:ends(bands.clavicular),sternal:ends(bands.sternal)}
  const sheet=centre(bands.lat)
  const rear={root:sheet[Math.round((sheet.length-1)/6)],end:sheet.at(-1),teres:centre(bands.teres)[0]}
  const ref={cap:shoulderReference(body,arm,bands),rear,arm,fore,thigh,calf,patches,levels,pecs,scale,lat:line('lat')}
  references.set(body,ref)
  return ref
}

export function shoulderFactors(body,who,side){
  const {cap}=references.get(body)??reference(body,who)
  return deltoidFactors(body,cap.anchors,side)
}

function chart({body,who,bind}){
  const {cap,rear,arm,fore,thigh,calf,patches,levels,pecs,scale,lat}=references.get(body)??reference(body,who)
  const p=new Vector3(),d=new Vector3()
  function limb(segment,flexed=0){
    const {origin,axis,length,radius,directions}=segment
    d.subVectors(p,origin)
    const h=d.dot(axis),t=h/length
    if(t<=.09||t>=.88)return 0
    d.addScaledVector(axis,-h)
    const r=d.length()
    if(r<.005||r>radius)return 0
    d.divideScalar(r)
    let height=0
    for(const {across,start,end,factor,mm,travel=0} of directions){
      const x2=Math.max(0,1-across.dot(d))*factor
      height+=mm*taper(t+travel*flexed,start,end)*Math.exp(-.5*x2)*(1-.71*x2)
    }
    if(height<0)height=2.15*Math.tanh(height/2.15)
    return height*ramp(r,radius,.77*radius)
  }
  function torso(){
    let height=0
    for(const {p:centre,axis,across,depth,gain} of patches){
      d.subVectors(p,centre)
      if(d.lengthSq()>.0225)continue
      const z=d.dot(depth)
      if(z<-.023||z>.09)continue
      const x=d.dot(across),y=d.dot(axis),r=x*x+y*y
      if(r<17)height+=gain*Math.exp(-.5*r)*(1-.72*x*x)*ramp(z,-.023,.008)*ramp(z,.09,.029)
    }
    // Preserve the axillary fold. At the crease its posed normal can
    // change sides even as the arm moves by less than a degree.
    const y=(p.y-arm.origin.y)/width
    const fold=ramp(Math.abs(p.x-width)/width,.37,.105)*ramp(y,-.04,-.25)*ramp(y,-.74,-.49)
    const span=lat[1].y-lat[0].y
    const margin=ramp(p.y-lat[0].y,-.14*span,.24*span)
    return 3.2*Math.tanh(height/3.2)*ramp(p.x,.003,.026)*margin*(1-.96*fold)
  }
  // Cache the two ends of belly travel on the skin. The active pose
  // interpolates these small height fields, without retargeting vertices.
  const lists=Array.from({length:10},()=>[])
  const add=(id,i,mm,flexed=mm)=>{
    if(Math.max(Math.abs(mm),Math.abs(flexed))<.012)return
    lists[id+(bind[i]>0?0:5)].push(i,.001*mm,.001*(flexed-mm))
  }
  // The lower slips can be closer than the distance between two
  // vertices. Keep a continuous coordinate across their sampled rows for
  // a small residual normal correction, without creating a second mesh.
  // Store index, transverse coordinate, gain, side and distance along a slip.
  const ribChart=[],posterior=[[],[]]
  const width=arm.origin.x
  // In the plain viewer only, blend a low-frequency change of outline
  // underneath the fine muscle relief. All masks are in reference space.
  const envelope=[]
  function girth(segment,from,peak,fall,end){
    const {origin,axis,length,radius}=segment
    d.subVectors(p,origin)
    const h=d.dot(axis),t=h/length
    if(t<from||t>end)return 0
    const r=d.addScaledVector(axis,-h).length()
    return ramp(t,from,peak)*ramp(t,end,fall)*ramp(r,1.15*radius,radius*.77)
  }
  function volume(i){
    const y=(arm.origin.y-p.y)/scale,x=p.x/width
    const axilla=ramp(x,.81,1.09)
    const upper=girth(arm,-.235,.20,.52,.93)*axilla
    const wrist=girth(fore,.01,.28,.44,.96)*axilla
    const above=girth(thigh,.04,.23,.56,.94)
    const below=girth(calf,.04,.25,.39,.87)
    const trunk=ramp(x,1.07,.72)*ramp(y,-.015,.105)*ramp(y,.47,.325)
    const side=trunk*ramp(x,.17,.66)
    const bulk=5.4*upper+3.7*wrist+7*above+4.7*below+2.1*side*ramp(y,.29,.13)
    const soft=1.75*upper+1.2*wrist+3.2*above+1.6*below+
      (2.3*trunk+3.1*side)*ramp(y,.073,.23)
    const weight=scale*.001*axillaClearance(x,y)
    if(bulk+soft>.005)envelope.push(i,bulk*weight,soft*weight)
  }
  function locate(i){
    const x=p.x/width
    if(x<.19||x>1.45||Math.abs(p.z-levels[1].z)>.175*scale)return
    if(p.y<levels[4].y-.139*scale||p.y>levels[0].y+.119*scale)return
    ribChart.push(i/3,0,0,bind[i]>0?0:1,0)
  }
  for(let i=0;i<bind.length;i+=3){
    p.fromArray(bind,i)
    p.x=Math.abs(p.x)
    volume(i)
    const x=p.x/scale,y=(p.y-arm.origin.y)/scale,z=(p.z-arm.origin.z)/scale
    if(x>.031&&x<.32&&y>-.295&&y<.106&&z<-.002){
      const w=ramp(x,.031,.079)*ramp(x,.32,.226)*ramp(y,-.295,-.216)*ramp(y,.106,.024)*ramp(z,-.002,-.045)
      if(w)posterior[bind[i]>0?0:1].push(i,w)
    }
    if(p.x>width*.82){
      const side=ramp(p.x,width*.82,width*1.14)
      add(0,i,side*limb(arm),side*limb(arm,1))
      add(1,i,side*limb(fore))
    }
    if(p.y<thigh.origin.y){
      const side=ramp(p.x,.021,.071)
      add(2,i,side*limb(thigh),side*limb(thigh,1))
      add(3,i,side*limb(calf),side*limb(calf,1))
    }
    if(p.y>lat[0].y-.03&&p.y<arm.origin.y+.16&&p.x<.32*scale){
      locate(i)
      add(4,i,torso()*ramp(p.y,arm.origin.y+.16,arm.origin.y+.105)*ramp(p.x,.32*scale,.25*scale))
    }
  }
  const map=lists.map(a=>new Float32Array(a))
  map.ribs=new Float32Array(ribChart)
  map.envelope=new Float32Array(envelope)
  map.levels=levels
  map.shoulder=shoulderChart(bind,arm,cap)
  map.pecs=pecs
  map.rear={...rear,scale,rows:posterior.map(row=>new Float32Array(row))}
  maps.set(bind,map)
  return map
}

// Let the skin slide across the rib insertions under the arm. Basing the
// height entirely on the bind pose would pull the teeth up with the humerus.
// The mixed frame keeps some skin stretch, also during bending and rotation.
function serrations(fields,context,intoChest,size,sign,amount){
  const {P,N,bind,offset,detail}=context
  const {ribs,levels}=fields
  const p=new Vector3()
  const level=k=>{
    const row=levels[k],d=row.z-p.z
    return row.y+row.slope*d-.96*d*d/size
  }
  for(let k=0;k<ribs.length;k+=5){
    if(!!ribs[k+3] !== (sign<0))continue
    const i=3*ribs[k]
    p.fromArray(P,i).applyMatrix4(intoChest)
    p.y+=.21*(bind[i+1]-p.y)
    p.z+=.28*(bind[i+2]-p.z)
    const x=Math.abs(bind[i])/(.176*size)
    const along=(levels[1].z-p.z)/size
    let n=0
    while(n<levels.length-2&&p.y<level(n+1))n++
    const h=level(n),step=Math.max(.012*size,h-level(n+1))
    const v=1.9+.88*(n+(h-p.y)/step-1.9)
    // Preserve position along the chest wall. Individual front ends
    // and slopes are evaluated in the same chart in the pixel shader.
    const u=(along+.005)/.020
    const edge=ramp(x,.48,.706)*ramp(x,1.04,.88)
    const fade=ramp(v,-.90,.54)*ramp(v,4.58,2.86)
    const envelope=edge*fade
    ribs[k+1]=v
    ribs[k+2]=envelope*.0118*size
    ribs[k+4]=u
    if(envelope<.00001||!amount||Math.abs(u)>7)continue
    const extra=.00125*amount*envelope*slipHeight(v,u)
    if(detail)detail[i/3]+=.55*extra
    offset[i]+=N[i]*extra
    offset[i+1]+=N[i+1]*extra
    offset[i+2]+=N[i+2]*extra
  }
}

// The untextured male mesh transfers some of the arm's travel to the ribs.
// Measure only that extra width in the moving thorax, outside the armpit.
// Keep this separate from the muscle overlay, so toggling it leaves the
// proportions alone. All distances are drawing parameters in metres.
export function contour(context){
  const {body,part,who,studio}=context
  if(part!=='skin'||studio||who!=='man')return
  const chest=body.m[body.ix.spine01],inverse=chest.clone().invert()
  for(const side of ['L','R']){
    const shoulder=body.ix['upperarm01.'+side]
    const arm=body.O[body.ix['lowerarm01.'+side]].clone().sub(body.O[shoulder]).transformDirection(inverse)
    drape(context,side==='L'?1:-1,chest.elements,inverse,body.H[shoulder],arm)
  }
}
function drape({bind,P,offset,blend,fair},sign,basis,intoChest,socket,axis){
  const lift=ramp(axis.y,-.96,.21),high=ramp(axis.y,-.02,1)
  // Ease into the built-in crease correction as the arm reaches forward.
  const open=1-.67*ramp(axis.z,.31,.57)
  const p=new Vector3()
  for(let i=0;i<bind.length;i+=3){
    const x=sign*bind[i],y=bind[i+1]-socket.y
    if(x<=0||x>.385||y<-.265||y>.157)continue
    p.fromArray(P,i).applyMatrix4(intoChest)
    const u=sign*p.x
    const surplus=Math.max(0,u-x)
    const wall=ramp(x,.035,.14)*ramp(x,.234,.15)*ramp(y,-.24,-.17)*ramp(y,.026,-.112)
    const strap=ramp(x,.042,.14)*ramp(x,.242,.14)*ramp(y,.146,.091)*ramp(y,-.094,.061)
    const draw=open*lift*wall*.024*Math.tanh(surplus/.024)
    // Carry the base of the neck along with the elevated shoulder and
    // let the inward movement decay before the middle of the upper arm.
    const inner=ramp(x,.062,.18)*ramp(x,.321,.192)*ramp(y,-.185,-.056)*ramp(y,.146,.085)*ramp(u,.35,.166)
    const cap=ramp(x,.198,.279)*ramp(x,.376,.295)*ramp(y,-.255,-.165)
    const bridge=lift*(1-high)*ramp(x,.211,.28)*ramp(x,.369,.3)*ramp(p.y-socket.y,-.014,.043)
    const up=.006*open*bridge+strap*(.004*lift+.019*high)+.003*lift*wall
    // Overlap at the posterior fold shares the same inward travel.
    const dx=sign*(-draw-.021*high*open*inner*(1-draw/.024)+.006*cap*(1-lift))
    for(let j=0;j<3;j++)offset[i+j]+=dx*basis[j]+up*basis[4+j]
    const w=ramp(x,.005,.114)*ramp(x,.375,.255)*ramp(y,.154,.07)*ramp(y,-.23,-.17)
    // x is already mirrored. Use positive shoulder width on both sides.
    const crease=axillaClearance(x/Math.abs(socket.x),-y)
    fair[i/3]=Math.max(fair[i/3],w*crease*(.25+.51*lift*open))
    blend[i/3]=Math.max(blend[i/3],w*(.54+.38*lift))
  }
}

// In the frame of the chest the low sternal fibres stay near the ribs.
// The other end is carried by the humerus and the adjacent upper arm.
// Project a soft fold between the two, with its underside toward the pit.
// All distances are illustration settings in metres.
function fold({bind,P,offset,detail,build,body,who,studio},anchors,side,intoChest,A,E){
  const sign=side==='L'?1:-1
  const basis=body.m[body.ix.spine01].elements,socket=body.H[body.ix['upperarm01.'+side]]
  const axis=E.clone().sub(A).transformDirection(intoChest)
  const lift=ramp(axis.y,-.98,.22),high=ramp(axis.y,-.15,1)
  const outward=sign*axis.x
  const open=ramp(outward+.83*high,.13,.72)
  if(!open)return
  const scale=Math.abs(socket.x)/.176
  const female=who==='woman'
  const start=anchors.low,end=anchors.sternal[1].clone()
  end.x*=sign
  end.applyMatrix4(body.m[body.ix['armbone.'+side]]).applyMatrix4(intoChest)
  const pivot=A.clone().applyMatrix4(intoChest)
  const x0=start.x+.009*scale
  const y0=start.y+(.032+.024*lift-.010*high)*scale
  const x1=.46*sign*end.x+.54*sign*pivot.x+(.069*outward-.002*high)*scale
  const y1=.46*end.y+.54*pivot.y+(.082*axis.y+.006*outward)*scale
  const dx=x1-x0,dy=y1-y0,len=Math.sqrt(dx*dx+dy*dy)
  const viable=ramp(len/scale,.03,.08)
  if(!viable)return
  const tx=dx/len,ty=dy/len
  const sag=.018-.002*high
  const mass=build.mass
  const height=viable*scale*open*(.58+.42*lift)*(.0048+.0062*mass)*(female?.65:1)*(studio?.8:1)
  const p=new Vector3()
  for(let i=0;i<bind.length;i+=3){
    const x=sign*bind[i]/scale,y=(bind[i+1]-socket.y)/scale
    if(x<.022||x>.292||y<-.18||y>.074)continue
    p.fromArray(P,i).applyMatrix4(intoChest)
    const rx=sign*p.x-x0,ry=p.y-y0
    const t=(rx*tx+ry*ty)/len
    const span=ramp(t,-.04,.43)*ramp(t,1.02,.64)
    if(!span)continue
    const ax=ramp(t,.22,.81)
    const z=p.z-(pivot.z+axis.z*.062*scale)*ax-socket.z*(1-ax)
    const mask=ramp(x,.022,.093)*ramp(x,.292,.238)*ramp(y,-.18,-.104)*ramp(y,.074,.008)
      *ramp(z/scale,.002,.030)*ramp((bind[i+2]-socket.z)/scale,-.017,.038)
    if(!mask)continue
    // Signed distance from a bowed centreline, positive towards the clavicle.
    const d=(ry*tx-rx*ty)/scale+4*t*(1-t)*sag
    const width=.050-.029*ax
    const belly=Math.exp(-((d/(width*(d>0?1.23:.74)))**2))
    const hollow=Math.exp(-(((d+width*.9)/(.64*width))**2))
    const volume=1-.39*ramp(t,.46,.8)
    // As the arm reaches overhead let the hollow blend into the stretched skin.
    const recess=Math.exp(-(((t-.68)/.18)**2+((d+.028)/.023)**2))
    const h=height*mask*span*(volume*(belly-(.15+.29*ax)*hollow)-(.82-.35*high)*recess)
    for(let j=0;j<3;j++)offset[i+j]+=h*basis[8+j]
    if(detail)detail[i/3]+=(.20+.48*ax)*h
  }
}

// Posterior axillary fold in the moving chest plane. Root lies on the
// thoracic portion of the latissimus guide. Teres major steers its bend
// as the scapula turns, while the far end follows the humeral insertion.
function posteriorFold({body,P,offset,detail,build,who,studio},rear,side,intoChest,A,E){
  const sign=side==='L'?1:-1
  const {scale,root,rows}=rear
  const axis=E.clone().sub(A).transformDirection(intoChest)
  const out=sign*axis.x,high=ramp(axis.y,-.22,.96)
  const reach=ramp(axis.z,.07,.92)
  const open=ramp(out+.85*high+.56*reach,.15,.77)
  if(!open)return
  // The two guides are stored once in left-side bind coordinates.
  const anchor=(p,bone)=>{
    const q=p.clone()
    q.x*=sign
    return q.applyMatrix4(body.m[body.ix[bone+'.'+side]]).applyMatrix4(intoChest)
  }
  const end=anchor(rear.end,'armbone'),guide=anchor(rear.teres,'bladebone')
  const shoulder=A.clone().applyMatrix4(intoChest)
  const x0=root.x,y0=root.y-.013*scale
  const x1=sign*(.54*end.x+.46*shoulder.x)+scale*(.087*out+.007*high)
  const y1=.54*end.y+.46*shoulder.y+scale*(.061*axis.y-.018*out)
  const dx=x1-x0,dy=y1-y0,len=Math.hypot(dx,dy)
  const visible=ramp(len/scale,.084,.165)
  if(!visible)return
  const tx=dx/len,ty=dy/len
  const cross=(x,y)=>((y-y0)*tx-(sign*x-x0)*ty)/scale
  const bend=.028*Math.tanh((cross(guide.x,guide.y)-.006)/.038)
  const fullness=(.0042+.0065*build.mass+.0018*build.cut)*(who==='woman'?.84:1)*(studio?.8:1)
  const height=scale*visible*open*fullness*(1-.08*high)
  const basis=body.m[body.ix.spine01].elements
  const list=rows[sign>0?0:1],p=new Vector3()
  for(let k=0;k<list.length;k+=2){
    const i=list[k]
    p.fromArray(P,i).applyMatrix4(intoChest)
    const t=((sign*p.x-x0)*tx+(p.y-y0)*ty)/len
    const span=ramp(t,0,.45)*ramp(t,1.06-.10*high,.56)
    if(!span)continue
    const arm=ramp(t,.28,.87)
    const depth=(shoulder.z-p.z)/scale+.054*axis.z*arm
    const w=list[k+1]*span*ramp(depth,-.008,.038)
    if(!w)continue
    // Broad across the back, narrower at the arm. Upper/lower shadows
    // follow the curved ridge without projecting through to the chest.
    const d=cross(p.x,p.y)-4*t*(1-t)*bend
    const width=.051-.025*arm
    const belly=Math.exp(-((d/width)**2))
    const upper=Math.exp(-(((d-width*1.24)/(.72*width))**2))
    const lower=Math.exp(-(((d+width*1.19)/(.81*width))**2))
    const h=height*w*(belly-(.16+.19*arm)*upper-(.17+.31*arm)*lower)
    const sideward=sign*(.62-.32*arm)
    for(let j=0;j<3;j++)offset[i+j]+=h*(sideward*basis[j]-.91*basis[8+j])
    if(detail)detail[i/3]+=h*(.31+.10*arm)
  }
}

export function definition(context,strength=1){
  const {body,bind,part,who,P,N,offset}=context
  if(part!=='skin'||!(strength>0)||!body.muscles)return
  const fields=maps.get(bind)??chart(context)
  const gain=Math.min(1.25,strength)*(who==='woman'?.89:1)
  const {mass,lean}=context.build
  if(!context.studio&&(mass!==.5||lean!==.5)){
    const list=fields.envelope
    for(let k=0;k<list.length;k+=3){
      const i=list[k]
      const h=((2*mass-1)*list[k+1]+(1-2*lean)*list[k+2])*ramp(P[i+1],.005,.04)
      offset[i]+=N[i]*h
      offset[i+1]+=N[i+1]*h
      offset[i+2]+=N[i+2]*h
    }
  }
  if(context.slips)context.slips.rows=fields.ribs
  const trunk=body.m[body.ix.spine01],chest=trunk.elements
  const intoChest=trunk.clone().invert()
  const angle=new Vector3(...body.rig.marks[2])
  const reachScale=body.H[body.ix['upperarm01.L']].x/.176
  for(const side of ['L','R']){
    const base=side==='L'?0:5
    const joint=name=>body.O[body.ix[name+'.'+side]]
    const A=joint('upperarm01'),E=joint('lowerarm01'),W=joint('wrist')
    const H=joint('upperleg01'),K=joint('lowerleg01'),F=joint('foot')
    const elbow=ramp(A.distanceTo(W)/(A.distanceTo(E)+E.distanceTo(W)),1,.48)
    const knee=ramp(H.distanceTo(F)/(H.distanceTo(K)+K.distanceTo(F)),1,.48)
    const lift=ramp(((E.x-A.x)*chest[4]+(E.y-A.y)*chest[5]+(E.z-A.z)*chest[6])/A.distanceTo(E),-.96,.75)
    function project(id,bend,amount,a,b,r,fade=.04,accent=0){
      if(!amount)return
      const list=fields[base+id]
      const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
      const inv=1/(dx*dx+dy*dy+dz*dz||1)
      for(let k=0;k<list.length;k+=3){
        const i=list[k]
        let h=gain*amount*(list[k+1]+bend*list[k+2])
        // Preserve clearance under the arm and across a closed hinge.
        if(h>0){
          const x=P[i]-a.x,y=P[i+1]-a.y,z=P[i+2]-a.z
          const t=Math.max(0,Math.min(1,(x*dx+y*dy+z*dz)*inv))
          h*=ramp((x-dx*t)**2+(y-dy*t)**2+(z-dz*t)**2,r*r,(r+fade)**2)
            *ramp(P[i+1],.004,.028)
        }
        if(context.detail&&accent)context.detail[i/3]+=h*accent
        offset[i]+=N[i]*h
        offset[i+1]+=N[i+1]*h
        offset[i+2]+=N[i+2]*h
      }
    }
    // Measure only the motion of the scapula relative to the rib cage.
    // A rigid turn of the figure must not give the serratus a new outline.
    const sign=side==='L'?1:-1
    const point=angle.clone()
    point.x*=sign
    const delta=point.clone().applyMatrix4(body.m[body.ix['bladebone.'+side]]).applyMatrix4(intoChest).sub(point)
    const reach=ramp((.68*delta.z+.32*sign*delta.x)/reachScale,.009,.058)
    const protract=1-(1-reach)*(1-.68*lift)
    const exposure=context.build.slips+context.build.liftedSlips*ramp(lift,.075,.91)
    const visibility=protract*exposure*(who==='woman'?.89:1)
    if(context.slips)context.slips[side]=visibility
    const angleCos=E.clone().sub(A).normalize().dot(W.clone().sub(E).normalize())
    const flex=ramp(angleCos,.94,-.45)
    const short=ramp(lineScale(body,'bic',side).ratio,1.018,1.144)
    project(0,elbow,.82+.35*elbow+.14*flex,E,W,.045,.04,.19*flex)
    project(1,elbow,.84+.26*elbow+.21*flex,A,E,.05,.04,.29*flex)
    project(2,knee,.89+.22*knee,K,F,.067,.066)
    project(3,knee,.87+.28*knee,H,K,.081,.066)
    project(4,lift,.63+.16*lift+.12*protract,A,E,.028,.04,.14*protract)
    shoulder(context,fields.shoulder,side,lift,flex,short,E,W)
    pectorals(context,fields.pecs,side,lift)
    fold(context,fields.pecs,side,intoChest,A,E)
    posteriorFold(context,fields.rear,side,intoChest,A,E)
    serrations(fields,context,intoChest,reachScale,sign,visibility)
  }
}
