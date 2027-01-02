// Draw in the solved copy's coordinates, before any scene transform on a
// comparison twin. Keep muscle length, joint limits and the pose untouched.
const middleFinger=['joint2','joint3','tip']

export function track(copy,id,side) {
  const {body}=copy, muscles=body.muscles
  if(!muscles)return []
  const line=muscles.line(id,side)
  const hand=copy.handRig?.hands?.[side]
  if(id!=='fdp'||!hand)return line

  // The detailed hand draws the middle finger relative to the wrist.
  // Match the hand rig: bone keys 31–33,
  // translations in mm. Only the three points after the knuckle move.
  const wrist=body.m[body.ix['wrist.'+side]]
  for(const [i,name] of middleFinger.entries()) {
    const {q,d}=hand.tf[31+i]
    const p=muscles.points[name].at.clone()
    p.x*=body['side'+side]
    line[line.length-3+i]=p.applyMatrix4(hand.inverse).applyQuaternion(q)
      .addScaledVector(d,.001).applyMatrix4(hand.base).applyMatrix4(wrist)
  }
  return line
}
