// Material coordinates, not camera-space lines. Height in millimetres,
// converted to a surface gradient after interpolation through each joint.
export function shadeHand(shader){
  shader.vertexShader='attribute vec4 palmField,digitField,gripField; varying vec4 vPalm,vFinger,vGrip;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\n vPalm=palmField; vFinger=digitField; vGrip=gripField;')
  shader.fragmentShader=`
    varying vec4 vPalm,vFinger,vGrip;
    float hb(float x){return exp(-x*x);}
    float hg(vec2 p,vec2 s){p/=s;return exp(-dot(p,p));}
    vec2 handProfile(vec3 p,vec4 f){
      float x=p.x,y=p.y,z=p.z,relief=0.,cavity=0.;
      if(x<87.&&abs(y)<38.){
        float top=1.-smoothstep(-2.,6.,z);
        float inside=smoothstep(7.,15.,z);
        float area=smoothstep(2.,16.,x)*(1.-smoothstep(70.,86.,x))*(1.-smoothstep(25.,35.,abs(y)));
        float fan=0.;
        for(int j=0;j<4;j++){
          float i=float(j),line=(16.5-13.45*i)*(.43+.009*x)-.9;
          float w=(y-line)/(2.22+.01*(65.-x));
          fan+=hb(w)-.18*hb(w*.52);
        }
        float hollow=hg(p.xy-vec2(41.,-4.),vec2(15.,10.));
        float thenar=hg(p.xy-vec2(29.,12.+.35*(x-22.)),vec2(17.,10.));
        float u=x-(50.+.58*y-.012*y*y+1.3*sin(.16*y));
        float v=x-(59.+.49*y+.010*y*y);
        float groove=y+3.1-.024*(x-24.)*(x-24.);
        float crease=.68*hb(u/.80)*hb((y-1.)/17.)+.76*hb(v/.88)*hb((y+13.)/15.)+
           .65*hb(groove/.84)*hb((x-34.)/19.);
        // The two folds fade into the pads at different heights.
        float base=y-2.4-.014*(x-32.)*(x-32.)+.18*(x-28.);
        float heel=x-27.-.56*(y+17.)-.018*(y+18.)*(y+18.);
        crease+=.76*hb(base/1.15)*hb((x-26.)/13.)
          +.49*hb(heel/1.03)*hb((y+21.)/7.)
          +.31*hb((heel-5.+.22*(y+21.))/.78)*hb((y+23.)/6.);
        float wrist=hb((x-9.5+.006*y*y)/1.3)*hb(y/17.);
        relief+=area*(top*fan*.39*hb((x-41.)/27.)+inside*(1.6*thenar-1.17*hollow-.32*crease-.18*wrist));
        cavity+=area*(top*.062*max(0.,-fan)+inside*(.16*crease+.066*wrist+.159*hollow));
      }
      if(f.w>.85){
        float thumb=smoothstep(1.65,1.98,f.w);
        float s=f.x,u=f.y,w=f.z;
        float side=smoothstep(.08,.84,abs(w));
        float back=1.-smoothstep(-.38,.0,w);
        float valid=smoothstep(.85,.995,f.w)*smoothstep(-1.56,-1.27,s);
        valid*=max(smoothstep(53.,74.,x),smoothstep(34.,44.,y));
        float joint=s+.045*u*u;
        float middle=joint+1.;
        float ridges=hb(joint/.046)+.37*hb((joint+.104)/.034)+
          (1.-thumb)*(.55*hb(middle/.056)+.22*hb((middle+.122)/.039)+.12*hb((middle-.074)/.029));
        float pad=hb((s-.60)/.26)*hb(u/.87);
        relief+=valid*(.34*side*(hb(joint/.26)+mix(.54,1.,thumb)*hb(middle/.26))+.41*pad*smoothstep(.2,.9,w)-.165*side*ridges);
        cavity+=valid*(.139*side*ridges+.038*hb((abs(u)-.68)/.23)*hb((s-.57)/.35));
        if(s>.08){
          vec2 a=vec2((u+.025)*1.45,(s-.69)*3.85);
          a.y+=.175*a.x*a.x;
          a.x*=1.-.055*a.y;
          float radius=pow(dot(a*a,a*a),.25);
          float plate=1.-smoothstep(.77,1.,radius),rim=hb((radius-.985)/.095);
          float mask=back*valid;
          relief+=mask*(.31*plate-.15*rim);
          cavity+=mask*(.127*rim-.088*plate-.063*plate*smoothstep(.53,.79,a.y));
        }
      }
      if(vGrip.w>0. && vGrip.y>16. && vGrip.x>17. && vGrip.x<86.){
        float X=vGrip.x,Z=vGrip.z;
        float flex=vGrip.w*smoothstep(16.,29.,vGrip.y)*smoothstep(17.,30.,X)*(1.-smoothstep(73.,86.,X));
        float along=X-62.;
        float d=Z-22.+.53*along+.027*along*along;
        float web=(1.-smoothstep(90.,105.,x))*smoothstep(53.,68.,x);
        float fold=hb(d/1.06)*hb((along-1.)/7.);
        float small=hb((d+4.5+.36*along)/1.02)*hb((along+.7)/5.5);
        float lip=hb((d+2.)/2.96)*hb((along+1.)/8.6);
        float lens=hg(vec2(X-59.+.55*(Z-14.),Z-15.),vec2(10.,13.));
        float mound=hg(vec2(X-46.+.13*(Z-37.),Z-37.),vec2(12.,14.));
        float knuckle=hg(vec2(X-70.,Z-31.),vec2(9.,9.));
        relief+=flex*(web*(.86*lip-.48*fold-.25*small)+2.6*lens+2.72*mound+1.42*knuckle);
        cavity+=flex*web*(.21*fold+.08*small);
      }
      return vec2(relief,cavity)*vPalm.w;
    }
  `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    float handShadow=0.;
    {
      vec2 shape=vec2(0.);
      if(vPalm.x>.001&&vPalm.w>0.)shape=handProfile(vPalm.xyz,vFinger);
      float h=.001*shape.x;
      vec3 tx=-dFdx(vViewPosition),ty=-dFdy(vViewPosition);
      vec3 gx=cross(ty,normal),gy=cross(normal,tx);
      float area=dot(tx,gx);
      vec3 slope=gx*dFdx(h)+gy*dFdy(h);
      float size=max(length(tx),length(ty))*1000.;
      float weight=(1.-smoothstep(1.35,3.4,size))*smoothstep(.07,.38,abs(dot(normal,normalize(vViewPosition))));
      normal=normalize(normal-weight*sign(area)*slope/max(1.e-12,sqrt(area*area+3.8*dot(slope,slope))));
      handShadow=weight*clamp(shape.y,-.20,.24);
    }`).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    reflectedLight.indirectDiffuse*=1.-handShadow;
    reflectedLight.directDiffuse*=1.-.85*handShadow;`)
}
