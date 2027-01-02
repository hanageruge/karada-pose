// Neck guides for the two pose-bones/1 rigs, in metres. The sites below
// are model landmarks, not measurements or an estimate of muscle force.
// SCM: https://www.ncbi.nlm.nih.gov/books/NBK532881/
// Scalene levels follow https://anatomy.ttuhscep.edu/schemes/larynx_tables.html
// (descriptions vary for the posterior and middle scalene).
import {Vector3 as V} from 'three'
import {cagePoint} from './breath.js'

export const catalog={
  scmS:['胸鎖乳突筋 胸骨頭','SCM · sternal',0xff7644],
  scmC:['胸鎖乳突筋 鎖骨頭','SCM · clavicular',0xf9ae3e],
  scalA:['前斜角筋','Anterior scalene',0x16b7a4],
  scalM:['中斜角筋','Middle scalene',0x258fc2],
  scalP:['後斜角筋','Posterior scalene',0x6765b9]
}

// Local samples on the bind skeleton (mm). The cage entries carry their
// left and right vertex IDs and the weight of the corresponding thoracic
// vertebra. Fall back to the rig when a bone mesh isn't on the scene.
const sites={
  woman:{
    sternum:[[3.72,389.32,56.66,49138,49179],[16.35,386.99,59.95,49228,49339]],
    collar:[[26.93,392.19,59.07],[44.96,394.63,59.5]],
    skull:[[46.39,543.3,36.98],[45.86,545.59,26.49],[44.5,558.78,5.15]],
    ribA:[[63.99,394.45,37.11,36789,37227,211],[61.53,389.81,45.78,37066,37288,194]],
    ribM:[[63.11,397.87,32.32,37175,37610,222],[57.55,407.8,15.05,37075,37510,247]],
    ribP:[[84.43,374.77,22.97,37817,38309,201],[78.31,382.73,10.99,37946,38436,225]],
    // Anterior tubercles C3–6, posterior C2–7, posterior edge C5–7.
    scalA:[[17,514.6,27.4],[17.4,497,27.1],[17.6,477.5,26.5],[17.6,457.5,23.8]],
    scalM:[[18.2,527.9,24],[20.5,510.7,21.4],[21.1,492.9,21],[21.3,474.3,20],[21.3,455.1,17.1],[19.8,439.3,12.6]],
    scalP:[[19.8,475.8,19.1],[19.8,456.7,16.4],[15.2,442.4,.7]]
  },
  man:{
    sternum:[[4.29,500.4,53.09,49138,49179],[18.81,497.99,56.48,49228,49339]],
    collar:[[29.61,502.26,55.11],[48.77,502.82,55.21]],
    skull:[[48.46,647.79,29.66],[47.89,650.39,16.66],[46.48,665.33,-9.79]],
    ribA:[[73.16,505.67,30.62,36789,37227,197],[70.2,500.91,39.12,37066,37288,178]],
    ribM:[[72.22,509.13,25.98,37175,37610,208],[66.07,519.04,8.94,37075,37510,240]],
    ribP:[[97.11,485.31,14.83,37817,38309,190],[90,493.6,3,37946,38436,215]],
    scalA:[[18.2,620.3,20.7],[18.7,603.5,21.6],[18.9,585.2,21.9],[18.9,566.6,19.5]],
    scalM:[[19.5,633.3,15.8],[22,616.6,14.5],[22.5,599.7,15.3],[22.8,582.2,15],[22.8,564.3,12.3],[21.1,549.4,7.4]],
    scalP:[[21.1,583.6,14],[21.1,565.8,11.5],[15,553.4,-3.6]]
  }
}

const ids=Object.keys(catalog)
const layers={
  man:[[.4,.14,.32,0,.06,.08],[.12,.24,.28,0,.32,.04],[0,.19,.18,.1,.53,0]],
  woman:[[.44,.12,.22,0,.02,.20],[.20,.35,.24,0,.12,.09],[.04,.31,.22,.09,.34,0]]
}
function ease(a,b,x){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

// Use the same curved paths for the drawing and the surface. A quartic
// gives a continuous tangent without switching contact points on rotation.
function curve(a,b,c,d,e,count) {
  const path=[a]
  for(let i=1;i<count;i++){
    const t=i/count,s=1-t
    path.push(new V().addScaledVector(a,s**4).addScaledVector(b,4*s**3*t)
      .addScaledVector(c,6*s*s*t*t).addScaledVector(d,4*s*t**3).addScaledVector(e,t**4))
  }
  path.push(e)
  return path
}

function paths(body,who,side,keys,centreOnly=false) {
  const data=sites[who],sign=side==='L'?1:-1,male=who==='man'
  const mat=name=>body.m[body.ix[name]]
  const local=([x,y,z])=>new V(sign*x*.001,y*.001,z*.001)
  const at=(site,name)=>local(site).applyMatrix4(mat(name))
  // Fractional carriage sampled along this model's superficial neck.
  // Blend continuously from the chest through the neck to the skull,
  // limiting the loss of clearance when flexion and rotation combine.
  const frame=['spine01','neck01','neck02','neck03','head','clavicle.'+side]
  function carry(site,k) {
    const p=local(site),out=new V(),q=new V(),w=layers[who][k]
    for(let i=0;i<w.length;i++)if(w[i])out.addScaledVector(q.copy(p).applyMatrix4(mat(frame[i])),w[i])
    return out
  }
  function anchor(site,rib=0){
    const p=cagePoint(body,site[sign===1?3:4])
    if(p)return p
    const chest=at(site,'spine01')
    return rib?chest.lerp(at(site,'v.T'+rib),site[5]/255):chest
  }
  const models=[]
  for(const id of keys){
    if(!Object.hasOwn(catalog,id))continue
    const fibres=[]
    if(id==='scmS'||id==='scmC'){
      const sternal=id==='scmS'
      const [a,b]=sternal?data.sternum.map(p=>anchor(p)):data.collar.map(p=>at(p,'collarbone.'+side))
      const c=at(data.skull[sternal?0:1],'head'),d=at(data.skull[sternal?1:2],'head')
      // As the chin descends, the anterior fibres pass behind the angle
      // of the mandible. Keep the ends fixed and ease the bend in early.
      const chin=new V(0,0,1).transformDirection(mat('head'))
      const bend=ease(.52,.88,-chin.dot(new V(0,1,0).transformDirection(mat('spine01'))))
      const tuck=new V(0,-.36,-1).transformDirection(mat('spine01'))
      // Two distinct lower heads meet in one broad superficial belly.
      // Control points travel with the lower, mid and upper cervical chain.
      for(let i=centreOnly?3:0;i<=(centreOnly?3:6);i++){
        const t=i/6,u=(sternal?0:1)+t
        const lower=carry([sternal?17+15*t:34+12*t,male?538:427,sternal?54-6*t:48-11*t],0)
        const mid=carry([male?34+8*u:30+6*u,male?576:465,(male?58:50)-12*u],1)
        const upper=carry([male?46+2*u:41-2*u,male?612:504,(male?48:43)-16*u],2)
        const depth=.013*bend*ease(1.5,0,u)
        mid.addScaledVector(tuck,depth)
        upper.addScaledVector(tuck,depth)
        fibres.push(curve(a.clone().lerp(b,t),lower,mid,upper,c.clone().lerp(d,t),centreOnly?9:16))
      }
    } else {
      const front=id==='scalA',back=id==='scalP'
      const rows=data[id],rib=back?2:1
      const [a,b]=data['rib'+id.at(-1)].map(site=>anchor(site,rib))
      const n=front?8:6
      for(let i=centreOnly?n>>1:0;i<(centreOnly?(n>>1)+1:n);i++){
        const k=Math.floor(i*rows.length/n),level=k+(front?3:back?5:2)
        const p=at(rows[k],'v.C'+level),q=a.clone().lerp(b,i/(n-1))
        // The posterior bundle passes around the first rib. Shorter
        // slips share its curvature, not a single cervical attachment.
        const arch=new V(sign*(back?.009:front?-.004:.002),back?.004:.001,front?.002:back?-.006:-.003)
        const m=mat('v.C'+Math.min(7,level+1)),size=arch.length()
        arch.transformDirection(m).multiplyScalar(size)
        const handle=(t,w)=>p.clone().lerp(q,t).addScaledVector(arch,w)
        const first=handle(.25,.8),last=handle(.75,1)
        if(front){
          // Leave the anterior tubercle before passing deep to SCM.
          const outward=new V(sign,0,0).transformDirection(m)
          first.addScaledVector(outward,.008)
          last.addScaledVector(outward,-.003)
        }
        fibres.push(curve(p,first,handle(.5,1.4),last,q,centreOnly?7:12))
      }
    }
    models.push({id,side,fibres})
  }
  return models
}

export function guides(body,who,side,keys){
  return keys.some(id=>Object.hasOwn(catalog,id))?paths(body,who,side,keys):[]
}

// Only neck skin is eligible. Mask in bind space so a palm or chin in
// contact cannot inherit a neck furrow. Fade out under the jaw.
const charts=new WeakMap()
function chart(bind,who){
  const lower=sites[who].sternum[0][1]*.001,upper=sites[who].skull[0][1]*.001
  const list=[]
  for(let i=0;i<bind.length;i+=3){
    const y=bind[i+1]
    if(y<lower-.009||y>upper-.017)continue
    const x=Math.abs(bind[i]),z=bind[i+2]
    const w=ease(lower-.009,lower+.018,y)*ease(upper-.017,upper-.046,y)
      *ease(.104,.061,x)*ease(.001,.012,x)*ease(-.035,.001,z)*ease(.097,.069,z)
    if(w>.001)list.push(i,w)
  }
  const verts=new Float32Array(list)
  charts.set(bind,verts)
  return verts
}

// Illustrative Gaussian widths and amplitudes, in mm. The scalenes lie
// deep to SCM, so only a weak broad contour reaches the lateral neck.
const settings={
  scmS:[8.9,2.86,.16,.79],scmC:[10.6,1.96,.18,.74],
  scalA:[10,.37,.21,.65],scalM:[12,.69,.18,.71],scalP:[13,.44,.18,.61]
}

export function relief(context,strength=1){
  const {body,who,part,bind,P,N,offset}=context
  if(part!=='skin'||!(strength>0))return
  const list=charts.get(bind)??chart(bind,who)
  if(!list.length)return
  const gain=Math.min(1.25,strength)*(who==='woman'?.87:1)
  // Relative turn is visible even when mastoid-to-sternum length changes
  // very little. A turn to one side favours the opposite SCM visually.
  const forward=new V(0,0,1).transformDirection(body.m[body.ix.head])
  const rightToLeft=new V(1,0,0).transformDirection(body.m[body.ix.spine01])
  const turn=forward.dot(rightToLeft)
  const tilt=new V(0,1,0).transformDirection(body.m[body.ix.head]).dot(rightToLeft)
  const pitch=forward.dot(new V(0,1,0).transformDirection(body.m[body.ix.spine01]))
  // In the chest frame, a turn and an opposite tilt favour the same
  // SCM. Blend the two cues without doubling the rise in compound poses.
  // No history or time dependence: returning to neutral restores the skin.
  function prominence(sign){
    const rotation=ease(.025,.91,-sign*turn),bend=ease(.025,.72,sign*tilt)
    const nod=.21*ease(.08,.81,Math.abs(pitch))
    return 1-(1-rotation)*(1-bend)*(1-nod)
  }
  const load={L:prominence(1),R:prominence(-1)}
  const field=new Float32Array(list.length>>1)
  const ridge=load.L||load.R?new Float32Array(field.length):null
  const joint=(id,dz)=>{
    const i=body.ix[id]
    return body.H[i].clone().add(new V(0,0,dz)).applyMatrix4(body.m[i])
  }
  const start=joint('v.C7',-.005),axis=joint('v.C2',-.011).sub(start)
  const length2=axis.lengthSq()||1,across=new V(),tangent=new V(),out=new V(),point=new V()
  for(const side of ['L','R'])for(const {id,fibres} of paths(body,who,side,ids,true)){
    const row=fibres[0],scm=id.startsWith('scm')
    const [width,height,enter,leave]=settings[id]
    const span=row[0].distanceTo(row.at(-1))
    const relaxed=scm?(id==='scmS'?.16:.164):id==='scalA'?.098:id==='scalM'?.081:.101
    // Drive the prominence by actual end-to-end shortening, not by a
    // global head angle. Lateral bending and rotation affect each side.
    const compression=Math.tanh(5*(1-span/relaxed))
    const sigma=.001*width*(1+.105*compression)*(who==='woman'?.92:1)
    const along=scm?.016:.014
    const direction=scm?1+(side==='L'?-1:1)*turn*.62:1
    const amount=height*(1+.37*compression)*direction/(2.50663*along)
    const rise=scm?load[side]*(id==='scmS'?1.96:1.58)/(2.50663*along):0
    for(let k=1;k<row.length;k++){
      const t=(k-.5)/(row.length-1)
      const taper=ease(0,enter,t)*ease(1,leave,t)
      const a=row[k-1],b=row[k]
      point.copy(a).lerp(b,.5)
      tangent.subVectors(b,a)
      const length=tangent.length()
      const h=amount*taper*length
      // Round the belly between the tendinous ends. Its crest is
      // narrower than the base and merges before the angle of the jaw.
      const belly=rise*length*ease(.04,.27,t)*ease(.935,.69,t)
      tangent.normalize()
      out.subVectors(point,start)
      out.addScaledVector(axis,-out.dot(axis)/length2)
      across.crossVectors(tangent,out)
      if(across.lengthSq()<1e-8)continue
      across.normalize()
      out.crossVectors(across,tangent)
      tangent.divideScalar(along)
      across.divideScalar(sigma)
      for(let j=0;j<list.length;j+=2){
        const i=list[j],x=P[i]-point.x,y=P[i+1]-point.y,z=P[i+2]-point.z
        if(x*x+y*y+z*z>.0064)continue
        const u=x*across.x+y*across.y+z*across.z,v=x*tangent.x+y*tangent.y+z*tangent.z
        const r=u*u+v*v
        if(r>18)continue
        const d=x*out.x+y*out.y+z*out.z
        const facing=N[i]*out.x+N[i+1]*out.y+N[i+2]*out.z
        const mask=ease(-.026,-.002,d)*ease(.063,.029,d)*ease(.06,.65,facing)
        field[j>>1]+=h*mask*Math.exp(-.5*r)*(1-(scm?.68:.41)*u*u)
        if(belly&&mask){
          const q=1.14*u*u
          ridge[j>>1]+=belly*mask*Math.exp(-.5*(q+v*v))*(1-.69*q)
        }
      }
    }
  }
  for(let j=0;j<list.length;j+=2){
    const i=list[j],w=gain*list[j+1]
    const extra=ridge ? .00184*w*Math.tanh(ridge[j>>1]/1.84) : 0
    const h=.0037*gain*list[j+1]*Math.tanh(field[j>>1]/3.7)+extra
    if(context.detail)context.detail[i/3]+=.81*extra
    offset[i]+=N[i]*h
    offset[i+1]+=N[i+1]*h
    offset[i+2]+=N[i+2]*h
  }
}
