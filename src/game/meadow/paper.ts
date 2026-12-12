import * as T from 'three';
import { noise } from './shapes';

// A shallow focal band, paper grain and a plum black point common to every
// object. Keep the HUD separate so that small glyphs remain sharp.
export class PaperFinish {
  private readonly layer = new T.WebGLRenderTarget(1, 1, { samples: 2, colorSpace: T.SRGBColorSpace });
  private readonly plane = new T.PlaneGeometry(2, 2);
  private readonly lens = new T.Camera();
  private readonly pass = new T.ShaderMaterial({
    uniforms: { painting: { value: this.layer.texture }, pixel: { value: new T.Vector2() } },
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 vPos;
      void main(){vPos=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader: `
      varying vec2 vPos;
      uniform sampler2D painting;
      uniform vec2 pixel;
      ${noise}
      void main() {
        vec2 p=vPos-.5;
        float blur=smoothstep(.276,.485,abs(p.y)+.15*p.x*p.x);
        vec3 c=texture2D(painting,vPos).rgb;
        if(blur>0.001){
          vec3 tap=c*2.;
          for(int i=0; i<10; ++i){
            float t=float(i)*2.4;
            vec2 jitter=vec2(cos(t),sin(t))*sqrt(1.+float(i));
            tap+=texture2D(painting,vPos+pixel*jitter*blur).rgb;
          }
          c=tap/12.;
        }
        c=linearToOutputTexel(vec4(c,1.)).rgb;
        c=mix(vec3(.106,.064,.145),vec3(1.,.99,.985),c);
        c+=.012*(hash2(gl_FragCoord.xy)-.5)+.009*(valueNoise(gl_FragCoord.xy*vec2(.25,.46))-.5);
        c*=1.-.15*smoothstep(.18,.81,length(p));
        gl_FragColor=vec4(c,1.);
      }
    `,
  });
  private readonly screen = new T.Mesh(this.plane, this.pass);
  constructor() {
    this.screen.frustumCulled = false;
  }
  resize(renderer: T.WebGLRenderer, width: number, height: number) {
    const size = renderer.getDrawingBufferSize(new T.Vector2());
    this.layer.setSize(size.x, size.y);
    this.pass.uniforms.pixel.value.set(1 / width, 1 / height);
  }
  paint(renderer: T.WebGLRenderer, world: T.Scene, camera: T.Camera) {
    renderer.setRenderTarget(this.layer);
    renderer.render(world, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.screen, this.lens);
  }
  dispose() {
    this.layer.dispose();
    this.plane.dispose();
    this.pass.dispose();
  }
}
