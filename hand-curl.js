// Visual timing for the empty fist only, not measured joint angles.
// The caller passes working angles and pose options for this sample only.
const lead = [0, -.09, .07, 0, -.20]
export function curl(h,input,p,a,options){
  const {name,g,fingers}=input
  if(name!=='fist'||fingers||p?.tool||p?.source?.[0]?.startsWith('lib/')||!(g>0&&g<=1))return 0
  // A named fist releases into the ordinary grip at the 25% slider mark.
  const release=p?.fist?.[h.side]&&g<.2 ? 1-g/.2 : 0
  const t=release ? g+release*(Math.min(.1,p.grip[h.side])-g) : g
  const start=h.open,end=h.data.paths.fist.a,arc=t*(1-t)
  // Gather early, then bring the knuckles through the curl. A shorter
  // little finger needs less early bend to stay with the ring fingertip.
  const gather=1-(1-t)**5
  for(let i=1;i<=4;i++){
    const u=t+lead[i]*arc
    const mp=u+.9*(t-.39)*arc,pip=u+.67*arc,dip=u+.56*arc
    a[i][0]=end[i][0]*gather
    a[i][1]=start[i][1]+mp*(end[i][1]-start[i][1])
    a[i][2]=start[i][2]+pip*(end[i][2]-start[i][2])
    a[i][3]=start[i][3]+dip*(end[i][3]-start[i][3])
  }
  // Oppose the thumb while leaving room for the index to pass. Fold
  // the thumb tip later, then roll the thumb across the folded fingers.
  const oppose=t+.5*arc
  a[0][0]=end[0][0]*oppose
  a[0][1]=end[0][1]*(t+1.5*arc)
  a[0][2]=end[0][2]*oppose
  a[0][3]=36*t**1.5
  if(t<=.63)return 0
  // Share closure between the base and MCP. Distribute IP flexion over
  // the entire motion so that the tip never has to uncurl near contact.
  const u=(t-.63)/.37,pressure=u*u*(3-2*u),female=h.who==='woman'
  a[0][0]+=pressure*((female?27.5:30.5)-a[0][0])
  a[0][1]+=pressure*((female?12.2:12.3)-a[0][1])
  a[0][2]+=pressure*(40-a[0][2])
  options.glide+=pressure*(.16-options.glide)
  options.link+=pressure*(.875-options.link)
  return pressure
}
