import * as T from "three"
import { U } from "./paint"
import type { Quality } from "./quality"

/** Draws to an off-screen picture, then grades it: glow, film curve, a darker rim. */
export class Post {
  target: T.WebGLRenderTarget
  private scene = new T.Scene()
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private material: T.ShaderMaterial
  private mesh: T.Mesh
  /** How fast the picture rushes outward, 0 to 1. */
  rush = { value: 0 }
  /** Grain and vignette for the paper garden rather than the open valley. */
  paper = { value: 0 }
  constructor(q: Quality) {
    this.target = new T.WebGLRenderTarget(4, 4, {
      type: T.HalfFloatType,
      samples: q.samples,
      generateMipmaps: q.bloom,
      minFilter: q.bloom ? T.LinearMipmapLinearFilter : T.LinearFilter,
    })
    this.material = new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      defines: { ...(q.bloom ? { BLOOM: "" } : {}), ...(q.samples ? {} : { SOFT: "" }) },
      uniforms: {
        tMain: { value: this.target.texture },
        uSize: { value: new T.Vector2(4, 4) },
        uRush: this.rush,
        uPaper: this.paper,
        uEvening: U.uEvening,
        uNight: U.uNight,
        tBrush: U.tBrush,
      },
      vertexShader: `varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vU; uniform sampler2D tMain, tBrush; uniform vec2 uSize; uniform float uRush, uPaper, uEvening, uNight;
        vec3 bright(vec2 u, float lod, float k){ vec3 c = min(textureLod(tMain, u, lod).rgb, 4.); return max(c - k, 0.); }
        void main(){
          vec2 e = 1. / uSize; vec3 col;
          #ifdef SOFT
            // No multisampling on this machine: soften the stair-steps a little instead.
            vec3 m = texture2D(tMain, vU).rgb;
            vec3 a = texture2D(tMain, vU + e * vec2(.45, .2)).rgb, b = texture2D(tMain, vU + e * vec2(-.45, -.2)).rgb;
            vec3 c = texture2D(tMain, vU + e * vec2(-.2, .45)).rgb, d = texture2D(tMain, vU + e * vec2(.2, -.45)).rgb;
            col = m * .4 + (a + b + c + d) * .15;
          #else
            col = texture2D(tMain, vU).rgb;
          #endif
          vec2 out2 = vU - .5;
          if (uRush > .01) {
            // A different start for each pixel turns copies of an edge into a smear.
            float r = dot(out2, out2), from = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
            for (int i = 0; i < 5; i++) col += texture2D(tMain, vU - out2 * r * uRush * .1 * (float(i) + from)).rgb;
            col /= 6.;
          }
          #ifdef BLOOM
            float k = mix(.92, .7, uEvening);
            vec3 glow = bright(vU, 3., k) * .3 + bright(vU + e * 9., 4.5, k) * .25 + bright(vU - e * 9., 4.5, k) * .25 + bright(vU, 6., k * .92) * .4;
            col += glow * mix(.32, .75, uEvening);
          #endif
          // Highlights roll off instead of clipping.
          vec3 over = max(col - .74, 0.); col = min(col, .74) + .26 * (1. - exp(-over / .26));
          float g = dot(col, vec3(.2126, .7152, .0722));
          col = mix(vec3(g), col, 1.05);
          vec3 s = pow(max(col, 0.), vec3(1. / 2.2)); s = mix(s, s * s * (3. - 2. * s), .2 * (1. - uPaper * .6));
          s *= 1. - dot(out2, out2) * (.3 + uEvening * .3) * (1. - uPaper * .35);
          float grain = texture2D(tBrush, gl_FragCoord.xy / 190.).g + texture2D(tBrush, gl_FragCoord.yx / 71.).r - 1.;
          s *= 1. + grain * .035 * uPaper;
          s += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) - .5) / 255.;
          gl_FragColor = vec4(s, 1.);
        }`,
    })
    this.mesh = new T.Mesh(new T.PlaneGeometry(2, 2), this.material)
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
  }
  size(w: number, h: number) {
    this.target.setSize(w, h)
    ;(this.material.uniforms.uSize.value as T.Vector2).set(w, h)
  }
  draw(renderer: T.WebGLRenderer) {
    renderer.setRenderTarget(null)
    renderer.render(this.scene, this.camera)
  }
  dispose() {
    this.target.dispose()
    this.material.dispose()
    this.mesh.geometry.dispose()
  }
}
