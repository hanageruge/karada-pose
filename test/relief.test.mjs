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

const {renderClay}=await import('../clay.js')
const {withDefinition}=await import('../tissue.js')
const {bindPosition}=await import('../model/skin.js')
async function withShoulders(who){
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
  return {f,jobs,read}
}

// A shared link can select raised arms before all optional skin data arrive.
// Exercise the interpolated shoulder and the final surface with extra edge vertices.
for(const who of ['woman','man'])test(who+' raised arms render through progressive skin loading',async()=>{
  const {f,jobs}=await withShoulders(who)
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

// In this running pose only one shoulder still has nonzero correction.
// Moving its handle out of range must not replace the other shoulder's mesh.
for(const who of ['woman','man'])test(who+' shoulder drag across zero relief keeps the back continuous',async()=>{
  const {f,jobs,read}=await withShoulders(who)
  f.body.skinBase.lateral.progress(1)
  for(const time of [0,500])for(const fn of jobs.splice(0))fn(time)
  const row=read('poses.json').poses.find(r=>r.id==='lib/0436')
  const bind=bindPosition(f.skin)
  function sample(){
    let frame
    f.render([f],()=>withDefinition([f],()=>renderClay(f.skin,f,bind,()=>{
      const {position,normal}=f.mesh.children.at(-1).geometry.attributes
      frame={count:position.count,p:position.array.slice(0,bind.length),n:normal.array.slice(0,bind.length)}
    })))
    return frame
  }
  for(const mirror of [false,true]){
    const side=mirror?'L':'R'
    f.setPose(row,{mirror})
    f.update()
    const active=()=>f.body.skinSheet.relief.some(m=>m.gain>0)
    const move=degrees=>{
      const d=new Vector3(0,.15*degrees*Math.PI/180,0).applyQuaternion(f.pose.world().chest)
      f.drag('shoulder'+side,f.body.at('upperarm01.'+side).add(d))
      f.update()
    }
    assert(active())
    for(let k=0;k<20&&active();k++)move(1)
    assert(!active())
    for(const sign of [-1,1]){
      const from=active()
      let prev=sample()
      for(let k=0;k<55&&active()===from;k++){
        move(sign*.02)
        const next=sample()
        assert.equal(next.count,prev.count)
        for(let i=0;i<bind.length;i+=3){
          if(bind[i+1]<.265||bind[i+1]>.68||Math.abs(bind[i])>.25||bind[i+2]>.03)continue
          const delta=(a,b)=>Math.hypot(a[i]-b[i],a[i+1]-b[i+1],a[i+2]-b[i+2])
          assert(delta(next.p,prev.p)<.0002,'back moved over 0.2 mm in one step')
          assert(delta(next.n,prev.n)<.035,'back normal jumped over 2 degrees')
        }
        prev=next
      }
      assert.notEqual(active(),from)
    }
  }
})

// Use the original neighbours, not the extra edge points in the rendered
// skin. Measure the local corner on the anterior upper arm for both sides.
for(const who of ['woman','man'])test(who+' reaching forward keeps the lower shoulder rounded',async()=>{
  const {f,jobs,read}=await withShoulders(who)
  f.body.skinBase.lateral.progress(1)
  for(const time of [0,500])for(const fn of jobs.splice(0))fn(time)
  const row=read('poses.json').poses.find(r=>r.id==='lib/0273')
  const bind=bindPosition(f.skin),faces=f.skin.geometry.index.array
  for(const mirror of [false,true]){
    const side=mirror?'L':'R',h=f.body.H[f.body.ix['upperarm01.'+side]],r=Math.abs(h.x)
    const patch=new Map()
    for(let i=0;i<bind.length;i+=3){
      const x=bind[i]/h.x,y=(bind[i+1]-h.y)/r,z=(bind[i+2]-h.z)/r
      if(Math.hypot(x-1,y+.32,z-.21)<.19)patch.set(i/3,new Set())
    }
    for(let i=0;i<faces.length;i+=3)for(let k=0;k<3;k++){
      patch.get(faces[i+k])?.add(faces[i+(k+1)%3]).add(faces[i+(k+2)%3])
    }
    f.setPose(row,{mirror})
    f.update()
    for(const lift of [-10,0,20]){
      f.body.moveGirdle(f.pose,side,[lift,20])
      f.update()
      const saved=JSON.stringify(f)
      let checked=0
      f.render([f],()=>withDefinition([f],()=>renderClay(f.skin,f,bind,()=>{
        const p=f.mesh.children.at(-1).geometry.attributes.position
        const point=new Vector3(),centre=new Vector3()
        for(const [v,near] of patch){
          if(near.size<5)continue
          centre.set(0,0,0)
          for(const a of near)centre.add(point.fromBufferAttribute(p,a))
          const distance=centre.divideScalar(near.size).distanceTo(point.fromBufferAttribute(p,v))
          assert(distance<.0075,side+' shoulder corner exceeds 7.5 mm at '+lift+' degrees')
          checked++
        }
      })))
      assert(checked>=5)
      assert.equal(JSON.stringify(f),saved)
    }
  }
})
