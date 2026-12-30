import * as THREE from 'three';

/** A reduced GPU budget for smaller/touch screens and entry-level hardware. */
export function sceneBudget(width: number, coarse: boolean, cores: number, dpr: number) {
  const compact = coarse || width <= 820 || (cores > 0 && cores <= 4);
  return { compact, pixelRatio: Math.min(dpr || 1, compact ? 1.35 : 1.75), fps: compact ? 30 : 60 };
}
/** Nearly face-on for touch: keep the edge coordinates inside a narrow canvas. */
export function chartCameraPosition(compact: boolean): [number, number, number] {
  return compact ? [.65, 23, 7] : [7, 18, 12];
}
export function chartFrustum(width: number, height: number, compact: boolean) {
  const aspect = Math.max(1,width)/Math.max(1,height);
  const h = Math.max(compact ? 13.5 : 13.4, (compact ? 13.8 : 16.1)/aspect);
  return { width: h * aspect, height: h };
}
/** A single opaque GPU surface: crossing swells, Fresnel sky reflection and antialiased chart. */
export function createChartOcean(pitch: number, count: number) {
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: {value:0}, uPitch:{value:pitch}, uExtent:{value:pitch*count*.5} },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position,1.);
        vWorld=world.xyz; gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader: `
      uniform float uTime,uPitch,uExtent;
      varying vec3 vWorld;
      void main(){
        vec2 p=vWorld.xz; float t=uTime;
        float a=dot(p,vec2(.65,.23))+t*.58, b=dot(p,vec2(-.35,1.10))-t*.43;
        float c=dot(p,vec2(2.4,4.7))+.65*sin(a)-t*.83, d=dot(p,vec2(6.7,-3.2))+.75*sin(b)+t*.95;
        vec2 slope=.15*vec2(.65,.23)*cos(a)+.085*vec2(-.35,1.1)*cos(b)+.024*vec2(2.4,4.7)*cos(c)+.009*vec2(6.7,-3.2)*cos(d);
        vec3 n=normalize(vec3(-slope.x,1.,-slope.y)), eye=normalize(cameraPosition-vWorld), r=reflect(-eye,n);
        float fres=.07+.93*pow(1.-max(dot(eye,n),0.),4.);
        vec3 sky=mix(vec3(.58,.68,.69),vec3(.075,.22,.38),smoothstep(.0,.85,r.y));
        float chart=1.-smoothstep(uExtent-.025,uExtent+.025,max(abs(p.x),abs(p.y)));
        float swell=.5+.5*sin(a+.45*sin(b));
        vec3 sea=mix(mix(vec3(.009,.051,.073),vec3(.023,.16,.17),swell*.52+chart*.36),sky,fres*.87);
        sea+=vec3(.94,.77,.48)*pow(max(dot(r,normalize(vec3(-.36,.74,-.49))),0.),32.)*.21;
        vec2 grid=(p+uExtent)/uPitch;
        vec2 edge=abs(fract(grid+.5)-.5)/max(fwidth(grid),vec2(.0001));
        sea=mix(sea,vec3(.29,.64,.65),chart*(1.-smoothstep(.3,1.2,min(edge.x,edge.y)))*.53);
        float border=abs(max(abs(p.x),abs(p.y))-uExtent);
        sea=mix(sea,vec3(.68,.46,.20),1.-smoothstep(.035,.035+max(fwidth(border),.006),border));
        gl_FragColor=vec4(sea,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const sea=new THREE.Mesh(new THREE.PlaneGeometry(130,130),material);
  sea.name='Tidal chart'; sea.rotation.x=-Math.PI/2; sea.position.y=-.12;
  return sea;
}
