// Draw the existing skinned meshes, including the current hand and shoulder
// corrections. No changes to bind coordinates, pose data or contact solving.
import * as T from 'three'
import {shadeHand} from './hand-shade.js'
import {shadeInstep} from './ankle.js'
import {shadeNails} from './toes.js'
import {shadeLimbs,shadeLeg} from './limb-shade.js'
import {shadeSlips} from './slips.js'
import {renderClay} from './clay.js'

const setups = new WeakMap()
const sunDirection = new T.Vector3()

// Reuse the owner's shadow map. Its camera follows the current pose, so take
// a fresh snapshot of the key light before each draw (including PNG export).
function rig(scene) {
  const sun = scene.children.find(m => m.isDirectionalLight)
  const sky = scene.children.find(m => m.isHemisphereLight)
  const floor = scene.children.find(m => m.material?.isShadowMaterial)
  const shadow = floor?.material.clone()
  if (shadow) {
    shadow.color.set(0x0d1a30)
    shadow.opacity = .56
    shadow.onBeforeCompile = s => softShadow(s, true)
  }
  const edge = new T.DirectionalLight(0xc9e0ff, 2.36)
  edge.target = sun.target
  const fill = new T.HemisphereLight(0xe0ecff,0x9396a8,.97)
  const position = new T.Vector3(), color = new T.Color()
  const setup = {sun,edge,draw(run) {
    position.copy(sun.position)
    color.copy(sun.color)
    const {intensity} = sun, {normalBias,bias} = sun.shadow
    const visible = sky.visible, base = floor?.material
    try {
      sky.visible = false
      scene.add(fill,edge)
      sun.color.set(0xfff4e6)
      sun.intensity = 2.92
      sun.shadow.normalBias = .004
      sun.shadow.bias = -.00018
      if (floor) floor.material = shadow
      return run()
    } finally {
      if (floor) floor.material = base
      sun.position.copy(position)
      sun.color.copy(color)
      sun.intensity = intensity
      sun.shadow.normalBias = normalBias
      sun.shadow.bias = bias
      scene.remove(fill,edge)
      sky.visible = visible
    }
  }}
  setups.set(scene,setup)
  return setup
}

// The same shadow map drives the broad studio key and the grounding shadow.
// The orthographic light camera spans 3.6 m, with a depth range of 11.5 m.
function softShadow(shader, floor) {
  const common = T.ShaderChunk.shadowmap_pars_fragment
  const start = common.indexOf('float getShadow(')
  const body = common.indexOf('{',start)
  const end = common.indexOf('vec2 cubeToUV',body)
  const taps = floor ? 20 : 24
  const filter = `
    vec3 q = shadowCoord.xyz / shadowCoord.w;
    if (any(lessThan(q, vec3(0.))) || any(greaterThan(q, vec3(1.)))) return 1.;
    float angle = 6.283185 * fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    vec2 disk = vec2(cos(angle), sin(angle));
    float shade = 0.;
    for (int j = 0; j < ${taps}; ++j) {
      float t = (float(j) + .5) / ${taps}.;
      float r = ${floor ? '.22' : '.065'} * t * t;
      vec2 p = q.xy + disk * r / 3.6;
      float dz = (q.z + shadowBias - unpackRGBAToDepth(texture2D(shadowMap, p))) * 11.5;
      shade += ${floor
        ? 'smoothstep(.0,.008,dz) * (.09 + 1.16 * exp(-max(0.,dz)*3.3))'
        : 'smoothstep(.002 + .45*r, .006 + 1.85*r, dz)'};
      disk = mat2(-.73737, .67549, -.67549, -.73737) * disk;
    }
    return 1. - shade / ${taps}.;
  }
  `
  shader.fragmentShader = shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',
    common.slice(0,body+1) + filter + common.slice(end))
}

// Use one bounded camera depth pass for contact shading, including on PNGs.
// Reconstruct view-space offsets so the radius is in metres at any zoom.
const occlusion = `
uniform sampler2D surfaceDepth;
uniform vec2 viewportSize;
uniform vec2 clipPlanes;
uniform vec2 viewScale;
uniform float strength;
float contactShade(vec3 n, vec3 pos) {
  if (strength == 0.) return 1.;
  vec2 uv = gl_FragCoord.xy / viewportSize;
  float a = 6.283185 * fract(52.982 * fract(dot(gl_FragCoord.yx, vec2(.06711056,.00583715))));
  vec2 disk = vec2(cos(a), sin(a));
  float sum = 0.;
  for (int i = 0; i < 32; i++) {
    float radius = .004 + .093 * pow((float(i) + .5) / 32., 1.6);
    vec2 offset = disk * radius;
    vec2 lookup = uv + offset * viewScale / (-pos.z);
    float z = texture2D(surfaceDepth, lookup).r;
    float d = clipPlanes.x / (1. - clipPlanes.y * z);
    vec3 delta = vec3(offset,0.) + (d / (-pos.z) - 1.) * (pos + vec3(offset,0.));
    float len = length(delta);
    float cavity = max(0., (dot(n,delta) - .0018) / max(len,.001) - .06);
    sum += cavity * (1. - smoothstep(.015,.145,len));
    disk = mat2(-.73737, .67549, -.67549, -.73737) * disk;
  }
  // Blend neighbouring samples within the same depth plane, never
  // dragging a dark border from the far side of an overlapping limb.
  vec2 diff = vec2(dFdx(sum),dFdy(sum));
  vec2 depthDiff = abs(vec2(dFdx(pos.z),dFdy(pos.z)));
  vec2 side = 1. - 2. * mod(floor(gl_FragCoord.xy), 2.);
  sum += .31 * dot(diff * side, 1. - smoothstep(vec2(.002),vec2(.01),depthDiff));
  return exp(-strength * max(0.,sum) / 32.);
}
`
const buffers = new WeakMap()
function buffer(gl) {
  const target = new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1)})
  const depth = new T.MeshDepthMaterial({colorWrite:false, side:T.DoubleSide})
  const uniforms = {
    surfaceDepth:{value:target.depthTexture},
    viewportSize:{value:new T.Vector2()},
    viewScale:{value:new T.Vector2()},
    clipPlanes:{value:new T.Vector2()},
    thighL:{value:new T.Matrix3()},thighR:{value:new T.Matrix3()},
    shinL:{value:new T.Matrix3()},shinR:{value:new T.Matrix3()},smallFoot:{value:false},
    strength:{value:0}
  }
  const state = {target,depth,uniforms,skin:new WeakMap(),other:new WeakMap()}
  buffers.set(gl,state)
  return state
}

// Keep both shader programs alive. The classic material must stay untouched,
// even when the main view and thumbnails share it. Three's clone() omits
// custom compilation hooks, so forward the original garment/portrait hooks.
function prepare(mesh, state) {
  const source = mesh.material
  const skin = mesh.userData.name === 'skin'
  const cache = skin ? state.skin : state.other
  if (cache.has(source)) return cache.get(source)
  const material = source.clone()
  if (!material.map && skin) {
    material.color.set(0xd8d8d5)
    material.roughness = .51
  }
  const {uniforms} = state
  const original = source.onBeforeCompile
  const key = source.customProgramCacheKey()
  material.customProgramCacheKey = () => (skin?'finish:skin:':'finish:') + key
  material.onBeforeCompile = function(shader,renderer) {
    original.call(this,shader,renderer)
    Object.assign(shader.uniforms,uniforms)
    softShadow(shader, false)
    if(skin){
      shadeSlips(shader)
      shadeLimbs(shader)
      shadeHand(shader)
      if(!material.map){
        shadeNails(shader)
        shadeInstep(shader)
        shadeLeg(shader)
      }
    }
    const lighting = T.ShaderChunk.lights_physical_pars_fragment.replace(
      'reflectedLight.directDiffuse += irradiance * BRDF_Lambert',
      'reflectedLight.directDiffuse += smoothDiffuse(dot(geometryNormal,directLight.direction)) * directLight.color * BRDF_Lambert')
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',
      'float smoothDiffuse(float x) { return (x + sqrt(x*x+.038))*.488; }\n'+lighting)
    shader.fragmentShader = occlusion + shader.fragmentShader.replace('#include <opaque_fragment>', `
      float ao = contactShade(normal,-vViewPosition);
      outgoingLight *= ao;
      outgoingLight *= 1.0 - .33 * pow(max(0.,1. - abs(dot(normal, normalize(vViewPosition)))), 2.5);
      outgoingLight /= 1. + .24 * max(outgoingLight - .52, vec3(0.));
      #include <opaque_fragment>`)
  }
  cache.set(source,material)
  source.addEventListener('dispose', function release() {
    source.removeEventListener('dispose',release)
    cache.delete(source)
    material.dispose()
  })
  return material
}

export function renderModel(gl, scene, camera, figure, bind) {
  if (scene.overrideMaterial) return gl.render(scene,camera)
  const setup = setups.get(scene) ?? rig(scene)
  const state = buffers.get(gl) ?? buffer(gl)
  const swapped = []
  try {
    scene.traverseVisible(m => {
      if (!m.isSkinnedMesh || m.userData.name==='bones' ||
          !m.material.isMeshStandardMaterial || m.material.transparent) return
      const material = prepare(m,state)
      swapped.push([m,m.material])
      m.material = material
    })
    return setup.draw(() => drawModel(gl,scene,camera,figure,bind,setup,state))
  } finally {
    for (const [mesh,material] of swapped) mesh.material = material
  }
}

function drawModel(gl,scene,camera,figure,bind,{sun,edge},{uniforms}) {
  camera.getWorldDirection(sunDirection)
  const yaw = Math.atan2(-sunDirection.x,-sunDirection.z)
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const {x,z} = sun.target.position
  sun.position.set(x - 3.1*c + 2.45*s, 5.0, z + 2.45*c + 3.1*s)
  edge.position.set(x + 2.8*c - 3.8*s, 3.1, z - 3.8*c - 2.8*s)
  if(figure?.body){
    const b=figure.body
    uniforms.thighL.value.setFromMatrix4(b.m[b.ix['thighbone.L']])
    uniforms.thighR.value.setFromMatrix4(b.m[b.ix['thighbone.R']])
    uniforms.shinL.value.setFromMatrix4(b.m[b.ix['lowerleg01.L']])
    uniforms.shinR.value.setFromMatrix4(b.m[b.ix['lowerleg01.R']])
    uniforms.smallFoot.value=figure.who==='woman'
  }
  const previous = gl.getRenderTarget()
  const size = uniforms.viewportSize.value
  if (previous) size.set(previous.width,previous.height)
  else gl.getDrawingBufferSize(size)
  const full = sun.castShadow && gl.capabilities.isWebGL2 && camera.isPerspectiveCamera
  const hidden = []
  if (full) scene.traverseVisible(m => {
    if ((m.isMesh || m.isLine) && (!m.isSkinnedMesh || m.material.transparent || m.material.alphaTest)) hidden.push(m)
  })
  const render = () => finish(gl,scene,camera,full,hidden,previous,size)
  if (full && figure?.skin.visible) return renderClay(figure.skin,figure,bind,render,sun.userData.shadow?.key)
  render()
}

function finish(gl,scene,camera,full,hidden,previous,size) {
  const {target,depth,uniforms} = buffers.get(gl)
  uniforms.strength.value = full ? 2.75 : 0
  if (full) {
    const ratio = Math.min(1, 1600 / Math.max(size.x,size.y))
    target.setSize(Math.max(1,Math.round(size.x*ratio)),Math.max(1,Math.round(size.y*ratio)))
    uniforms.clipPlanes.value.set(camera.near, 1 - camera.near/camera.far)
    const proj = camera.projectionMatrix.elements
    uniforms.viewScale.value.set(.5*proj[0],.5*proj[5])
    const shadow = gl.shadowMap.enabled
    try {
      for(const m of hidden) m.visible=false
      scene.overrideMaterial = depth
      gl.shadowMap.enabled=false
      gl.setRenderTarget(target)
      gl.render(scene,camera)
    } finally {
      for(const m of hidden) m.visible=true
      scene.overrideMaterial=null
      gl.shadowMap.enabled=shadow
      gl.setRenderTarget(previous)
    }
  }
  gl.render(scene,camera)
}

// Read the same prepass for depth attenuation of the optional fibre overlay.
export function modelDepth(gl) {
  const state=buffers.get(gl)
  return state?.uniforms.strength.value ? state.target.depthTexture : null
}
