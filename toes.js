// Visual corrections for the plain cast only. Coordinates are in metres.
// Preserve the shared toes channel, the contact solver and the saved pose.
import {Vector3 as V,BufferAttribute} from 'three'

const maps=new WeakMap(),nails=new WeakMap()
function ease(x,a,b){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
const bell=x=>Math.exp(-x*x)

// Register the two rest meshes once. X/Y offsets (mm) locate the nail
// beds relative to the individual pivots. Gaps (m) start at the hallux.
// These are fitted to the two source casts, not population measurements.
const templates={
  man:{size:1,x:[5.3,1.7,0,-.7,-2.1],y:[-21,-16,-11,-11,-10],gaps:[.0149,.0319,.0464,.060]},
  woman:{size:.89,x:[4,3.2,4,3.4,1.1],y:[-14,-12,-12,-11,-12],gaps:[.0138,.0283,.0414,.053]}
}
const halfWidth=[.0078,.0046,.0042,.0038,.0033]
function plan(source,chart,{body:b,who}){
  const {bind,weld,order}=chart
  const J=source.attributes.skinIndex.array,W=source.attributes.skinWeight.array
  const data=[]
  const {size,x:centres,y:centreY}=templates[who]
  for(const side of 'LR'){
    const sign=b['side'+side],foot=b.ix['foot.'+side]
    const toes=[1,2,3,4,5].map(n=>{
      const bone=b.ix['toe'+n+'-1.'+side],base=b.H[bone]
      return {bone,base,length:0,vertices:[]}
    })
    const rows=[]
    // Blend the nearest two joint positions at the web, then lock each
    // distal group to its strongest bone weight, including at UV seams.
    for(let v=0;v<weld.length;v++){
      const i=3*v
      if(weld[v]!==i||order[v]===order[v+1]||bind[i+1]>b.H[foot].y||bind[i]*sign<0||bind[i+2]<.036)continue
      let j=4*v
      for(let k=j+1;k<4*v+4;k++)if(W[k]>W[j])j=k
      const digit=toes.findIndex(t=>t.bone===J[j])
      let l=0
      const x=sign*bind[i]
      while(l<3&&x>sign*toes[l+1].base.x)l++
      const a=toes[l].base,c=toes[l+1].base
      const r=Math.min(1,Math.max(0,(bind[i]-a.x)/(c.x-a.x)))
      const z=bind[i+2]-(a.z+(c.z-a.z)*r)
      const mask=ease(z,-.076,-.006)
      if(!mask)continue
      let share=0
      for(let k=4*v;k<4*v+4;k++)if(toes.some(t=>t.bone===J[k]))share+=source.attributes.skinWeight.getComponent(v,k%4)
      const dy=bind[i+1]-(a.y+(c.y-a.y)*r)
      const roll=ease(z,-.022,-.003)*ease(z,.025,.011)*(ease(z,-.013,.016)-share)
      const row={i,l,r,z,digit,mask,dy,roll}
      rows.push(row)
      if(digit<0)continue
      const toe=toes[digit]
      row.u=sign*(bind[i]-toe.base.x)
      row.y=bind[i+1]-toe.base.y
      row.span=bind[i+2]-toe.base.z
      toe.length=Math.max(toe.length,row.span)
      toe.vertices.push(row)
    }
    if(toes.some(toe=>toe.length<=.01))continue
    for(const [index,toe] of toes.entries())for(const row of toe.vertices){
      const t=row.t=row.span/toe.length
      const centre=.001*centres[index]*ease(t,0,.84)
      row.dx=row.u-centre
      const w=size*halfWidth[index]
      row.nx=row.dx/w
      row.nz=(t-(index===0?.786:.827))/(index===0?.154:.121)
      row.dorsal=ease(row.y*1000-centreY[index],-.8,3)*ease(t,.37,.59)
    }
    for(const row of rows){
      const {mask,z,t=0}=row
      row.fair=mask*(.36+.24*ease(z,-.025,.016))*(1-.31*ease(t,.32,.71))
      row.web=size*.009*bell((z-.009)/.023)
      row.gather=ease(z,-.004,.016*size)*(1-.63*ease(z,.026*size,.050*size))
    }
    data.push({sign,foot,toes,rows})
  }
  maps.set(chart,data)
  return data
}

// Inverse edge lengths temper the pull from long triangles at the webs.
function round(P,{order,neighbours,next},rows,passes,strength){
  for(let pass=0;pass<passes;pass++){
    for(const {i,fair} of rows){
      const start=order[i/3],end=order[i/3+1]
      let x=0,y=0,d=0,sum=0
      for(let k=start;k<end;k++){
        const j=neighbours[k],a=P[j]-P[i],c=P[j+1]-P[i+1],e=P[j+2]-P[i+2]
        const w=1/Math.sqrt(.000002+a*a+c*c+e*e)
        x+=a*w;y+=c*w;d+=e*w;sum+=w
      }
      const m=strength*fair/sum
      next[i]=P[i]+m*x;next[i+1]=P[i+1]+m*y;next[i+2]=P[i+2]+m*d
    }
    for(const {i} of rows)for(let k=i;k<i+3;k++)P[k]=next[k]
  }
}

// Estimate the lowest distal patch separately for each toe. Blend its
// descent across the ball, easing into a soft maximum with the floor.
// A raised or rolled foot retains its clearance.
function settle(P,rows,toes,size,contact){
  if(contact>0){
    for(const toe of toes){
      let h=Infinity
      for(const {i,t} of toe.vertices)if(t>.54)h=Math.min(h,P[i+1])
      toe.drop=Math.min(.020,Math.max(0,h+.00091*size))
    }
    for(const {i,mask,l,r,t,digit,z} of rows){
      let delta=toes[l].drop+(toes[l+1].drop-toes[l].drop)*r
      if(digit>=0)delta+=(toes[digit].drop-delta)*ease(t,.14,.62)
      const depth=P[i+1]-delta*ease(z,-.052,.012)
      P[i+1]+=mask*contact*(.5*(depth+Math.sqrt(depth*depth+.00000024))-P[i+1])
    }
  }
  for(const {i,mask} of rows){
    const h=P[i+1]
    if(h<0)P[i+1]=h*(1-mask*ease(h,-.012,-.003))
  }
}

export function toeSkin(source,chart,figure,P,N,draw,edges){
  const data=chart?(maps.get(chart)??plan(source,chart,figure)):null
  setNails(data,draw,edges,source.attributes.position.count)
  if(!chart)return
  const {order,neighbours}=chart,b=figure.body
  const {size,gaps}=templates[figure.who]
  const p=new V(),u=new V(),v=new V(),normal=new V()
  for(const {sign,foot,toes,rows} of data){
    const up=new V(0,1,0).applyQuaternion(b.R[foot])
    const across=new V(sign,0,0).applyQuaternion(b.R[toes[0].bone])
    const top=new V(0,1,0).applyQuaternion(b.R[toes[0].bone])
    const front=new V(0,0,1).applyQuaternion(b.R[toes[0].bone])
    const lift=front.dot(up)
    const bend=ease(-lift,.018,.62),extend=ease(lift,.025,.8)
    let low=Infinity
    for(const {i,z} of rows)if(z>-.028&&z<.012)low=Math.min(low,P[i+1])
    const contact=ease(low,-.012,-.003)*ease(low,.021,.005)*ease(up.y,.34,.69)*ease(Math.abs(front.y),.35,.035)
    for(const [index,toe] of toes.entries()){
      // A second, distributed bend. Rotate height AND reach around the
      // local hinge; the broad big toe curls less than its neighbours.
      const big=index===0
      const pitch=big&&figure.who==='woman'?.155:0
      for(const {i,t,y,dx,dorsal,nx,nz} of toe.vertices){
        const pad=ease(t,.26,.68)*ease(t,1.09,.8)
        const tip=ease(t,.38,.76)
        const arc=toe.length*Math.max(0,t-(big?.53:.40))
        const angle=((big?.26:.50-.028*index)*bend+.085*extend+pitch)*tip
        const dy=y+size*(big?.016:.009)
        const sin=Math.sin(angle),cos=Math.cos(angle)
        const height=dy*(cos-1)-arc*sin
        const long=arc*(cos-1)+dy*sin
        const spread=(index===4?.00067:0)*ease(t,.25,.74)+dx*pad*(.024+.028*contact+.105*ease(t,.66,.89))
        const crown=dorsal*size*(.00055*bell(nx*.8)*bell(nz*.8)+.0009*bell((t-.51)/.14))
        const pulp=size*ease(t,.55,.87)*ease(t,1.07,.92)*.0016
        const delta=size*(big?.0020:.00135)*pad*ease(-dy,.001,.006)
        p.fromArray(P,i).addScaledVector(across,spread)
          .addScaledVector(top,height-delta+crown+pulp*(2*dorsal-1)*.62).addScaledVector(front,long+.0004*ease(t,.72,1)).toArray(P,i)
      }
    }
    for(const {i,web} of rows){
      p.fromArray(P,i).addScaledVector(front,web).toArray(P,i)
    }
    // Spread the original skin-weight transition through the crease
    // instead of letting two sides of the same web fold across each other.
    if(bend>0)for(const {i,dy,z,roll} of rows){
      p.set(0,dy,z)
      u.copy(p).applyQuaternion(b.R[toes[0].bone]).sub(p.applyQuaternion(b.R[foot]))
      p.fromArray(P,i).addScaledVector(u,.8*bend*roll).toArray(P,i)
    }
    round(P,chart,rows,3,1)
    // Compress air gaps while maintaining vertex order across the entire
    // forefoot. Each valley gets narrower towards the outside of the foot.
    const origin=b.O[toes[0].bone]
    for(const {i,gather:amount} of rows){
      if(amount===0)continue
      const x=p.fromArray(P,i).sub(origin).dot(across)
      let delta=0
      for(let j=0;j<4;j++){
        const d=x-gaps[j],width=size*(j===0?.0073:.0054)
        delta-=.78*d*bell(d/width)
      }
      p.fromArray(P,i).addScaledVector(across,delta*amount).toArray(P,i)
    }
    round(P,chart,rows,2,.78)
    settle(P,rows,toes,size,contact)
    for(const {i,mask} of rows){
      p.fromArray(P,i)
      normal.set(0,0,0)
      for(let k=order[i/3];k<order[i/3+1];k+=2){
        u.fromArray(P,neighbours[k]).sub(p)
        v.fromArray(P,neighbours[k+1]).sub(p)
        normal.add(u.cross(v))
      }
      if(normal.lengthSq()>1e-20)
        p.fromArray(N,i).lerp(normal.normalize(),mask).normalize().toArray(N,i)
    }
  }
}

// A continuous dorsal chart in the rest skin. The outline follows each
// moving toe, independent of view or zoom, and fades below a few pixels.
function setNails(data,draw,edges,n){
  if(nails.get(draw)===data)return
  nails.set(draw,data)
  let attr=draw.getAttribute('toeNail')
  if(!attr){
    attr=new BufferAttribute(new Int8Array(3*draw.attributes.position.count),3,true)
    draw.setAttribute('toeNail',attr)
  }
  const a=attr.array
  a.fill(0)
  if(data){
    const pack=x=>Math.round(Math.max(-1,Math.min(1,x/5))*127)
    for(const {toes} of data)for(const toe of toes)for(const {i,nx,nz,dorsal} of toe.vertices){
      a[i]=pack(nx);a[i+1]=pack(nz);a[i+2]=Math.round(dorsal*127)
    }
    for(let k=0,v=3*n;k<edges.length;k+=2,v+=3){
      for(let j=0;j<3;j++)a[v+j]=Math.round(.5*(a[edges[k]+j]+a[edges[k+1]+j]))
    }
  }
  attr.needsUpdate=true
}

export function shadeNails(shader){
  shader.vertexShader='attribute vec3 toeNail; varying vec3 vToe; varying float vAboveFloor;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\n vToe=toeNail; vAboveFloor=dot(abs(toeNail.xy),vec2(1.))>.001?position.y:.015;')
  shader.fragmentShader='varying vec3 vToe; varying float vAboveFloor;\n'+shader.fragmentShader.replace(
    '#include <lights_fragment_end>',`#include <lights_fragment_end>
    {
      float ground=1.-.42*(1.-smoothstep(.0,.007,vAboveFloor))*smoothstep(-.008,-.003,vAboveFloor);
      reflectedLight.indirectDiffuse*=ground;
      reflectedLight.directDiffuse*=ground;
      vec2 q=vToe.xy*5.;
      float aa=max(.075,length(fwidth(q)));
      if(vToe.z>.12){
        q.y+=.16*q.x*q.x;
        q.x*=1.-.085*q.y;
        float d=pow(dot(abs(q),q*q),.33333);
        float mask=smoothstep(.12,.65,vToe.z)*(1.-smoothstep(.35,1.1,aa));
        float plate=1.-smoothstep(.82-aa*.5,.98+aa*.5,d);
        float fold=(1.-smoothstep(.01,.19+.5*aa,abs(d-1.)))*(1.-smoothstep(.4,.98,q.y));
        float lip=smoothstep(.61,.88,q.y);
        float tint=1.+mask*(plate*(.086+.085*lip)-.138*fold);
        reflectedLight.directDiffuse*=tint;
        reflectedLight.indirectDiffuse*=tint;
      }
    }`)
}
