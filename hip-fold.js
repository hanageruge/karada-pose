// Correct the plain cast after skinning and relief, before subdivision.
// The underlying skin already passes through itself in deep flexion.
// Re-open that fold in the drawing only. Pose targets, clothing anchors
// and the collision hull retain their original coordinates.
import {Vector3 as V} from 'three'

const patches=new WeakMap()
function smooth(x,a,b){
  const u=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return u*u*(3-2*u)
}
const positive=x=>.5*(x+Math.sqrt(x*x+.010**2))

// Cache the two banks of the fold in rest space. A vertex keeps its
// side even when the projected thigh rises higher than the abdomen.
function patch(chart,body,size){
  const {bind,weld,order}=chart
  const rows=[]
  for(const side of 'LR'){
    const sign=side==='L'?1:-1
    const hip=body.H[body.ix['upperleg01.'+side]]
    const points=[]
    for(let v=0;v<weld.length;v++){
      const i=3*v
      if(weld[v]!==i||order[v]===order[v+1])continue
      const x=(sign*bind[i]-Math.abs(hip.x))/size
      const y=(bind[i+1]-hip.y)/size,z=(bind[i+2]-hip.z)/size
      if(y<-.28||y>.275||x<-.105||x>.12||z<.005)continue
      const w=smooth(sign*bind[i],.008,.042)*smooth(z,.005,.051)
        *smooth(y,-.28,-.14)*smooth(y,.275,.195)
      if(!w)continue
      const t=y-.022-.38*x
      points.push({i,w,belly:smooth(t,-.034,.034),gap:.003+.011*Math.abs(t),
        fair:w*smooth(y,-.276,-.135)})
    }
    rows.push({side,sign,points})
  }
  patches.set(chart,rows)
  return rows
}

export function foldHip({body,who},chart,P,N){
  const {order,neighbours,next}=chart
  const root=body.m[body.ix.root],size=who==='woman'?.9:1
  const up=new V().setFromMatrixColumn(root,1),front=new V().setFromMatrixColumn(root,2)
  const p=new V(),u=new V(),v=new V(),normal=new V()
  for(const {side,sign,points} of patches.get(chart)??patch(chart,body,size)){
    const H=body.O[body.ix['upperleg01.'+side]],K=body.O[body.ix['lowerleg01.'+side]]
    const leg=K.clone().sub(H).normalize()
    const pressure=smooth(up.dot(leg),-.93,-.24)*smooth(front.dot(leg),.18,.49)
    if(!pressure)continue
    // The opening bisects the pelvis and femur axes. Incline the contact
    // plane outward so the skin can slide sideways as the fold closes.
    const opening=up.clone().add(leg).normalize(),across=up.clone().sub(leg).normalize()
    const lateral=across.clone().cross(opening).multiplyScalar(sign)
    const dir=across.addScaledVector(lateral,-.32).normalize()
    for(const {i,w,belly,gap} of points){
      p.fromArray(P,i).sub(H).divideScalar(size)
      const distance=p.dot(dir)-.010-.096*(p.dot(opening)-.130)
      const push=belly*positive(gap-distance)-(1-belly)*positive(gap+distance)
      const amount=pressure*w*size*.039*Math.tanh(push/.039)
      P[i]+=amount*dir.x;P[i+1]+=amount*dir.y;P[i+2]+=amount*dir.z
    }
    // Share pressure along connected skin, never between nearby surfaces
    // across the gap. Each iteration reads a single snapshot.
    for(let pass=0;pass<5;pass++){
      for(const {i,fair} of points){
        const start=order[i/3],end=order[i/3+1]
        p.set(0,0,0)
        for(let k=start;k<end;k++)p.add(u.fromArray(P,neighbours[k]))
        p.multiplyScalar(1/(end-start))
        u.fromArray(P,i).lerp(p,.65*pressure*fair).toArray(next,i)
      }
      for(const {i} of points)for(let j=i;j<i+3;j++)P[j]=next[j]
    }
    // The chart stores each incident face as an oriented pair. Use its
    // area so slivers in the crease don't dominate the moving highlight.
    for(const {i,fair} of points){
      p.fromArray(P,i)
      normal.set(0,0,0)
      for(let k=order[i/3];k<order[i/3+1];k+=2){
        u.fromArray(P,neighbours[k]).sub(p)
        v.fromArray(P,neighbours[k+1]).sub(p)
        normal.add(u.cross(v))
      }
      if(normal.lengthSq()>1e-20)
        p.fromArray(N,i).lerp(normal.normalize(),smooth(pressure*fair,0,.53)).normalize().toArray(N,i)
    }
  }
}
