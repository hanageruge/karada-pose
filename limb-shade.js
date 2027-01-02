// xyz = broad cavity (m), signed distance across a finer valley in units
// of its width, valley depth (m). Interpolate distance BEFORE evaluating
// the profile: the edge can travel smoothly between sparse skin rings.
import {BufferAttribute,DynamicDrawUsage} from 'three'

export function limbAttribute(draw,field,edges,stride,name='limbShade',size=3){
  const packed=name==='legChart'
  let attr=draw.getAttribute(name)
  if(!attr){
    const ArrayType=packed?Int16Array:Float32Array
    attr=new BufferAttribute(new ArrayType(size*draw.attributes.position.count),size,packed)
    attr.setUsage(DynamicDrawUsage)
    draw.setAttribute(name,attr)
  }
  const a=attr.array
  if(!field)a.fill(0)
  else{
    a.set(field)
    for(let k=0,v=field.length;k<edges.length;k+=2,v+=size){
      const i=size*edges[k]/stride,j=size*edges[k+1]/stride
      for(let c=0;c<size;c++)a[v+c]=.5*(field[i+c]+field[j+c])
    }
  }
  attr.needsUpdate=true
}

export function shadeLimbs(shader){
  shader.vertexShader='attribute vec3 limbShade; varying vec3 vLimbShade;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\n vLimbShade=limbShade;')
  // Keep this term diffuse only. The relief gradients are evaluated on
  // the skin's one-ring, so changing triangles cannot introduce seams.
  shader.fragmentShader='varying vec3 vLimbShade;\n'+shader.fragmentShader.replace(
    '#include <lights_fragment_end>',`#include <lights_fragment_end>
    {
      float s=vLimbShade.y;
      float dip=vLimbShade.z*exp(-s*s)*(1.-smoothstep(.28,.78,fwidth(s)));
      float facing=abs(dot(normal,normalize(vViewPosition)));
      float cavity=.21*(1.-exp(-930.*vLimbShade.x-635.*dip))*smoothstep(.04,.55,facing);
      reflectedLight.indirectDiffuse *= 1.-cavity;
      reflectedLight.directDiffuse *= 1.-.78*cavity;
    }`)
}

// Several depressions can coincide in a lean build. Ease only their
// combined diffuse shading towards the existing 3 mm cavity limit.
export function legCavity(depth){
  return depth<=.002?depth:.002+.00095*Math.tanh((depth-.002)/.00095)
}

// Material coordinates in mm. The knee uses the patellar frame in
// front and skin coordinates in the fold. Below it, the chart follows
// the shortening calf. The sign of the contrast selects the side.
export function legPoint(field,i,x,y,front,contrast,mix=1){
  const j=4*i/3
  const rest=1-mix
  field[j]=rest*field[j]+mix*80*x
  field[j+1]=rest*field[j+1]+mix*80*y
  field[j+2]=rest*field[j+2]+mix*24000*front
  field[j+3]=Math.max(-32767,Math.min(32767,rest*field[j+3]+mix*15000*contrast))
}

export function shadeLeg(shader){
  shader.vertexShader='attribute vec4 legChart; varying vec4 vLeg;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\n vLeg=legChart;')
  shader.fragmentShader=`varying vec4 vLeg;
  // shinL and shinR are shared with the instep material.
  uniform mat3 thighL,thighR;
  float legBell(float a,float width){float t=a/width;return exp(-t*t);}
  // Height (mm) and soft occlusion. Keep the two depressions beside
  // the patellar ligament separate and leave the top of the cap open.
  vec2 legForm(float x,float y,float z){
    float face=smoothstep(.05,.61,z),back=smoothstep(.02,.59,-z);
    float height=0.,shade=0.;
    if(face>0.&&y<115.){
      float u=x+.13*y;
      float width=24.-6.*smoothstep(-16.,24.,y);
      float dome=legBell(u,width)*legBell(y,25.);
      float flank=legBell(abs(u)-width-3.,10.)*legBell(y+u*.27,25.);
      float track=x-4.-.048*y;
      float pocket=legBell(abs(track)-16.,9.)*legBell(y-30.+.25*x,15.);
      float tendon=legBell(track,11.5)*legBell(y-42.,26.);
      float border=legBell(y-21.+.13*x,8.)*legBell(x,14.);
      float top=legBell(y+37.+.26*x,13.)*legBell(x+3.,24.);
      height+=face*(3.2*dome+1.69*tendon-1.43*flank-1.22*pocket-.53*border-.82*top);
      shade+=face*(.113*flank+.14*pocket+.061*border+.041*top);
    }
    if(back>0.&&y<109.){
      float outer=legBell(x-31.-.04*y,8.8)*legBell(y+11.,53.);
      float inner=legBell(x+25.-.19*y,9.)*legBell(y+26.,56.);
      float hollow=legBell(x-1.,23.)*legBell(y+9.,31.);
      float fold=legBell(y+5.+.12*x,8.)*legBell(x,32.);
      height+=back*(3.13*inner+2.98*outer-1.7*hollow-.79*fold);
      shade+=back*(.082*hollow+.097*fold);
    }
    if(back>0.&&y>32.){
      float u=x+.069*(y-133.);
      float inner=legBell(u+25.,24.)*legBell(y-152.,57.);
      float outer=legBell(u-25.,22.)*legBell(y-122.,52.);
      float cleft=legBell(u,10.)*legBell(y-132.,55.);
      float arc=186.-.46*u-.015*u*u;
      float seam=legBell(y-arc,21.)*legBell(x,42.);
      float fade=smoothstep(32.,92.,y)*(1.-smoothstep(221.,278.,y));
      height+=back*fade*(4.16*inner+3.81*outer-2.1*cleft-1.64*seam);
      shade+=back*fade*(.17*cleft+.101*seam);
    }
    return vec2(height,shade);
  }
  `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    float legShade=0.;
    {
      vec2 coord=vLeg.xy*(32767./80.);
      float activity=abs(vLeg.w)*(32767./15000.);
      float fade=1.-smoothstep(3.5,11.,max(length(dFdx(coord)),length(dFdy(coord))));
      if(activity*fade>0.){
        // Sample in the anatomical chart, not across screen pixels.
        // The gradient stays continuous across a stretched triangle.
        float x=coord.x,y=coord.y,z=vLeg.z*(32767./24000.);
        vec2 relief=legForm(x,y,z);
        vec2 slope=vec2(legForm(x+1.,y,z).x,legForm(x,y+1.,z).x)-relief.x;
        bool left=vLeg.w>0.;
        mat3 shin=left?shinL:shinR;
        mat3 thigh=left?thighL:thighR;
        vec3 axis=normalize(shin[1]+.98*thigh[1]);
        vec3 up=mix(axis,shin[1],smoothstep(43.,115.,y));
        vec3 g=mat3(viewMatrix)*(sign(vLeg.w)*shin[0]*slope.x-up*slope.y);
        g-=normal*dot(normal,g);
        float facing=smoothstep(.08,.46,abs(dot(normal,normalize(vViewPosition))));
        normal=normalize(normal-fade*facing*activity*g*inversesqrt(1.+4.*dot(g,g)));
        legShade=min(.25,fade*facing*activity*relief.y);
      }
    }`).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    reflectedLight.indirectDiffuse*=1.-legShade;
    reflectedLight.directDiffuse*=1.-.82*legShade;`)
}
