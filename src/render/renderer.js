// ---------------------------------------------------------------------------
// render/renderer.js — three.js pipeline, sky, lighting, post
//
// Weather: overcast 10/10 cloud, 3 m/s wind from the west, haze. The sky is a
// shader dome with a sun disc that moves with the D-Day clock; the fog is
// exponential and tinted sea-grey. Renderer: ACES tonemapping, soft shadows,
// and a cheap filmic grade applied as a full-screen three.js ShaderPass
// (no external postprocessing dependency — keeps the bundle small).
// ---------------------------------------------------------------------------
import * as THREE from 'three';

export class Renderer {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({
      antialias: true, powerPreference: 'high-performance', alpha: false,
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    this.canvas = this.renderer.domElement;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x9aa6a6, 0.00055);
    this.camera = new THREE.PerspectiveCamera(48, container.clientWidth / container.clientHeight, 0.5, 9000);
    this.camera.position.set(60, 95, -240);

    this._buildSky();
    this._buildLights();
    this._buildWater();
    this._buildGrade();

    this.clock = new THREE.Clock();
    this.frame = 0;
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
  }

  _buildSky() {
    const geo = new THREE.SphereGeometry(8000, 32, 16);
    this.skyUniforms = {
      uTop: { value: new THREE.Color(0x4b5a63) },
      uBottom: { value: new THREE.Color(0xa7b0ad) },
      uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.2) },
      uSunColor: { value: new THREE.Color(0xfff2d0) },
      uSunStrength: { value: 0.4 },
      uHaze: { value: 0.6 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */`
        varying vec3 vWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uTop, uBottom, uSunColor;
        uniform vec3 uSunDir;
        uniform float uSunStrength, uHaze;
        varying vec3 vWorld;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float noise(vec2 p){
          vec2 i = floor(p), f = fract(p);
          float a = hash(i), b = hash(i+vec2(1,0)), c = hash(i+vec2(0,1)), d = hash(i+vec2(1,1));
          vec2 u = f*f*(3.0-2.0*f);
          return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
        }
        float fbm(vec2 p){
          float v = 0.0, a = 0.5;
          for (int i=0;i<5;i++){ v += a*noise(p); p *= 2.03; a *= 0.5; }
          return v;
        }
        void main(){
          vec3 dir = normalize(vWorld);
          float h = clamp(dir.y*1.2, 0.0, 1.0);
          vec3 sky = mix(uBottom, uTop, pow(h, 0.75));
          // overcast cloud deck
          vec2 uv = dir.xz / max(0.08, dir.y + 0.25) * 0.6;
          float cl = fbm(uv * 2.2 + 4.0);
          float cloud = smoothstep(0.35, 0.85, cl) * smoothstep(0.0, 0.25, dir.y);
          sky = mix(sky, vec3(0.68,0.70,0.70), cloud * 0.55);
          // sun glow through haze
          float sd = max(0.0, dot(dir, normalize(uSunDir)));
          sky += uSunColor * pow(sd, 160.0) * 1.4 * uSunStrength;
          sky += uSunColor * pow(sd, 8.0) * 0.16 * uSunStrength;
          // horizon haze
          float haze = pow(1.0 - abs(dir.y), 6.0) * uHaze;
          sky = mix(sky, vec3(0.66,0.69,0.68), haze*0.6);
          gl_FragColor = vec4(sky, 1.0);
        }`,
    });
    this.sky = new THREE.Mesh(geo, mat);
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
  }

  _buildLights() {
    this.hemi = new THREE.HemisphereLight(0xb6c3c6, 0x5a5142, 0.7);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0dc, 2.0);
    this.sun.position.set(400, 620, -300);
    this.sun.castShadow = true;
    const s = 620;
    this.sun.shadow.camera.left = -s;
    this.sun.shadow.camera.right = s;
    this.sun.shadow.camera.top = s;
    this.sun.shadow.camera.bottom = -s;
    this.sun.shadow.camera.near = 40;
    this.sun.shadow.camera.far = 2000;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.45;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.fill = new THREE.DirectionalLight(0x8fa8bd, 0.35);
    this.fill.position.set(-400, 200, 600);
    this.scene.add(this.fill);
  }

  _buildWater() {
    // animated normal-ish plane handled by the sea mesh in terrain.js; here we
    // add a reflectivity hint via an environment map generated from the sky
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 12), this.sky.material.clone()));
    this.envMap = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();
  }

  _buildGrade() {
    // full-screen grade as a final quad: desaturate, cool the shadows, add grain + vignette
    this.gradeScene = new THREE.Scene();
    this.gradeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.gradeUniforms = {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uGrain: { value: 0.06 },
      uVignette: { value: 0.34 },
      uDesat: { value: 0.22 },
    };
    const quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: this.gradeUniforms,
        vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
        fragmentShader: /* glsl */`
          uniform sampler2D tDiffuse; uniform float uTime, uGrain, uVignette, uDesat;
          varying vec2 vUv;
          float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
          void main(){
            vec3 c = texture2D(tDiffuse, vUv).rgb;
            float l = dot(c, vec3(0.299,0.587,0.114));
            c = mix(c, vec3(l), uDesat);
            // cool shadows, warm highlights
            c = mix(c, c * vec3(0.92,0.98,1.06), smoothstep(0.6,0.0,l));
            c = mix(c, c * vec3(1.06,1.0,0.92), smoothstep(0.55,1.0,l));
            // vignette
            vec2 q = vUv - 0.5;
            float v = 1.0 - dot(q,q) * uVignette * 2.2;
            c *= v;
            // grain
            float g = hash(vUv * 800.0 + uTime) - 0.5;
            c += g * uGrain;
            gl_FragColor = vec4(c, 1.0);
          }`,
        depthTest: false, depthWrite: false,
      }),
    );
    quad.frustumCulled = false;
    this.gradeScene.add(quad);
    this.rt = new THREE.WebGLRenderTarget(1, 1, {
      format: THREE.RGBAFormat, type: THREE.HalfFloatType, samples: 2,
    });
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const dpr = this.renderer.getPixelRatio();
    this.rt.setSize(Math.floor(w * dpr), Math.floor(h * dpr));
  }

  setSky(sun) {
    const dir = new THREE.Vector3(
      Math.cos(sun.azimuth) * Math.cos(sun.elevation * 1.2),
      Math.sin(sun.elevation * 1.2) + 0.06,
      Math.sin(sun.azimuth) * Math.cos(sun.elevation * 1.2),
    ).normalize();
    this.skyUniforms.uSunDir.value.copy(dir);
    this.skyUniforms.uSunStrength.value = 0.25 + sun.elevation * 0.9;
    const dawn = Math.max(0, 1 - sun.elevation * 3);
    this.skyUniforms.uTop.value.setRGB(0.20 + 0.09 * (1 - dawn), 0.25 + 0.10 * (1 - dawn), 0.28 + 0.08 * (1 - dawn));
    this.skyUniforms.uBottom.value.setRGB(0.55 + 0.13 * (1 - dawn), 0.58 + 0.10 * (1 - dawn), 0.58 + 0.08 * (1 - dawn));
    this.skyUniforms.uHaze.value = 0.75;

    // lights
    this.sun.position.copy(dir.clone().multiplyScalar(900));
    this.sun.intensity = sun.sun * 2.05;
    this.sun.color.setRGB(1.0, 0.93 - 0.1 * dawn, 0.82 - 0.25 * dawn);
    this.hemi.intensity = 0.35 + sun.ambient * 0.55;
    this.hemi.color.setRGB(0.62 + 0.08 * (1 - dawn), 0.70, 0.74);
    this.scene.fog.density = 0.00075 - sun.elevation * 0.00024;
    this.scene.fog.color.setRGB(0.58 + 0.1 * dawn, 0.62, 0.63);
    this.renderer.toneMappingExposure = 0.85 + sun.elevation * 0.35;
  }

  setCameraMode(mode, target) {
    this.cameraMode = mode;
    this.cameraTarget = target;
  }

  render(dt) {
    this.frame++;
    this.gradeUniforms.uTime.value += dt;
    // draw scene to target
    this.renderer.setRenderTarget(this.rt);
    this.renderer.render(this.scene, this.camera);
    // grade to screen
    this.gradeUniforms.tDiffuse.value = this.rt.texture;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.gradeScene, this.gradeCam);
  }
}
