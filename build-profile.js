// Normalized drawing controls, not estimates of body fat or muscle mass.
// Skin studies use the same scale as the editor without its private meshes.
export const profiles={
  standard:{lean:.5,mass:.5},
  slim:{lean:.95,mass:.31},
  muscular:{lean:.54,mass:.95},
  defined:{lean:.96,mass:.95}
}

const builds={...profiles,full:{lean:.24,mass:.48},heavy:{lean:.08,mass:.44}}
const unit=x=>Number.isFinite(x)?Math.min(1,Math.max(0,x)):.5
const smooth=x=>unit(x)**2*(3-2*unit(x))
function adjust(base,amount,slider){
  const neutral=.5+(base-.5)*amount
  const d=2*unit(slider)-1
  return neutral+d*(d>=0?1-neutral:neutral)
}

// Use only the type that is already displayed. The private editor may
// still be loading a different mesh when the user changes their selection.
export function editorProfile(figure,proportions){
  const base=builds[proportions?.pack?.kind]??profiles.standard
  const amount=unit(proportions?.amount??0)
  return {
    lean:adjust(base.lean,amount,figure?.on?1-figure.fat:.5),
    mass:adjust(base.mass,amount,figure?.on?figure.mass:.5)
  }
}
export function exposure({lean,mass}=profiles.standard){
  lean=unit(lean)
  mass=unit(mass)
  const thin=smooth((lean-.52)/.43),developed=smooth((mass-.52)/.43)
  // The narrow slips have much less visibility under a soft contour.
  // Broad volume and sharp separation use different responses.
  const cut=thin*developed
  const slips=.012+.064*lean*mass+.93*cut
  // As the arm goes up, allow a soft contour even with modest muscle
  // volume. Blend out this term as the sharper cut term takes over.
  const liftedSlips=.45*thin*smooth((mass-.02)/.39)*(1-developed)
  const relief=.49+.28*mass+.19*lean+.19*cut+.05*developed
  // Thin arms can show a narrow boundary even at low muscle volume.
  // This factor only affects the shading. Keep the silhouette independent.
  const armContrast=1+1.12*thin*(1-developed)
  return {lean,mass,slips,liftedSlips,relief,cut,developed,armContrast}
}
