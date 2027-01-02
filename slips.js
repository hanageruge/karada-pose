// Add the sub-edge part of the serratus relief to the surface normal.
// Coordinates come from the local guides; the chest frame is mixed with skin coordinates.
// The UI overlays, depth render, garment normals and skin positions use
// their original geometry. The height vanishes with the reach weight.
import {BufferAttribute,DynamicDrawUsage} from 'three'

// Offsets are in local rib intervals and 20 mm longitudinal units.
// Each visible slip fades along its own centreline. The irregular spans,
// obliquities and volumes are illustration controls, not measurements.
// One table generates the same form for displacement and fine shading.
const profiles=[
  // level, along, span, width, slope, bow, volume
  [ .39,-.64,1.20,.46,.07, .052,.84],
  [1.46,-.27,1.19,.423,.15, .145,1.07],
  [2.64, .33,1.08,.474,.23, .068,.92],
  [3.49,1.16, .85,.402,.28,-.022,.49]
]
export function slipHeight(v,u){
  let h=0
  for(const [level,along,span,width,slope,bow,volume] of profiles){
    const t=(u-along)/span
    if(Math.abs(t)>4)continue
    const distance=(v-level+slope*t-bow*t*t)/width
    const end=t/(t<0?.65:1.27)
    const under=(distance-1.29)*1.23
    h+=volume*Math.exp(-end*end)*(1.72*Math.exp(-distance*distance)-.405*Math.exp(-under*under))
  }
  return h
}

// Literal parameters let WebGL inline the four profiles. Avoid smoothing
// across silhouettes or taking derivatives in a varying conditional.
const shading=profiles.map(row=>{
  const [level,along,span,width,slope,bow,volume]=row.map(n=>n.toFixed(4))
  return `{
    float t=(b-(${along}))/${span};
    float distanceV=(a-${level}+${slope}*t-(${bow})*t*t)/${width};
    float tip=t/(t<0.? .65:1.27);
    float under=(distanceV-1.29)*1.23;
    form+=${volume}*exp(-tip*tip)*(1.72*exp(-distanceV*distanceV)-.405*exp(-under*under));
  }`
}).join('\n')

const memo=new WeakMap()
export function slipAttribute(g,slips,start,edges,stride){
  let state=memo.get(g)
  if(!state){
    const attr=new BufferAttribute(new Float32Array(3*g.attributes.position.count),3)
    attr.setUsage(DynamicDrawUsage)
    g.setAttribute('ribSlip',attr)
    state={attr,rows:null}
    memo.set(g,state)
  }
  const rows=slips?.rows??null
  const left=slips?.L??0,right=slips?.R??0
  if(!rows&&!state.rows)return
  const data=state.attr.array
  if(rows!==state.rows){
    data.fill(0)
    state.rows=rows
    if(rows){
      const pairs=[]
      const mask=new Uint8Array(start)
      for(let k=0;k<rows.length;k+=5)mask[rows[k]]=1
      for(let k=0;k<edges.length;k+=2){
        const i=edges[k]/stride,j=edges[k+1]/stride
        if(mask[i]||mask[j])pairs.push(3*i,3*j,3*(start+k/2))
      }
      state.pairs=new Uint32Array(pairs)
    }
  }
  if(rows){
    const pairs=state.pairs
    for(let k=0;k<rows.length;k+=5){
      const i=3*rows[k]
      data[i]=rows[k+1]
      data[i+2]=rows[k+4]
      data[i+1]=rows[k+2]*(rows[k+3]?right:left)
    }
    for(let k=0;k<pairs.length;k+=3){
      const i=pairs[k],j=pairs[k+1],d=pairs[k+2]
      data[d+2]=.5*(data[i+2]+data[j+2])
      data[d]=.5*(data[i]+data[j])
      data[d+1]=.5*(data[i+1]+data[j+1])
    }
  }
  state.attr.needsUpdate=true
}

export function shadeSlips(shader){
  shader.vertexShader='attribute vec3 ribSlip; varying vec3 vRibSlip;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\n vRibSlip=ribSlip;')
  // Perturb a view-space normal with the slope of a shallow height field.
  // Limit the slope under compression and fade the effect at grazing angles.
  shader.fragmentShader='varying vec3 vRibSlip;\n'+shader.fragmentShader.replace(
    '#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    {
      float a=vRibSlip.x, b=vRibSlip.z;
      float form=0.;
      if(vRibSlip.y>0.){ ${shading} }
      float h=.091*vRibSlip.y*form;
      float filtered=1.-smoothstep(.115,.30,fwidth(a)+.23*fwidth(b));
      vec3 dx = -dFdx(vViewPosition), dy = -dFdy(vViewPosition);
      vec3 u = cross(dy,normal), v = cross(normal,dx);
      float det = dot(dx,u);
      vec3 gradient = filtered*(dFdx(h)*u+dFdy(h)*v);
      float weight = smoothstep(.06,.42,abs(dot(normal,normalize(vViewPosition))));
      normal = normalize(normal-weight*sign(det)*gradient/
        max(1e-12, sqrt(det*det+4.4*dot(gradient,gradient))));
    }`)
}
