import './three.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const {Figure}=await import('../model/figure.js')
const {load}=await import('../model/detail.js')
const {light}=await import('../model/skin.js')
const {DirectionalLight,PerspectiveCamera,Vector3}=await import('three')
const file=n=>new URL('../data/'+n,import.meta.url)
for(const who of ['woman','man'])test(who+' published mannequin and shelf use the verified draw-only mesh',async t=>{
  const hashes={},jobs=[]
  const read=n=>{
    const bytes=readFileSync(file(n))
    hashes[n]=crypto.subtle.digest('SHA-256',bytes)
    return JSON.parse(bytes)
  }
  t.mock.method(globalThis,'fetch',async url=>new Response(readFileSync(url)))
  const old=globalThis.requestAnimationFrame
  globalThis.requestAnimationFrame=fn=>jobs.push(fn)
  t.after(()=>{if(old)globalThis.requestAnimationFrame=old;else delete globalThis.requestAnimationFrame})
  const f=await Figure.load(who,read)
  f.setPose({key:'armsup'});f.update()
  assert(!f.relief)
  await load(f,read,file,hashes,()=>{})
  assert.equal(f.relief.progress,0)
  const small=f.twin()
  for(const time of [0,500])for(const fn of jobs.splice(0))fn(time)
  for(const copy of [f,small]){
    copy.update()
    const original=copy.skin.geometry,points=copy.points(),saved=JSON.stringify(copy)
    copy.update()
    f.relief.render([copy],()=>{
      assert.equal(copy.skin.geometry.index.count/3,who==='woman'?31288:30734)
      assert(copy.skin.geometry.attributes.position.array.every(Number.isFinite))
    })
    assert.equal(copy.skin.geometry,original)
    assert.deepEqual(copy.points(),points)
    assert.equal(JSON.stringify(copy),saved)
  }
  const cam=new PerspectiveCamera(),sun=new DirectionalLight()
  cam.position.set(0,.3,-1);cam.lookAt(0,0,0)
  light(sun,cam,new Vector3())
  assert(sun.position.distanceTo(new Vector3(-1.6,4.6,-3.2))<1e-12)
  hashes['rig.json']=Promise.resolve(new Uint8Array(32))
  await assert.rejects(load(f,read,file,hashes,()=>{}),/rig.json/)
})

// A shared link can select raised arms before all optional skin data arrive.
// Exercise the interpolated shoulder and the final surface with extra edge vertices.
for(const who of ['woman','man'])test(who+' raised arms render through progressive skin loading',async()=>{
  const {renderClay}=await import('../clay.js')
  const {withDefinition}=await import('../tissue.js')
  const {bindPosition}=await import('../model/skin.js')
  const {create,validate}=await import('../model/hands.js')
  const {install}=await import('../model/relief.js')
  const read=name=>JSON.parse(readFileSync(file(name)))
  const f=await Figure.load(who,read,{bones:true})
  f.useHands(create(validate(read('hands.json'))))
  f.setPose({key:'armsup'})
  const lateral=read('body-lateral-'+who+'.json')
  f.body.skinBase.lateral.install(lateral,0)
  const {original,shipped}=read('relief-'+who+'.json')
  const bytes=async name=>new Uint8Array(readFileSync(file(name))).buffer
  const jobs=[]
  await install(f,lateral,shipped,shipped,bytes,fn=>jobs.push(fn),()=>{},original)
  await f.relief.ready
  const saved=JSON.stringify(f),base=f.skin.geometry,children=[...f.mesh.children]
  for(const time of [0,80,160,500]){
    f.body.skinBase.lateral.progress(Math.min(1,time/220))
    for(const fn of jobs.splice(0))fn(time)
    f.update()
    f.render([f],()=>withDefinition([f],()=>renderClay(f.skin,f,bindPosition(f.skin),()=>{
      const {position,normal}=f.mesh.children.at(-1).geometry.attributes
      assert(position.count>f.skin.geometry.attributes.position.count)
      assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
    })))
    assert.equal(f.skin.geometry,base)
    assert(f.mesh.children.length===children.length&&f.mesh.children.every((mesh,i)=>mesh===children[i]))
    assert.equal(JSON.stringify(f),saved)
  }
})
