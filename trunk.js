// Illustration only. Representative fibres and soft relief on the two
// Karada rigs. Positions are in metres. The compact bind landmarks below
// are in mm, sampled from this project's CC0 pose-bones/1 skeletons.
// Trapezius: Camargo & Neumann (2019), PMCID PMC6849087.
// https://teachmeanatomy.info/back/muscles/intrinsic/
// https://teachmeanatomy.info/abdomen/muscles/abdominal-wall/
import {Vector3} from 'three'
import {cagePoint} from './breath.js'

export const catalog={
  trapM:['僧帽筋 中部','Middle trapezius',0x12a7bd],
  trapL:['僧帽筋 下部','Lower trapezius',0x0875a5],
  erector:['脊柱起立筋','Erector spinae',0xe79538],
  rectus:['腹直筋','Rectus abdominis',0xdf5143],
  oblique:['外腹斜筋','External oblique',0x367ebf]
}

// L/R vertex, bind x/y/z, thorax weight out of 255. The remainder
// belongs to the corresponding thoracic vertebra. Ribs V–XII laterally,
// then VII–V anteriorly and the xiphoid. Last two entries are
// posterior angles of VI and VIII. Optional final triplet for R.
const cage={
  woman:[
    [41050,41610,99.89,290.48,69.57,217],
    [42371,42987,103.68,273.63,65.4,212],
    [43121,43743,108.07,262.48,55.47,169],
    [44520,45083,106.03,238.9,57.94,146],
    [45642,46179,104.49,223.57,42.31,112],
    [46762,47382,100.56,205.15,47.81,82],
    [47783,48150,98.58,189.91,41.73,0],
    [48762,49071,77.89,167.76,32.21,0],
    [43679,44298,13.22,258.2,116.38,230],
    [42303,42913,26.34,247.73,117.45,255,26.86,247.23,117.45],
    [41172,41729,31.34,263.45,113.99,255],
    [41152,41710,46.96,264.1,110.43,255],
    [41174,41731,54.97,263.18,106.61,255],
    [49836,49836,-0.01,233.32,112.58,255],
    [41914,42531,62.93,339.03,-21.79,5],
    [44564,45127,71.59,291.84,-12.52,8],
  ],
  man:[
    [41201,41759,118.79,395.66,59.74,197],
    [42371,42987,124.95,375.28,54.29,193],
    [43303,43926,129.82,356.29,49.41,167],
    [44520,45083,133.75,335.87,37.92,134],
    [45642,46179,133.28,318.33,24.81,103],
    [46762,47382,127.76,297.16,14.23,77],
    [47783,48150,124.86,279.59,-1.01,0],
    [48762,49071,89.66,254.08,-13.51,0],
    [43096,43718,11.07,353.22,99.88,230],
    [42309,42921,18.44,367.25,102.23,255,18.33,367.35,102.26],
    [40879,41438,36.86,365.39,102.01,255],
    [41161,41718,46.12,361.1,98.32,255],
    [40880,41439,56.56,362.2,98.35,255],
    [49836,49836,-0.01,329.5,90.36,255],
    [41913,42530,73.35,443.31,-43.05,9],
    [44717,45282,89.51,389.68,-38.90,20],
  ]
}
const anatomy={
  woman:{
    // Spinous tips C7 through T12, medial-to-lateral scapular ridge.
    spinous:[[447,-18],[426,-21],[406,-27],[385,-37],[364,-41],[352,-42],[326,-42],[301,-38],[275,-32],[251,-26],[228,-21],[211,-17],[186,-13]],
    ridge:[[63,385,-30],[70,383,-32],[87,385,-27],[100,388,-23],[116,390,-14],[136,396,2],[148,400,15]],
    pubis:[-40,70],crest:[110,63,56],width:110
  },
  man:{
    spinous:[[556,-26],[537,-29],[518,-37],[496,-49],[474,-55],[454,-61],[423,-68],[394,-68],[366,-68],[338,-67],[324,-66],[304,-66],[275,-64]],
    ridge:[[90,483,-41],[100,480,-43],[114,483,-39],[136,487,-31],[144,489,-25],[159,492,-14],[173,498,1]],
    pubis:[23,45],crest:[111,139,35],width:132
  }
}
const mm=(x,y,z)=>new Vector3(.001*x,.001*y,.001*z)
const mix=(a,b,t)=>a+(b-a)*t
function ramp(x,a,b){
  const u=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return u*u*(3-2*u)
}

// Cubic uniform spline. Smooth the interior controls over neighbouring
// vertebrae but preserve both insertions, also in a deep forward fold.
function curve(row,steps=5){
  const result=[row[0]],last=row.length-1
  let a=row[0],u=row[1].clone().sub(a)
  for(let i=1;i<=last;i++){
    const p=row[i]
    const b=i===last?p:p.clone().multiplyScalar(4).add(row[i-1]).add(row[i+1]).multiplyScalar(1/6)
    const v=i===last?p.clone().sub(row[i-1]):row[i+1].clone().sub(row[i-1]).multiplyScalar(.5)
    for(let j=1;j<steps;j++){
      const t=j/steps,s=1-t
      result.push(a.clone().lerp(b,t*t*(3-2*t)).addScaledVector(u,s*s*t).addScaledVector(v,-s*t*t))
    }
    result.push(b)
    a=b;u=v
  }
  return result
}

function anchor(body,who,sign,k){
  const row=cage[who][k],i=sign<0&&row.length>6?6:2
  const p=mm(sign*row[i],row[i+1],row[i+2])
  const end=p.clone().applyMatrix4(body.m[body.ix.spine01])
  if(row[5]!==255){
    const rib=k<8?k+5:k===8?7:k===14?6:8
    end.lerp(p.applyMatrix4(body.m[body.ix['v.T'+rib]]),1-row[5]/255)
  }
  const drawn=cagePoint(body,row[sign<0?1:0])??end
  return {drawn,delta:drawn.clone().sub(end)}
}

export function guides(body,who,side,keys){
  const {H,ix,m}=body,shape=anatomy[who],s=side==='L'?1:-1
  const {spinous,ridge,pubis,crest,width}=shape
  const mat=name=>m[ix[name]]
  const at=(name,x,y,z)=>mm(s*x,y,z).applyMatrix4(mat(name))
  const height=name=>H[ix[name]].y*1000
  const spine=(j,x=2,dz=0)=>at(j?'v.T'+j:'v.C7',x,spinous[j][0],spinous[j][1]+dz)
  const blade=(k)=>at('bladebone.'+side,...ridge[k])
  const rows=[]
  const add=(id,n,make)=>{
    if(keys.includes(id))rows.push({id,side,fibres:Array.from({length:n},(_,k)=>make(k,k/(n-1)))})
  }

  // Posterior bow over the chest, then back to the moving scapular spine.
  add('trapM',5,(k,t)=>{
    const a=spine(k),b=blade(6-k)
    const back=new Vector3(0,0,-1).transformDirection(mat('spine01'))
    const bow=.013+.016*(1-t)
    return curve([a,a.clone().lerp(b,.34).addScaledVector(back,bow*.84),
      a.clone().lerp(b,.69).addScaledVector(back,bow),b],5)
  })
  add('trapL',8,(k,t)=>{
    const j=k+5,a=spine(j),b=blade(0).lerp(blade(2),.67*(1-t))
    const mid=a.clone().lerp(b,.52)
    const l=spine(3+Math.floor((j-3)/2),0)
    const r=spine(3+Math.ceil((j-3)/2),0)
    const centre=l.lerp(r,.5).sub(a.clone().lerp(spine(3),.5))
    const back=new Vector3(0,0,-1).transformDirection(mat('v.T'+Math.round((j+3)/2)))
    mid.add(centre).addScaledVector(back,.010)
    return curve([a,mid,b],10)
  })

  // Paired tracks per column. Shorter lateral tracks end at successively
  // lower rib levels. Their path follows the solved lumbar/thoracic curve.
  add('erector',6,(k,t)=>{
    const lateral=k>=4,medial=k<2
    const row=[at('root',13+46*t,height('v.L5')-55+13*t,who==='man'?-69:-48)]
    const width0=(12+36*t)*width/110
    for(let j=5;j>=1;j--){
      const name='v.L'+j,p=H[ix[name]]
      row.push(at(name,width0,p.y*1000,p.z*1000-(who==='man'?49:44)+6*t))
    }
    const stop=[1,2,2,4,6,8][k]
    for(let j=12;j>=stop;j--){
      const w=ramp(j,13,6)
      const x=mix(width0,(medial?7+8*k:lateral?65+12*(k-4):29+12*(k-2))*width/110,w)
      row.push(spine(j,x,(lateral?9:medial?2:0)+w*(lateral?4:medial?2:-3)))
    }
    if(lateral){
      const {drawn}=anchor(body,who,s,10+k)
      const delta=drawn.clone().sub(row.at(-1))
      for(let n=1;n<row.length;n++)
        row[n].addScaledVector(delta,ramp(n,row.length-6,row.length-1))
    }
    return curve(row,3)
  })

  // The pelvic end is kept on the pelvis. Carry the costal displacement
  // down the belly with a smooth falloff rather than translating it whole.
  add('rectus',6,(k,t)=>{
    const {drawn,delta}=anchor(body,who,s,k?7+k:13)
    const x=(5+47*t)*width/110
    const row=[at('root',3+16*t,pubis[0],pubis[1])]
    const levels=['root','v.L5','v.L3','v.L1','v.T11']
    for(let j=0;j<levels.length;j++){
      const name=levels[j]
      const y=j?height(name):mix(pubis[0],height('v.L5'),.47)
      const z=who==='man'?[92,105,104,109,109]:[93,102,109,113,118]
      const point=at(name,x*[.56,.88,1,1,.99][j],y,z[j]-t*t*6)
      const guide=point.addScaledVector(delta,ramp(j,1,5))
      // Distribute a strongly rotated chest over several vertebral
      // spans. This removes a local hook next to the sternum.
      const chord=row[0].clone().lerp(drawn,(y-pubis[0])/(cage[who][k?7+k:13][3]-pubis[0]))
      row.push(guide.lerp(chord,.44*ramp(j,1,5)))
    }
    row.push(drawn)
    return curve(row)
  })

  // Eight costal slips. The anterior ones blend into the aponeurosis
  // beside the rectus, the posterior ones continue to the iliac crest.
  add('oblique',8,(k,t)=>{
    const {drawn,delta}=anchor(body,who,s,k)
    const row=[drawn],anterior=1-ramp(t,.32,.85)
    const y0=cage[who][k][3],y1=crest[1]+[80,48,17,-10,-23,-18,-8,4][k]
    const x1=width*[.48,.48,.50,.55,.64,.735,.81,.88][k]
    const z1=mix(105,crest[2],ramp(t,.20,.82))-33*t*t*t
    for(let j=1;j<=4;j++){
      const u=j/4,y=mix(y0,y1,u)
      const x=mix(cage[who][k][2],x1,u)+Math.sin(Math.PI*u)*(3+4*anterior)
      const z=mix(cage[who][k][4],z1,u)+Math.sin(Math.PI*u)*18*anterior
      const p=mm(s*x,y,z)
      // Smoothly slide the local frame down the spine. No quantisation
      // of the vertebral level as the torso turns.
      const a=p.clone().applyMatrix4(mat('root'))
      const b=p.applyMatrix4(mat('v.L2'))
      const c=mm(s*x,y,z).applyMatrix4(mat('v.T9'))
      const q=a.lerp(b,ramp(y,crest[1]-15,height('v.L2'))).lerp(c,ramp(y,height('v.L2'),height('v.T9')))
      row.push(q.addScaledVector(delta,ramp(u,1,0)))
    }
    return curve(row)
  })
  return rows
}

// Smooth bind-space masks follow the skinned material even if a thigh or
// arm rests against the abdomen. The existing back pass already supplies
// the broad column and scapula. Add only the narrower separations here.
const fields=new WeakMap()
const bell=x=>Math.exp(-x*x)
function field({bind,who,body}){
  const {H,ix}=body,{width:w,crest,spinous}=anatomy[who]
  const y0=crest[1],y1=spinous[0][0],z0=H[ix['v.L2']].z*1000
  const abdomen=cage[who][13][3]-y0
  const map=[[],[]]
  for(let i=0;i<bind.length;i+=3){
    const y=bind[i+1]*1000
    if(y<y0-53||y>y1)continue
    const x=Math.abs(bind[i])*1000
    if(x>1.14*w)continue
    const z=bind[i+2]*1000,u=x/w,v=(y-y0)/abdomen
    const h=(y-y0)/(y1-y0)
    const rear=ramp(z,z0+1,z0-44)*ramp(u,1,.75)*ramp(h,-.12,.11)*ramp(h,1,.89)
    const front=ramp(z,49,97)*ramp(v,-.28,.15)*ramp(v,1.12,.84)
    const side=ramp(u,.46,.82)*ramp(u,1.14,.97)*ramp(z,z0-28,z0+18)*ramp(v,-.03,.22)*ramp(v,1.2,.83)
    if(!(rear||front||side))continue
    const smooth=ramp(u,.01,.13)
    // Broad paired rectus bellies, rounded lateral margin and shallow
    // tendinous interruptions. Avoid a hard six-pack grid or midline seam.
    const q=u+.055*(v-.6)**2
    const line=bell((q-.55)/.081)
    const cut=bell((v+.058*u-.30)/.057)+bell((v-.062*u-.61)/.057)
      +.71*bell((v+.095*u-.89)/.055)
    const rect=front*smooth*((3.6-4.45*cut)*bell((q-.27)/.245)-1.6*line)
    const groove=-1.55*front*bell(u/.092)
    const flank=side*(2.15*bell((v-.48)/.49)-.98*bell((v-.105+.24*(1-u))/.085)
      +.68*bell((v-.61-.7*(u-.82))/.10))
    const r=u-.105*h
    const erect=rear*smooth*ramp(h,.96,.44)*(
      1.67*bell((r-.184)/.121)+1.37*bell((r-.42)/.13)-1.35*bell((r-.30)/.088))
    const middle=rear*smooth*ramp(u,.96,.51)*(
      1.71*bell((h-.85+.047*u)/.085)-.65*bell((h-.748+.054*u)/.043))
    const strip=h-.37-.77*u
    const lower=rear*smooth*ramp(h,.32,.53)*ramp(h,.86,.78)*(
      1.48*bell(strip/.18)-.81*bell((strip+.185)/.086))
    // Costal margin. Blend the xiphoid and lateral tenth-rib levels
    // over the curve of the front wall. A lean contour can show the
    // bony margin even if the separate serratus slips are barely visible.
    const xiph=cage[who][13],lateral=cage[who][5]
    const span=ramp(u,.03,.97)
    const height=mix(xiph[3]-3,lateral[3]-7,span)-11*Math.sin(Math.PI*span)
    const radial=ramp(u,.04,.23)*ramp(u,1.06,.79)*ramp(z,23,72)
    const margin=radial*(3.85*bell((y-height)/19)-1.8*bell((y-height+24)/18))
    const rib=side*ramp(z,13,55)*(bell((v-.79+.12*u)/.064)+.56*bell((v-.925+.12*u)/.068))

    if(Math.abs(rect)+Math.abs(groove)+Math.abs(flank)+Math.abs(erect)+Math.abs(middle)+Math.abs(lower)+Math.abs(margin)+rib<.006)continue
    // Additional contours ride with the bind material. The coarse abdomen
    // has only about three rows between neighbouring intersections. Blend
    // across them and leave the lateral ends of the bands incomplete.
    const belly=front*smooth*bell((q-.264)/.221)
    const bands=bell((v+.061*u-.30)/.088)+bell((v-.062*u-.61)/.084)
      +.66*bell((v+.089*u-.89)/.079)
    const blocks=belly*(2.56-4.75*bands)-1.16*front*line
    const alba=-1.64*front*bell(u/.094)
    const wall=side*(1.54*bell((v-.45)/.36)-1.18*bell((v-.16+.29*(1-u))/.091)
      +.59*bell((v-.59-.80*(u-.80))/.13))
    const diagonal=(v-.52)*smooth
    map[bind[i]<0?1:0].push(i,rect,groove,flank,erect,middle,lower,blocks,alba,wall,diagonal,margin,rib)
  }
  const columns=map.map(row=>new Float32Array(row))
  fields.set(bind,columns)
  return columns
}

export function relief(context,strength=1){
  const {body,who,part,bind,offset,N}=context
  if(part!=='skin'||!(strength>0))return
  const lists=fields.get(bind)??field(context)
  const {m,ix}=body,{crest,spinous,ridge,pubis}=anatomy[who]
  const gain=.001*Math.min(1.25,strength)*(who==='woman'?.80:1)
  // Compare the chest frame with the pelvis. Rigid movement of the
  // entire body must not accentuate the abdomen. Cubic ramps leave a
  // smooth neutral zone with no memory of the preceding pose.
  const pelvis=m[0].elements,chest=m[ix.spine01].elements
  const dot=(a,b)=>pelvis[a]*chest[b]+pelvis[a+1]*chest[b+1]+pelvis[a+2]*chest[b+2]
  const flex=dot(8,4),twist=dot(0,8),lean=-dot(0,4)
  const curl=ramp(flex,.025,.65),extend=ramp(-flex,.025,.52)
  const turn=ramp(Math.abs(twist),.02,.63),tilt=ramp(Math.abs(lean),.02,.56)
  const movement=1-(1-curl)*(1-.64*extend)*(1-.83*turn)*(1-.84*tilt)
  for(let j=0;j<2;j++){
    const s=j?-1:1,side=j?'R':'L',blade='bladebone.'+side
    const point=(x,y,z)=>mm(s*x,y,z)
    // Chord shortening is a continuous drawing control, not a measure
    // of activation. Limit the gain on strongly folded or extended poses.
    function fullness(a,A,b,B,amount,end){
      const base=a.distanceTo(b)
      const length=a.applyMatrix4(m[ix[A]]).distanceTo(end??b.applyMatrix4(m[ix[B]]))
      return 1+amount*Math.tanh((1-length/base)*3)
    }
    const rib=(k)=>point(...cage[who][k].slice(2,5))
    const rect=fullness(point(12,...pubis),'root',rib(10),'spine01',.35,anchor(body,who,s,10).drawn)
    const flank=fullness(point(...crest),'root',rib(3),'v.T8',.41,anchor(body,who,s,3).drawn)
    const erect=fullness(point(34,crest[1]-30,-44),'root',point(31,...spinous[6]),'v.T6',.33)
    const mid=fullness(point(2,...spinous[2]),'v.T2',point(...ridge[4]),blade,.31)
    const low=fullness(point(2,...spinous[8]),'v.T8',point(...ridge[0]),blade,.36)
    const upper=body.O[ix['upperarm01.'+side]]
    const elbow=body.O[ix['lowerarm01.'+side]]
    const arm=elbow.clone().sub(upper).normalize()
    const reach=ramp(arm.x*chest[4]+arm.y*chest[5]+arm.z*chest[6],-.94,.60)
    const bend=-s*lean,turning=s*twist
    const fold=Math.tanh(1.65*bend-1.08*turning)
    const {lean:thin,cut}=context.build
    const exposed=ramp(thin,.5,.96)
    const arch=exposed*(.05+.40*reach+.21*extend+.19*tilt)
    const tone=cut*(.26+.70*reach)
    const abdominal=(movement+tone)*(1+.35*fold+.22*(rect-1))
    const lateral=1.38*Math.tanh(.52*curl+.32*extend+.79*tilt+.90*turn)*(.9+.39*fold)
    const back=(.44*curl+.74*extend+.47*turn+.52*tilt)*(1+.31*fold)
    const shoulder=1-(1-.65*reach)*(1-.25*movement)
    const list=lists[j]
    for(let k=0;k<list.length;k+=13){
      const i=list[k],h=list[k+1]*rect+list[k+2]+list[k+3]*flank
        +list[k+4]*erect+list[k+5]*mid+list[k+6]*low
      // A common central groove prevents a seam when the two sides
      // differ. The oblique transition changes direction in a twist.
      const extra=list[k+7]*abdominal*(1+.50*turning*list[k+10])
        +list[k+8]*(movement+tone)+list[k+9]*(lateral+.6*tone)
        +arch*((1-.47*cut)*list[k+11]+.26*list[k+12])
        +list[k+4]*back*.80+shoulder*(list[k+5]*mid+list[k+6]*low)
      const raised=gain*(3.1+1.65*tone)*Math.tanh(extra/(3.1+1.65*tone))
      const d=gain*2.9*Math.tanh(h/3.6)+raised
      if(context.detail)context.detail[i/3]+=(.51+.2*tone+.09*arch)*raised
      offset[i]+=d*N[i]
      offset[i+1]+=d*N[i+1]
      offset[i+2]+=d*N[i+2]
    }
  }
}
