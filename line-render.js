// One instanced quad per span. Join neighbouring edges along their projected
// bisector. Cap the join at sharp bends (especially under the fingers). No browser-dependent WebGL line width.
import * as T from 'three'
import {routes,paths,arcLength,members} from './pathways.js'
import {modelDepth} from './model-finish.js'

const cervical=new Set(members('neck'))
const vertexShader=`
attribute vec3 startPoint, endPoint, prevPoint, nextPoint;
attribute vec4 pigment;
attribute vec2 station;
attribute vec4 widths;
uniform vec2 viewport;
uniform float scale;
varying vec3 ink;
varying float across, radius, alpha, neck;
void main(){
  vec4 a=projectionMatrix*modelViewMatrix*vec4(startPoint,1.);
  vec4 b=projectionMatrix*modelViewMatrix*vec4(endPoint,1.);
  if(min(a.w,b.w)<0.001){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec2 axis=.5*viewport*(b.xy/b.w-a.xy/a.w);
  float t=position.x;
  vec4 clip=mix(a,b,t);
  vec4 other=projectionMatrix*modelViewMatrix*vec4(mix(prevPoint,nextPoint,t),1.);
  vec2 neighbour=.5*(2.*t-1.)*viewport*(other.xy/max(.001,other.w)-clip.xy/clip.w);
  vec2 dir=length(axis)>.0001?normalize(axis):vec2(1.,0.);
  vec2 adj=length(neighbour)>.0001?normalize(neighbour):dir;
  vec2 bisector=dot(dir,adj)<-.97?dir:normalize(adj+dir);
  radius=max(widths.z*scale,mix(widths.x,widths.y,t)*projectionMatrix[1][1]*.5*viewport.y/clip.w);
  across=position.y*(radius+.55);
  clip.xy+=2.*clip.w*vec2(-bisector.y,bisector.x)*across/(max(.68,dot(bisector,dir))*viewport);
  gl_Position=clip;
  float s=mix(station.x,station.y,t);
  float dye=.70+.30*pow(max(0.,sin(s*3.14159265)),.6);
  float tip=.38*max(0.,1.-7.*min(s,1.-s));
  neck=pigment.w;
  ink=pigment.rgb*dye+tip*vec3(1.,.78,.65);
  alpha=widths.w;
}`
const fragmentShader=`
uniform vec2 viewport, clipPlanes;
uniform sampler2D surfaceDepth;
uniform bool hasDepth, bone;
varying vec3 ink;
varying float across, radius, alpha, neck;
void main(){
  float r=radius, d=abs(across);
  if(d>r+.45)discard;
  float fade=1.;
  if(hasDepth){
    float z=texture2D(surfaceDepth,gl_FragCoord.xy/viewport).r;
    float diff=clipPlanes.x/(1.-clipPlanes.y*gl_FragCoord.z)-clipPlanes.x/(1.-clipPlanes.y*z);
    fade=bone?1.-.87*smoothstep(.001,.027,diff):.94-.83*smoothstep(.053,.165,diff);
    // The face is close to the upper end of the neck. Fade out behind
    // the cheek and jaw before reaching the far side of the cranium.
    if(neck>.5&&!bone)fade*=1.-smoothstep(.019,.068,diff);
    if(fade<.005)discard;
  }
  float rim=smoothstep(max(0.,r-1.1),r+.4,d);
  float y=across/r;
  float light=sqrt(max(0.,1.-y*y));
  float grain=.038*sin(y*41.)*smoothstep(4.,14.,r);
  vec3 colour=ink*(.4+.56*light+grain)+vec3(.073,.045,.024)*pow(light,7.);
  colour=mix(colour,vec3(.055,.022,.018),.32*rim);
  gl_FragColor=vec4(colour,fade*alpha*(1.-smoothstep(r-.55,r+.45,d)));
  #include <colorspace_fragment>
}`

function create(size){
  const geom=new T.InstancedBufferGeometry()
  geom.setAttribute('position',new T.Float32BufferAttribute([0,-1,0,1,-1,0,1,1,0,0,1,0],3))
  geom.setIndex([0,1,2,0,2,3])
  for(const key of ['startPoint','endPoint','prevPoint','nextPoint','pigment','widths','station']){
    const n=key==='widths'||key==='pigment'?4:key==='station'?2:3
    geom.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(size*n),n).setUsage(T.DynamicDrawUsage))
  }
  return geom
}

function setup() {
  const scene=new T.Scene()
  const uniforms={viewport:{value:new T.Vector2()},scale:{value:1},surfaceDepth:{value:null},
    clipPlanes:{value:new T.Vector2()},hasDepth:{value:false},bone:{value:false}}
  const mat=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,transparent:true,
    depthWrite:true,depthFunc:T.LessDepth,side:T.DoubleSide,forceSinglePass:true})
  const mesh=new T.Mesh(create(1024),mat)
  mesh.frustumCulled=false
  scene.add(mesh)
  return {scene,mesh,uniforms}
}

const scenes=new WeakMap()
const colours=Object.fromEntries(Object.entries(paths).map(([id,m])=>[id,new T.Color(m[2])]))
const zero=new T.Vector3()
export function renderLines(gl,camera,copies,who,{mode,keys,sides,bones}){
  if(mode!=='lines'&&mode!=='bundle')return
  if(!scenes.has(gl))scenes.set(gl,setup())
  const {mesh,scene,uniforms:u}=scenes.get(gl)
  const wide=mode==='bundle',rows=[]
  let count=0
  for(const copy of copies){
    // The comparison places the two skeletons with a world translation.
    const shift=copies.length===1?zero:new T.Vector3().setFromMatrixPosition(copy.bones[0].matrixWorld)
      .sub(new T.Vector3().setFromMatrixPosition(copy.body.m[0]))
    for(const side of sides)for(const {id,fibres,ratio,rest} of routes(copy,who,side,keys)){
      const n=fibres.length
      const indices=n===1?[0]:wide?Array.from({length:n},(_,i)=>i):id==='serratus'?
        Array.from({length:n/2},(_,i)=>2*i+1):[n>>1]
      for(const k of indices){
        const path=fibres[k]
        rows.push({id,path,shift,ratio,k,n,baseline:rest?.[k]})
        count+=path.length-1
      }
    }
  }
  if(!count)return
  if(count>mesh.geometry.attributes.widths.count){
    mesh.geometry.dispose()
    mesh.geometry=create(2**Math.ceil(Math.log2(count)))
  }
  const g=mesh.geometry,{startPoint:a,endPoint:b,prevPoint:y,nextPoint:z,pigment:c,widths:w,station:u0}=g.attributes
  let i=0
  for(const {id,path,shift:s,ratio,k,n,baseline} of rows){
    const colour=colours[id],single=n===1,neck=cervical.has(id)?1:0
    const [,,,radius,centre,spread]=paths[id]
    const total=path.length-1
    const length=arcLength(path)
    // L * r² ≈ constant for the central belly. Keep the ends narrow
    // and clamp the gain for extreme poses and very short bundles.
    const radiusScale=single?ratio:Math.max(.82,Math.min(1.24,Math.sqrt(baseline/(length||baseline))))
    const thick=t=>!wide?(id==='serratus'?.00155:.0028):single?
      .00175+.001*radius*radiusScale*Math.pow(Math.max(0,1-((t-centre)/spread)**2),1.3):
      (.0008+.00118*radiusScale*Math.sin(Math.PI*t)**.65)*(.68+.32*Math.sin(Math.PI*k/(n-1)))
    let t=0,r=thick(0)
    for(let j=0;j<total;j++){
      const p=path[j],q=path[j+1],start=path[Math.max(0,j-1)],end=path[Math.min(total,j+2)]
      const s1=j===total-1?1:t+p.distanceTo(q)/(length||1),next=thick(s1)
      y.setXYZ(i,start.x+s.x,start.y+s.y,start.z+s.z)
      z.setXYZ(i,end.x+s.x,end.y+s.y,end.z+s.z)
      u0.setXY(i,t,s1)
      t=s1
      a.setXYZ(i,p.x+s.x,p.y+s.y,p.z+s.z)
      b.setXYZ(i,q.x+s.x,q.y+s.y,q.z+s.z)
      c.setXYZW(i,colour.r,colour.g,colour.b,neck)
      w.setXYZW(i,r,next,wide&&!single?.76:1.85,wide&&!single?.9:1)
      r=next
      i++
    }
  }
  for(const attr of [a,b,c,w,y,z,u0]){
    attr.clearUpdateRanges()
    attr.addUpdateRange(0,i*attr.itemSize)
    attr.needsUpdate=true
  }
  g.instanceCount=i
  const target=gl.getRenderTarget(),size=u.viewport.value
  if(target)size.set(target.width,target.height)
  else gl.getDrawingBufferSize(size)
  u.scale.value=target?Math.max(1,size.y/850):gl.getPixelRatio()
  const depth=modelDepth(gl)
  u.hasDepth.value=!!depth&&camera.isPerspectiveCamera
  u.surfaceDepth.value=depth
  u.clipPlanes.value.set(camera.near,1-camera.near/camera.far)
  u.bone.value=bones
  // Last colour pass only. Do not alter the skin, shadows or depth exports.
  const prev=gl.autoClear
  try {
    gl.autoClear=false
    gl.clearDepth()
    gl.render(scene,camera)
  } finally {gl.autoClear=prev}
}
