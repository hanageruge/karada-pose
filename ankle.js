// A material chart at the ankle. x increases towards the little toe,
// y is height above the ankle pivot and z points towards the toes (mm).
// Work on the plain cast after the toe pads have settled.
import {Vector3 as V, BufferAttribute, DynamicDrawUsage} from 'three'

const charts=new WeakMap()
const clamp=x=>Math.max(0,Math.min(1,x))
function ease(x,a,b){
  const u=clamp((x-a)/(b-a))
  return u*u*(3-2*u)
}
const bell=x=>Math.exp(-x*x)
function plan(chart,source,figure,edges){
  const {bind,weld,order}=chart,b=figure.body
  const small=figure.who==='woman',size=small?.85:1
  const {skinIndex,skinWeight}=source.attributes
  const sides=[],lookup=new Set()
  for(const side of 'LR'){
    const sign=b['side'+side],id=name=>b.ix[name+'.'+side]
    const ankle=id('foot'),shin=id('lowerleg01'),heel=id('heel'),toe=id('toe2-1')
    const H=b.H[ankle],rows=[]
    for(let v=0;v<weld.length;v++){
      const i=3*v
      if(weld[v]!==i||order[v]===order[v+1]||bind[i]*sign<0)continue
      const y=(bind[i+1]-H.y)*1000/size
      const z=(bind[i+2]-H.z)*1000/size
      if(y>199||z>150||y< -100)continue
      const x=(bind[i]-H.x)*sign*1000/size
      if(Math.abs(x)>90||z< -118)continue
      const sideX=x-(small?4:3)+Math.max(0,y)*.055
      const mask=ease(y,156,94)*ease(y,-69,-45)*ease(z,120,85)
      // A curved strip passing from the anterior shin over the ankle.
      const s=.81*z-.50*y
      const dorsal=ease(z,12,32)*ease(y,-60,-24)*ease(s,-33,2)*ease(s,121,94)
      const back=ease(-z,small?7:13,small?31:41)
      // The lateral malleolus sits lower and farther back. Each base
      // mesh has a different ankle pivot relative to the skin.
      const outer=sideX>0
      const fy=small?-5:2, fz=small?1:-8
      const sy=y-fy-(outer?0:11)
      const sz=z-fz-(outer?0:13)+.13*sy
      const sideMask=ease(Math.abs(sideX),9,22)
      const bone=sideMask*bell(sy/20)*bell(sz/18)
      const lip=sideMask*bell((sy+17)/11)*bell(sz/20)
      const hollow=sideMask*bell((sz+19)/12)*bell((sy+1)/23)
      const above=sideMask*bell((sy-23)/26)*bell(sz/32)
      const cord=sideX+(small?0:1)
      const width=9+6*ease(y,26,-28)+11*ease(y,49,134)
      const span=back*ease(y,139,67)*ease(y,-48,-15)
      const tendon=span*bell(cord/width)
      const bank=span*bell((Math.abs(cord)-width-3)/8)
      const cap=back*bell((y+35)/21)*bell(cord/25)
      // Replace part of the authored heel weight with a continuous
      // transition from calf to heel in plantar flexion.
      let shank=0
      for(let k=0;k<4;k++){
        const j=skinIndex.getComponent(v,k)
        if(j===shin||j===id('lowerleg02'))shank+=skinWeight.getComponent(v,k)
      }
      const roll=(ease(y,76,-45)-(1-shank))*back*ease(y,-55,-28)*ease(y,121,67)
      const path=x-(small?2:0)
      const root=bell((path+6+.24*(s-12))/8)*ease(s,82,50)
      const hallux=bell((path+1+.22*(s-18))/7)*ease(s,-8,25)
      const fan=bell((path-10-.10*(s-24))/14)*ease(s,0,34)
      const row={i,free:0,x:path,y,z,mask,roll,bone,lip,hollow,above,outer,tendon,bank,cap,
        fair:mask*(.27+.2*back+.1*sideMask),crest:dorsal*(1.7*root+1.05*hallux+.81*fan)}
      rows.push(row)
      lookup.add(i)
    }
    sides.push({sign,ankle,shin,heel,toe,rows})
  }
  const splits=[]
  for(let k=0,j=4*weld.length;k<edges.length;k+=2,j+=4){
    const a=edges[k],c=edges[k+1]
    if(lookup.has(a)||lookup.has(c))splits.push({j,a:4*a/3,c:4*c/3})
  }
  const data={sides,size,splits}
  charts.set(chart,data)
  return data
}
function round(rows,chart,P,amount){
  const {order,neighbours,next}=chart
  for(let pass=0;pass<3;pass++){
    for(const {i,fair,free} of rows){
      let x=0,y=0,z=0,total=0
      for(let j=order[i/3];j<order[i/3+1];j++){
        const n=neighbours[j],a=P[n]-P[i],b=P[n+1]-P[i+1],c=P[n+2]-P[i+2]
        const w=1/Math.sqrt(.00002+a*a+b*b+c*c)
        x+=w*a;y+=w*b;z+=w*c;total+=w
      }
      const r=amount*fair*free/total
      next[i]=P[i]+x*r;next[i+1]=P[i+1]+y*r;next[i+2]=P[i+2]+z*r
    }
    for(const {i} of rows)for(let k=i;k<i+3;k++)P[k]=next[k]
  }
}
export function ankleSkin(source,chart,figure,P,N,draw,edges){
  let attr=draw.getAttribute('instep')
  if(!attr){
    attr=new BufferAttribute(new Int16Array(draw.attributes.position.count*4),4,true)
    attr.setUsage(DynamicDrawUsage)
    draw.setAttribute('instep',attr)
  }
  const uv=attr.array
  attr.needsUpdate=true
  if(!chart){uv.fill(0);return}
  const b=figure.body,{order,neighbours,bind}=chart
  const {sides,size,splits}=charts.get(chart)??plan(chart,source,figure,edges)
  const p=new V(),q=new V(),u=new V(),v=new V(),normal=new V()
  const tone=.65+.65*chart.ankleLean
  for(const {sign,ankle,shin,heel,toe,rows} of sides){
    const up=new V(0,1,0).applyQuaternion(b.R[shin])
    const out=new V(sign,0,0).applyQuaternion(b.R[shin])
    const forward=new V(0,0,1).applyQuaternion(b.R[ankle])
    const tip=new V(0,0,1).applyQuaternion(b.R[toe])
    const sole=new V(0,1,0).applyQuaternion(b.R[ankle])
    const pitch=forward.dot(up)
    const point=ease(-pitch,.025,.65),flex=ease(pitch,.006,.28)
    const toes=ease(tip.dot(sole),.03,.43)
    const tilt=out.dot(sole)
    // A low forefoot and a lifted heel suggest a supported heel rise.
    // Do not use the same tension for a pointed foot in the air.
    const load=ease(b.O[toe].y,.10,.047)*ease(b.O[heel].y,.042,.099)
    const pull=.34+.66*flex+.30*toes+.08*point
    const taut=.31+.47*flex+.71*load+.14*point
    for(const row of rows){
      const {i,roll}=row
      row.free=ease(P[i+1],.006,.026)
      p.fromArray(bind,i)
      q.copy(p).applyMatrix4(b.m[heel]).sub(p.applyMatrix4(b.m[shin]))
      p.fromArray(P,i).addScaledVector(q,.72*roll*point*row.free).toArray(P,i)
    }
    round(rows,chart,P,.45+.40*point)
    for(const {i,x,y,z,mask,free,outer,bone,lip,hollow,above,tendon,bank,cap,crest} of rows){
      const lean=tilt*(outer?1:-1)
      const prominence=(outer?5.7:5.1)*bone-.95*lip-1.9*hollow-.68*above
      const relief=(2.36+2.13*taut)*tendon-(2.56+1.47*taut)*bank+1.87*cap
      const delta=prominence*(1+.62*lean)+relief+crest*pull*1.26
      normal.fromArray(N,i)
      p.fromArray(P,i).addScaledVector(normal,.001*size*free*mask*tone*delta).toArray(P,i)
      // Normalized short4: material location and signed tension.
      // The sign selects the left or right shin in the fragment shader.
      const j=4*i/3
      const tension=.59+.52*taut+(pull-.59-.52*taut)*ease(z,13,37)
      uv[j]=Math.round(x*140)
      uv[j+1]=Math.round(y*140)
      uv[j+2]=Math.round(z*140)
      uv[j+3]=Math.round(sign*16000*tone*free*tension*ease(y,151,93)*ease(z,124,99))
    }
    round(rows,chart,P,.37)
    for(const {i,mask,free} of rows){
      p.fromArray(P,i)
      normal.set(0,0,0)
      for(let j=order[i/3];j<order[i/3+1];j+=2){
        u.fromArray(P,neighbours[j]).sub(p)
        v.fromArray(P,neighbours[j+1]).sub(p)
        normal.add(u.cross(v))
      }
      if(normal.lengthSq()>1e-20)
        p.fromArray(N,i).lerp(normal.normalize(),mask*free).normalize().toArray(N,i)
    }
  }
  for(const {j,a,c} of splits)for(let k=0;k<4;k++)uv[j+k]=(uv[a+k]+uv[c+k])*.5
}

export function shadeInstep(shader){
  shader.vertexShader='attribute vec4 instep; varying vec4 vInstep;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\n vInstep=instep;')
  shader.fragmentShader=`varying vec4 vInstep;
  uniform bool smallFoot;
  uniform mat3 shinL,shinR;
  float ridge(float x, float w){return exp(-x*x/(w*w));}
  vec2 footShape(vec3 p, out vec3 slope){
    float x=p.x,y=p.y,z=p.z;
    float s=.81*z-.50*y;
    float tendon=0.,crease=0.;
    float dorsal=smoothstep(11.,32.,z)*smoothstep(-56.,-22.,y)*smoothstep(-37.,1.,s)*(1.-smoothstep(95.,120.,s));
    if(dorsal>0.){
      float a=ridge(x+6.+.24*(s-12.),5.7)*(1.-smoothstep(47.,81.,s));
      float b=ridge(x+1.+.22*(s-18.),3.9)*smoothstep(-5.,35.,s);
      float t=smoothstep(25.,117.,s);
      float f=ridge(x-7.+10.*t,3.15)+.85*ridge(x-10.-4.*t,3.1)
        +.68*ridge(x-13.-14.*t,3.2)+.46*ridge(x-16.-25.*t,3.5);
      float fan=f*smoothstep(26.,66.,s);
      tendon=dorsal*(1.12*a+.93*b+.64*fan);
      crease=dorsal*max(0.,.16*ridge(x+2.,21.)*ridge(s-28.,28.)+.13*ridge(x-6.,28.)*ridge(s-79.,31.)-.12*(a+b+fan));
    }
    float d=x-(smallFoot?2.:3.)+.055*max(0.,y);
    float outer=step(0.,d);
    float h=y+(smallFoot?5.:-2.)-11.*(1.-outer);
    float l=z+(smallFoot?-1.:8.)-13.*(1.-outer)+.13*h;
    float side=smoothstep(10.,23.,abs(d));
    float bone=ridge(h,15.)*ridge(l,13.);
    float dip=ridge(h+14.,9.)*ridge(l-4.,16.);
    float pocket=ridge(h+2.,19.)*ridge(l+18.,10.);
    // Differentiate the height fields in the shin frame. Screen-space
    // differences would break along triangle edges when the heel folds.
    float dh=2.*side*(-2.72*bone*h/225.+.65*dip*(h+14.)/81.+.73*pocket*(h+2.)/361.);
    float dl=2.*side*(-2.72*bone*l/169.+.65*dip*(l-4.)/256.+.73*pocket*(l+18.)/100.);
    slope=vec3(0.,dh+.13*dl,dl);
    crease+=side*(.14*dip+.135*pocket);
    float back=smoothstep(11.,smallFoot?29.:41.,-z)*smoothstep(-51.,-13.,y)*(1.-smoothstep(57.,133.,y));
    float width=8.+5.5*(1.-smoothstep(-28.,26.,y))+9.*smoothstep(47.,119.,y);
    float cord=d+(smallFoot?0.:1.);
    float channel=ridge(abs(cord)-width-3.,7.);
    slope.x=2.*back*(-2.10*ridge(cord,width)*cord/(width*width)
      +.88*channel*sign(cord)*(abs(cord)-width-3.)/49.);
    crease+=back*.17*channel;
    return vec2(tendon,crease);
  }
  `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    float ankleShade=0.;
    {
      vec3 coord=vInstep.xyz*(32767./140.);
      float activity=abs(vInstep.w)*(32767./16000.);
      vec2 relief=vec2(0.);
      vec3 localSlope=vec3(0.);
      if(activity>0.)relief=footShape(coord,localSlope);
      float height=.001*activity*relief.x;
      float fade=1.-smoothstep(1.6,5.9,max(length(dFdx(coord)),length(dFdy(coord))));
      vec3 dx=-dFdx(vViewPosition),dy=-dFdy(vViewPosition);
      vec3 tx=cross(dy,normal),ty=cross(normal,dx);
      float det=dot(dx,tx);
      vec3 slope=tx*dFdx(height)+ty*dFdy(height);
      float facing=smoothstep(.06,.48,abs(dot(normal,normalize(vViewPosition))));
      vec3 grad=sign(det)*slope/max(1.e-12,sqrt(det*det+3.5*dot(slope,slope)));
      localSlope.x*=sign(vInstep.w);
      vec3 g=mat3(viewMatrix)*(vInstep.w>0.?shinL:shinR)*localSlope;
      grad+=activity*(g-normal*dot(g,normal));
      normal=normalize(normal-fade*facing*grad);
      ankleShade=min(.27,fade*facing*activity*relief.y);
    }`).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    reflectedLight.indirectDiffuse*=1.-ankleShade;
    reflectedLight.directDiffuse*=1.-.76*ankleShade;`)
}
