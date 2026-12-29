import {
  BufferAttribute, BufferGeometry, BackSide, Color, DataTexture, DepthTexture, GLSL3, LessEqualCompare, LinearFilter,
  LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter, OrthographicCamera, RepeatWrapping, RGBAFormat, ShaderMaterial,
  SphereGeometry, UnsignedByteType, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderTarget,
} from 'three'

/** Fibre (R), wash (G), fine speckle (B) and a torn-edge noise (A), tiling. */
export function createGrain(size = 256) {
  const data = new Uint8Array(size * size * 4)
  let s = 7
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const field = (cells) => {
    const g = Float32Array.from({ length: cells * cells }, rnd)
    return (x, y) => {
      const fx = (x / size) * cells, fy = (y / size) * cells
      const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0
      const u = tx * tx * (3 - 2 * tx), v = ty * ty * (3 - 2 * ty)
      const at = (i, j) => g[((j + cells) % cells) * cells + ((i + cells) % cells)]
      return (at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u) * (1 - v) + (at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u) * v
    }
  }
  const a = field(8), b = field(16), c = field(32), d = field(64)
  const fibre = new Float32Array(size * size).fill(0.5)
  for (let i = 0; i < 1500; i++) {
    let x = rnd() * size, y = rnd() * size, t = rnd() * 6.28
    const k = (rnd() - 0.45) * 0.34, len = 6 + rnd() * 26
    for (let j = 0; j < len; j++) {
      const q = ((y | 0) + size) % size * size + ((x | 0) + size) % size
      fibre[q] += k
      t += (rnd() - 0.5) * 0.35; x += Math.cos(t); y += Math.sin(t)
    }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4
    data[i] = Math.max(0, Math.min(255, (fibre[y * size + x] * 0.7 + 0.3 * rnd()) * 255))
    data[i + 1] = (a(x, y) * 0.5 + b(x, y) * 0.3 + c(x, y) * 0.2) * 255
    data[i + 2] = rnd() * 255
    data[i + 3] = (b(x, y) * 0.5 + c(x, y) * 0.3 + d(x, y) * 0.2) * 255
  }
  const t = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType)
  t.wrapS = t.wrapT = RepeatWrapping
  t.minFilter = LinearMipmapLinearFilter
  t.magFilter = LinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

const SKY_FN = /* glsl */ `
uniform vec3 uSkyTop, uSkyMid, uSkyLow, uSunGlow;
uniform vec3 uSunView;
vec3 skyBase(vec3 d){
  float h = clamp(d.y, -0.05, 1.0);
  vec3 c = mix(uSkyLow, uSkyMid, smoothstep(0.0, 0.2, h));
  c = mix(c, uSkyTop, smoothstep(0.14, 0.62, h));
  float s = max(dot(normalize(vec3(d.x, d.y*1.2, d.z)), uSunView), 0.0);
  float s2 = s*s, s5 = s2*s2*s, s10 = s5*s5, s20 = s10*s10;
  c += uSunGlow * (s5*0.34 + s20*s20*0.4);
  return c;
}
vec3 finish(vec3 c){
  c = c*(1.0+c*0.10)/(1.0+c*0.28);
  return pow(clamp(c,0.0,1.0), vec3(1.0/2.2));
}
`

const PAPER_VERT = /* glsl */ `
in vec4 aCol; in vec4 aUv; in vec4 aFx;
uniform vec4 uBend; uniform float uTime; uniform mat4 uShadowM; uniform vec3 uCam;
flat out float vStill;
#ifdef FLEX
uniform vec4 uFlex;
#endif
out vec3 vN; out vec4 vCol; out vec4 vUv; flat out vec4 vFx; out vec3 vW; out vec4 vSh; out float vD;
#ifdef USE_INSTANCING
in vec3 aTint;
#endif
void main(){
  vec3 p = position;
  mat4 M = modelMatrix;
  vStill = 1.0;
#ifdef BODY
  vStill = 0.0;
#endif
#ifdef FLEX
  // the wings bend with the load on them, and the tips shiver
  float reach = p.x*p.x;
  p.y += reach*uFlex.x + reach*sin(uTime*uFlex.z + sign(p.x)*0.9 - p.z*1.7)*uFlex.y;
  p.y += p.x*uFlex.w*max(p.z, 0.0)*0.5;
  vStill = 0.0;
#endif
  vCol = vec4(pow(aCol.rgb, vec3(2.2)), aCol.a);
#ifdef USE_INSTANCING
  M = modelMatrix * instanceMatrix;
  vStill = 0.0;
  vCol.rgb *= aTint;
#endif
  vec4 w = M * vec4(p, 1.0);
  float sw = aFx.z/255.0;
  if (sw > 0.0) {
    float t = uTime*1.7 + w.x*0.21 + w.z*0.17;
    w.x += sin(t)*sw*0.55; w.z += cos(t*0.8)*sw*0.3; w.y += sin(t*1.9)*sw*0.12;
  }
  vN = normalize(mat3(M) * normal);
  vUv = aUv; vFx = aFx; vW = w.xyz;
  vSh = uShadowM * vec4(w.xyz + vN*0.12, 1.0);
  float z = uCam.z - w.z;
  float q = max(z, 0.0);
  w.x += q*q*uBend.x; w.y -= q*q*uBend.y;
  vec4 v = viewMatrix * w;
  vD = length(v.xyz);
  gl_Position = projectionMatrix * v;
}`

const PAPER_FRAG = /* glsl */ `
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec4 vCol; in vec4 vUv; flat in vec4 vFx; in vec3 vW; in vec4 vSh; in float vD;
uniform sampler2D uGrain; uniform sampler2DShadow uShadow;
flat in float vStill;
uniform float uShadowOn, uTime, uNight, uFogK, uOpacity, uEdge, uSnow, uWet, uDeep;
uniform vec4 uPilot;
#ifdef FLEX
uniform float uRecovery;
#endif
uniform vec3 uCam, uSun, uSunCol, uAmbSky, uAmbGround, uWaterA, uWaterB, uFlash;
${SKY_FN}
layout(location=0) out vec4 outColor;
float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5453); }
float sh(vec3 c){
  vec2 t = 1.0 / vec2(textureSize(uShadow, 0));
  float s = 0.0;
  s += texture(uShadow, vec3(c.xy + t*vec2(-0.9,-0.4), c.z));
  s += texture(uShadow, vec3(c.xy + t*vec2(0.4,-0.9), c.z));
  s += texture(uShadow, vec3(c.xy + t*vec2(0.9,0.4), c.z));
  s += texture(uShadow, vec3(c.xy + t*vec2(-0.4,0.9), c.z));
  return s*0.25;
}
void main(){
  // Cut only fixed scenery between the lens and the wings. Keep the
  // ground intact on low passes and leave the shadow pass untouched.
  if (vStill > 0.5 && uPilot.w > 0.0 && vW.z > uPilot.z - uPilot.w && vW.y > uPilot.y - 0.6) {
    float along = clamp((uCam.z - vW.z) / max(0.1, uCam.z - uPilot.z), 0.0, 1.0);
    vec2 offset = vW.xy - mix(uCam.xy, uPilot.xy, along);
    float radius = 0.45 + 2.9 * along;
    if (dot(offset, offset) < radius * radius) discard;
  }
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(vW - uCam);
  vec3 base = vCol.rgb;
  float ao = vCol.a, glow = vFx.y/255.0, spec = 0.0;
  int pat = int(vFx.x + 0.5);
  vec2 uv = vUv.xy;
  float near = 1.0 - smoothstep(70.0, 190.0, vD);
  if (pat == 1) {
    vec2 cell = vec2(2.1, 2.7);
    vec2 fit = max(floor(vUv.zw/cell), vec2(1.0));
    vec2 c = vUv.zw/fit;
    vec2 id = floor(uv/c), f = fract(uv/c);
    vec2 a = abs(f - vec2(0.5, 0.53));
    float win = step(a.x, 0.24)*step(a.y, 0.29);
    float fr = step(a.x, 0.31)*step(a.y, 0.36) - win;
    float bar = win*max(step(a.x, 0.022), step(abs(f.y-0.6), 0.02));
    float lit = step(0.52, hash(id + vFx.w));
    vec3 pane = mix(vec3(0.035,0.085,0.13), vec3(1.0,0.6,0.22), lit*(0.12 + 0.88*uNight));
    pane = mix(pane, uSkyTop*0.5, (1.0-lit)*(0.25+0.3*step(0.55, f.y)));
    // the pane sits behind the sheet, so its top edge is in shade
    pane *= mix(0.55, 1.0, smoothstep(0.0, 0.16, 0.82 - f.y));
    base = mix(base, base*1.28+0.03, fr*0.8);
    base = mix(base, pane, win*(1.0-bar));
    glow = max(glow, win*(1.0-bar)*lit*uNight*0.95);
  } else if (pat == 2) {
    vec2 q = uv*vec2(1.5, 1.7); q.x += 0.5*mod(floor(q.y), 2.0);
    vec2 f = fract(q);
    float scal = smoothstep(0.0, 0.16, f.y - 0.2*abs(f.x-0.5)*2.0*abs(f.x-0.5)*2.0);
    base *= mix(1.0, mix(0.62, 1.0, scal)*(0.9+0.2*hash(floor(q)+vFx.w)), 0.35+0.65*near);
  } else if (pat == 3) {
    float f = fract(uv.y*1.4), l = hash(vec2(floor(uv.y*1.4), vFx.w));
    base *= mix(1.0, (0.86+0.2*l)*mix(0.7, 1.0, smoothstep(0.0, 0.1, f)), 0.4+0.6*near);
  } else if (pat == 4) {
    vec2 q = uv*vec2(1.0, 2.2);
    float row = floor(q.y), w = step(0.24, hash(vec2(floor(q.x*2.3 + row*7.0), row + vFx.w)));
    float ink = w*step(0.32, fract(q.y))*step(fract(q.y), 0.66);
    base = mix(base, base*0.35, ink*0.62*near);
  } else if (pat == 5) {
    vec2 q = uv*vec2(0.95, 1.9); q.x += 0.5*mod(floor(q.y), 2.0);
    vec2 f = fract(q);
    float m = smoothstep(0.0,0.07,f.x)*smoothstep(0.0,0.12,f.y);
    base *= mix(1.0, mix(0.74,1.0,m)*(0.88+0.2*hash(floor(q)+vFx.w)), 0.3+0.7*near);
  } else if (pat == 6) {
    // Rows of cut waves, each row laid over the next.
    vec2 p = vW.xz;
    float row = p.y/3.4 + 0.18*sin(p.x*0.05+uTime*0.25);
    float r0 = floor(row), f = fract(row);
    float ph = hash(vec2(r0, 3.0))*6.28;
    float crest = 0.5 + 0.5*abs(sin(p.x*0.42 + ph + uTime*(0.35+0.2*hash(vec2(r0,9.0)))));
    float up = smoothstep(0.02, 0.05, f - crest*0.42);
    float lip = smoothstep(0.0, 0.03, f-crest*0.42)*(1.0-smoothstep(0.03, 0.12, f-crest*0.42));
    float t = hash(vec2(r0, 5.0));
    vec3 a = mix(uWaterA, uWaterB, 0.25+0.5*t), b = mix(uWaterA, uWaterB, 0.25+0.5*hash(vec2(r0-1.0, 5.0)));
    base = mix(b*0.74, a, up) + lip*vec3(0.22,0.24,0.22)*near;
    float wide = texture(uGrain, p*0.006 + uTime*0.002).g;
    base = mix(mix(uWaterA, uWaterB, wide), base, 0.25+0.75*near);
    // foil flecks on the sun's path
    vec3 R = reflect(V, vec3(0.0,1.0,0.0));
    float path = pow(max(dot(normalize(vec3(R.x, R.y*0.55, R.z)), uSunView), 0.0), 26.0);
    vec2 gq = p*vec2(1.7, 0.95); gq.x += 0.5*mod(floor(gq.y),2.0); vec2 g = floor(gq); vec2 gf = abs(fract(gq)-0.5); float tw = hash(g); float gem = step(gf.x+gf.y, 0.18+0.3*tw);
    float fleck = step(0.62, fract(tw*7.0 + uTime*(0.25+tw*0.3)))*step(0.3, tw)*gem;
    spec = path*(0.18 + 1.5*fleck);
    // Each strip of water catches a slightly different piece of sky.
    vec3 sky = skyBase(vec3(R.x, abs(R.y) + (t - 0.5)*0.13, R.z));
    float grazing = 1.0 - abs(V.y);
    base = mix(base, sky, (0.08 + 0.22*grazing*grazing) * (0.68 + 0.32*t));
    if (uWet > 0.5) {
      // every drop leaves a ring
      vec2 rq = p*0.55; vec2 rid = floor(rq); vec2 rf = fract(rq)-0.5; float rh = hash(rid); rf -= (vec2(hash(rid+2.3), hash(rid+5.1))-0.5)*0.5;
      float rt = fract(uTime*(0.9+rh*0.5)+rh*9.0), rr = length(rf);
      base += (1.0-smoothstep(0.02, 0.05, abs(rr-rt*0.42)))*(1.0-rt)*0.16*(1.0-smoothstep(40.0, 110.0, vD));
      spec *= 0.4;
    }
    glow = 0.0;
  } else if (pat == 7) {
    vec2 q = vW.xz*0.9; vec2 id = floor(q); vec2 f = fract(q)-0.5; float r = hash(id);
    float tuft = step(0.66, r)*step(abs(f.x + (r-0.8)*1.2), 0.05 + 0.05*(0.5-f.y))*step(abs(f.y), 0.3);
    base *= 1.0 + 0.24*tuft*near;
    base *= 0.93 + 0.14*texture(uGrain, vW.xz*0.012).g;
  } else if (pat == 8) {
    vec2 q = vW.xz*vec2(0.85, 0.6); q.x += 0.5*mod(floor(q.y), 2.0); vec2 f = fract(q);
    float m = smoothstep(0.0,0.09,f.x)*smoothstep(0.0,0.12,f.y);
    base *= mix(1.0, mix(0.8,1.0,m)*(0.9+0.16*hash(floor(q))), near);
  } else if (pat == 9) {
    vec2 q = uv*0.9; q.x += 0.5*mod(floor(q.y),2.0);
    base = mix(base, base*1.6+0.08, (1.0-smoothstep(0.2,0.24,length(fract(q)-0.5)))*0.7);
  } else if (pat == 10) {
    vec2 q = floor(uv*0.7); base *= mix(0.72, 1.12, mod(q.x+q.y, 2.0));
  } else if (pat == 11) {
    base += 0.10*step(0.93, hash(floor(vW.xz*3.0)))*near;
  } else if (pat == 12) {
    base = mix(base, base*1.45+0.03, step(0.5, fract(uv.x*0.55)));
  } else if (pat == 13) {
    // corrugated card seen from its cut side: a flute running between two liners
    float y = vW.y*0.92, f = fract(y), s = vW.z*0.9 + vW.x*0.62, fine = 1.0 - smoothstep(26.0, 95.0, vD);
    float fl = abs(f - (0.53 + 0.33*sin(s*5.2 + floor(y)*2.4)))/(1.0 + 1.1*abs(cos(s*5.2 + floor(y)*2.4)));
    float line = 1.0 - smoothstep(0.05, 0.10, fl), liner = 1.0 - smoothstep(0.06, 0.10, min(f, 1.0-f));
    base *= mix(1.0, 0.84 + 0.27*max(line, liner), 0.25 + 0.75*fine);
    base *= 0.94 + 0.12*hash(vec2(floor(y), 7.0));
  } else if (pat == 15) {
    // rock torn from many sheets, one contour behind another
    float y = vW.y*0.62 + (texture(uGrain, vec2(vW.x*0.011, vW.z*0.011)).g - 0.5)*5.0 + texture(uGrain, vW.xy*0.02).g*1.3, f = fract(y);
    base *= mix(1.0, (0.86 + 0.26*hash(vec2(floor(y), 11.0)))*(1.0 + 0.3*(1.0-smoothstep(0.03, 0.07, f)))*(1.0 - 0.16*smoothstep(0.86, 1.0, f)), 0.45 + 0.55*near);
  } else if (pat == 16) {
    // raked sand, one ripple laid over the next
    float y = vW.z*0.30 + 0.9*sin(vW.x*0.09 + 1.7*texture(uGrain, vW.xz*0.006).g) + texture(uGrain, vW.xz*0.017).g*1.6, f = fract(y);
    base *= mix(1.0, (0.92 + 0.12*hash(vec2(floor(y), 4.0)))*(1.0 + 0.14*(1.0-smoothstep(0.03, 0.10, f)))*(1.0 - 0.13*smoothstep(0.80, 1.0, f)), 0.3 + 0.7*near);
  } else if (pat == 17) {
    // veneer: long boards, each with its own grain
    float b = floor(vW.x/11.0), v = vW.x + texture(uGrain, vec2(b*0.37, vW.z*0.004)).g*7.0, f = fract(vW.x/11.0);
    float ring = abs(fract(v*0.42 + texture(uGrain, vec2(vW.x*0.02 + b*0.3, vW.z*0.003)).a*2.6) - 0.5)*2.0;
    base *= (0.88 + 0.22*hash(vec2(b, 6.0)))*mix(1.0, 0.84 + 0.22*smoothstep(0.1, 0.9, ring), 0.35 + 0.65*near);
    base *= 1.0 - 0.3*(1.0 - smoothstep(0.004, 0.012, min(f, 1.0-f)))*near;
  } else if (pat == 14) {
    base = mix(base, base*vec3(0.78,0.86,0.97), smoothstep(0.80, 0.90, fract(uv.y*5.2))*0.8);
  }
  if ((pat == 7 || pat == 11) && N.y > 0.6) {
    // meadows are pieced together from offcuts, each with a pale cut edge
    float q = texture(uGrain, vW.xz*0.0052 + 0.37).g*7.0, k = floor(q), e2 = min(fract(q), 1.0-fract(q));
    float t = hash(vec2(k, 2.0));
    base *= mix(vec3(0.84,0.93,0.80), vec3(1.16,1.08,0.92), t);
    base *= 1.0 + 0.22*(1.0-smoothstep(0.015, 0.05, fract(q)))*near;
  }
  // snow settles on whatever faces up; rain darkens it
  if (vStill > 0.5 && pat != 6) {
    if (uSnow > 0.0) {
      float lie = smoothstep(0.42, 0.62, N.y + (texture(uGrain, vW.xz*0.05).g-0.5)*0.35)*uSnow*(1.0-glow);
      base = mix(base, vec3(0.86,0.91,0.98)*(0.93+0.14*texture(uGrain, vW.xz*0.021).g), lie*0.94);
    }
    if (uWet > 0.5) { base *= mix(1.0, 0.74, max(N.y, 0.0)*0.8+0.2); base += uSkyLow*pow(1.0-abs(dot(V,N)), 4.0)*max(N.y,0.0)*0.35; }
  }
  // sheet: fibres, wash, and the pale cut edge
  vec3 aN = abs(N);
  vec2 gp = vStill < 0.5 ? uv*1.5 : aN.y > 0.6 ? vW.xz : (aN.x > aN.z ? vW.zy : vW.xy); // on a moving sheet the grain moves with it
  vec4 g1 = texture(uGrain, gp*0.33), g2 = texture(uGrain, gp*0.043);
  base *= 1.0 + (g1.r-0.5)*0.26*near;
  base *= 0.88 + 0.24*g2.g;
  float e = 1e3;
  if (vUv.w > 0.0) { vec2 m = min(uv, vUv.zw-uv); e = min(m.x, m.y); }
  else if (vUv.w < 0.0) e = uv.y;
  float ew = uEdge*(0.045 + vD*0.0007);
  float edge = 1.0 - smoothstep(ew, ew*1.9, e + (g1.a-0.5)*ew*0.8);
  base = mix(base, mix(base*1.3, vec3(0.94,0.9,0.82), 0.42), edge*0.7*(1.0-smoothstep(120.0,260.0,vD)));
  float ndl = dot(N, uSun);
  float s = 1.0;
  if (uShadowOn > 0.5) {
    vec3 c = vSh.xyz/vSh.w*0.5+0.5;
    vec2 m = abs(c.xy-0.5);
    if (max(m.x,m.y) < 0.495 && c.z < 1.0) { c.z -= 0.0009; s = mix(sh(c), 1.0, smoothstep(0.42,0.495,max(m.x,m.y))); }
  }
  float d = max(ndl, 0.0)*s;
  float thru = max(-ndl, 0.0)*0.22;
  vec3 amb = mix(uAmbGround, uAmbSky, N.y*0.5+0.5);
  float aoN = mix(0.55, 1.0, ao);
  vec3 col = base*(amb*aoN + uSunCol*(d + thru*aoN));
  if (uDeep > 0.01) {
    // light through moving water: bright threads wherever two slow waves agree
    vec2 q = vW.xz*0.021 + vec2(vW.y*0.004);
    float a = texture(uGrain, q + vec2(uTime*0.006, uTime*0.004)).g, b = texture(uGrain, q*1.27 + vec2(0.37 - uTime*0.005, uTime*0.003)).g;
    float web = 1.0 - smoothstep(0.0, 0.05, abs(a - b)), soft = 1.0 - smoothstep(0.0, 0.20, abs(a - b));
    col += base*uSunCol*(web*0.46 + soft*0.12)*max(N.y*0.8 + 0.2, 0.0)*s*uDeep*(1.0 - smoothstep(70.0, 170.0, vD));
    col *= mix(vec3(1.0), vec3(0.96, 1.0, 1.02), uDeep);
  }
  float rim = 1.0-abs(dot(V,N)); rim *= rim*rim;
  col += base*uSunGlow*rim*0.25*max(dot(V,uSunView),0.0);
  col += spec*uSunGlow*1.8*mix(1.0, s, 0.6);
  col = mix(col, vCol.rgb*0.0 + base*2.1 + 0.04, glow);
#ifdef FLEX
  // A soft sky bounce keeps the folds readable in cast shadow and at night.
  float fill = (0.09 + 0.26*uNight + 0.16*(1.0-s)) * (0.45 + 0.55*abs(N.y));
  col += base * fill * vec3(1.0, 0.96, 0.89);
  col += uRecovery * (0.13 + 0.42*edge + 0.24*rim) * vec3(1.0, 0.50, 0.14);
  col += edge * (0.06 + rim*0.24) * mix(vec3(1.0,0.83,0.59), vec3(0.70,0.87,1.0), uNight);
#endif
  col += uFlash*base;
  float f = 1.0 - exp(-pow(vD*uFogK, 1.7));
  if (f > 0.004) col = mix(col, skyBase(vec3(V.x, max(V.y, 0.015), V.z)), clamp(f, 0.0, 1.0)); // up close there is no haze to work out
  outColor = vec4(finish(col), uOpacity);
}`

const DEPTH_VERT = /* glsl */ `
in vec4 aFx; uniform float uTime;
void main(){
  mat4 M = modelMatrix;
#ifdef USE_INSTANCING
  M = modelMatrix * instanceMatrix;
#endif
  vec4 w = M * vec4(position, 1.0);
  float sw = aFx.z/255.0;
  float t = uTime*1.7 + w.x*0.21 + w.z*0.17;
  w.x += sin(t)*sw*0.55; w.z += cos(t*0.8)*sw*0.3;
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const SKY_VERT = /* glsl */ `
out vec3 vDir;
void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`

const SKY_FRAG = /* glsl */ `
precision highp float;
in vec3 vDir;
uniform sampler2D uGrain;
uniform vec3 uWaterB, uSunDisc, uCloud, uCloudShade, uRidge0, uRidge1, uRidge2, uRidge3;
uniform vec4 uRidgeKind; // peaks, dunes, blocks, height
uniform vec3 uFloorLight; uniform float uDeep, uTime, uStars, uAurora, uClouds, uMoon, uHorizon;
uniform vec2 uScroll;
${SKY_FN}
layout(location=0) out vec4 outColor;
float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5453); }
float n1(float x){ float i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f); return mix(hash(vec2(i,1.7)), hash(vec2(i+1.0,1.7)), f); }
float tri(float x){ return abs(fract(x)-0.5)*2.0; }
float peaks(float x){ float i=floor(x), f=fract(x); return mix(hash(vec2(i,4.0)), hash(vec2(i+1.0,4.0)), f); }
float ridge(float a, float k){
  float p = peaks(a*7.0+k*13.0)*0.65 + peaks(a*17.0+k*5.0)*0.35;
  float d = n1(a*4.0+k*9.0)*0.7 + n1(a*9.0+k*3.0)*0.3;
  float b = hash(vec2(floor(a*30.0+k*11.0), k))*0.75 + 0.12;
  return p*uRidgeKind.x + d*uRidgeKind.y + b*uRidgeKind.z;
}
// One bank of clouds: stacked round-topped sheets, each casting on the one behind.
float puff(float x, float s){ float i=floor(x), m=0.0; for(int j=-1;j<=1;j++){ float c=i+float(j)+0.5; float r=0.45+0.5*hash(vec2(c,s)); float q=(x-c)/(0.75); m=max(m, r*sqrt(max(0.0,1.0-q*q))); } return m; }
void cloudBank(inout vec3 c, vec3 d, float el, float az, float base, float size, float seed, float amt){
  if (amt <= 0.0) return;
  float y = (el-base)*size*0.55;
  if (y < -0.05 || y > 1.3) return; // nowhere near this bank
  float x = az*size + uScroll.x*size*0.35 + uTime*0.004*size;
  // a heavy sky has more cloud in it, not taller cloud
  float mask = smoothstep(0.36, 0.7, n1(x*0.23 + seed*7.0) + max(0.0, amt-1.0)*0.22);
  float h = max(0.0, puff(x, seed)*mask*min(amt, 1.2) - 0.13);
  float in_ = step(0.0, y)*step(y, h);
  float drop = step(0.0, y+0.05)*(1.0-smoothstep(h, h+0.22, y))*smoothstep(0.0,0.14,h);
  c = mix(c, c*0.86, drop*(1.0-in_)*0.55);
  if (in_ > 0.5) {
    float rimm = 1.0 - smoothstep(0.0, 0.10, h - y);
    float g = texture(uGrain, vec2(az*3.0, el*3.0)).g;
    vec3 k = mix(uCloudShade, uCloud, clamp(y/max(h,0.001)*0.7+0.35 + (g-0.5)*0.4, 0.0, 1.0));
    float facing = max(dot(d,uSunView),0.0);
    k += rimm*0.10 + uSunGlow*pow(facing, 7.0)*(0.23 + rimm*0.85);
    c = mix(c, k, 0.94);
  }
}
void main(){
  vec3 d = normalize(vDir);
  float el = d.y + uHorizon + uScroll.y, az = atan(d.x, -d.z);
  vec3 c = skyBase(d);
  // under the horizon the haze turns into whatever the land is lying on
  vec3 low = el < 0.0 ? mix(skyBase(vec3(d.x, 0.015, d.z)), uWaterB*uFloorLight, (1.0-smoothstep(-0.20,-0.02,el))*0.8) : vec3(0.0);
  if (el < -0.03) { outColor = vec4(finish(low), 1.0); return; }
  vec4 g = texture(uGrain, vec2(az*1.3, d.y*1.6)*1.7);
  c *= 0.965 + 0.07*g.g + (g.r-0.5)*0.05;
  if (uStars > 0.01 && d.y > 0.0) {
    vec2 q = vec2(az*26.0/max(0.35,sqrt(1.0-d.y*d.y)+0.2)*0.8, d.y*34.0); vec2 id=floor(q); vec2 f=fract(q)-0.5;
    float r = hash(id); vec2 o = vec2(hash(id+3.1), hash(id+7.7))-0.5; f -= o*0.5;
    float s4 = max(0.0, 1.0 - (sqrt(abs(f.x))+sqrt(abs(f.y)))*(1.3+2.6*r));
    c += uStars*step(0.62, r)*smoothstep(0.0,0.2,s4)*vec3(1.0,0.93,0.75)*(0.55+0.45*sin(uTime*(1.0+r*2.0)+r*40.0))*smoothstep(0.03,0.25,d.y);
  }
  if (uAurora > 0.01) {
    for (int i=0;i<4;i++){
      float k=float(i), x = az*(1.1+0.25*k)+k*2.1;
      float y0 = 0.20+0.075*k+0.05*sin(x*2.3+uTime*0.07+k)+0.03*sin(x*5.1-uTime*0.11);
      float hgt = 0.17+0.08*n1(x*3.0+k*5.0);
      float t = (d.y-y0)/hgt;
      float pleat = 0.72+0.28*abs(sin(x*34.0+k*2.0+sin(x*7.0)*2.0));
      float a = step(0.0,t)*pow(max(0.0,1.0-t),1.6)*pleat;
      vec3 q = mix(vec3(0.16,0.95,0.62), vec3(0.55,0.32,0.95), clamp(t*1.2+0.12*k,0.0,1.0));
      c = mix(c, c*0.5+q*0.62, a*uAurora*0.72);
      c += q*uAurora*0.35*(1.0-smoothstep(0.0,0.035,abs(t)))*0.7*pleat;
    }
  }
  if (uDeep > 0.01) {
    // shafts coming down from the surface
    float x = az*5.0 + d.y*1.8, r = n1(x*1.7 + uTime*0.09)*0.6 + n1(x*4.3 - uTime*0.07 + 9.0)*0.4;
    c += uSunGlow*smoothstep(0.45, 0.8, r)*smoothstep(-0.02, 0.45, d.y)*0.5*uDeep;
  }
  // sun or moon: a disc with two rings of paler paper
  float sd = acos(clamp(dot(d, uSunView), -1.0, 1.0));
  float ring3 = 1.0-smoothstep(0.158,0.160,sd), ring2 = 1.0-smoothstep(0.112,0.114,sd), disc = 1.0-smoothstep(0.070,0.072,sd);
  c = mix(c, c+uSunDisc*0.10, ring3); c = mix(c, c+uSunDisc*0.15, ring2);
  vec3 dc = uSunDisc*(uMoon > 0.5 ? 1.25 : 2.6)*(1.0 + (g.g-0.5)*0.25);
  if (uMoon > 0.5) { vec2 mp = vec2(az-atan(uSunView.x,-uSunView.z), d.y-uSunView.y)/0.07; float cr=0.0;
    cr += 1.0-smoothstep(0.24,0.27,length(mp-vec2(0.25,0.2))); cr += 1.0-smoothstep(0.15,0.18,length(mp-vec2(-0.35,-0.25))); cr += 1.0-smoothstep(0.1,0.13,length(mp-vec2(0.1,-0.5))); dc *= 1.0-0.14*clamp(cr,0.0,1.0); }
  c = mix(c, dc, disc);
  cloudBank(c, d, el, az, 0.36, 8.0, 1.0, 1.0*uClouds);
  cloudBank(c, d, el, az, 0.235, 11.0, 2.0, 1.0*uClouds);
  cloudBank(c, d, el, az, 0.13, 15.0, 3.0, 0.95*uClouds);
  // the hills, nearest first: whatever stands behind one that is already there need not be worked out
  if (el < 0.23*uRidgeKind.w + 0.04) {
    vec3 rc[4]; rc[0]=uRidge0; rc[1]=uRidge1; rc[2]=uRidge2; rc[3]=uRidge3;
    float dim = 1.0;
    for (int i=3;i>=0;i--){
      float k=float(i);
      float a = az*(0.8+0.22*k) + uScroll.x*(0.25+0.3*k) + k*3.7;
      float h = (0.115 - 0.020*k)*uRidgeKind.w*(0.35+ridge(a, k+1.0));
      float y = el - h + 0.012*k;
      if (y < 0.0) {
        vec4 gg = texture(uGrain, vec2(az*4.0+k, el*4.0));
        vec3 r = rc[i]*(0.93+0.14*gg.g+(gg.r-0.5)*0.08);
        r = mix(r, r*1.18+0.04, smoothstep(-0.0045, -0.001, y));
        c = mix(r, skyBase(vec3(d.x,0.02,d.z)), (1.0-smoothstep(-0.11,-0.02,y))*0.75);
        break;
      }
      dim *= 1.0 - 0.088*(1.0-smoothstep(0.0, 0.030, y));
    }
    c *= dim;
  }
  if (el < 0.0) c = mix(c, low, 1.0-smoothstep(-0.03,0.0,el));
  outColor = vec4(finish(c), 1.0);
}`

const v3 = () => ({ value: new Vector3() })
const f1 = (value = 0) => ({ value })

export function createPaperKit({ shadowSize = 2048 } = {}) {
  const grain = createGrain()
  const depthTexture = new DepthTexture(shadowSize, shadowSize, UnsignedIntType)
  depthTexture.compareFunction = LessEqualCompare
  depthTexture.minFilter = LinearFilter
  depthTexture.magFilter = LinearFilter
  const target = new WebGLRenderTarget(shadowSize, shadowSize, { depthTexture, minFilter: NearestFilter, magFilter: NearestFilter })
  const U = {
    uGrain: { value: grain }, uShadow: { value: depthTexture }, uShadowOn: f1(1), uShadowM: { value: new Matrix4() },
    uTime: f1(), uNight: f1(), uFogK: f1(0.0034), uEdge: f1(1), uSnow: f1(), uWet: f1(), uDeep: f1(),
    uPilot: { value: new Vector4(0, 0, 0, 0) },
    uBend: { value: new Vector4(0, 0.0004, 0, 0) }, uCam: v3(), uSun: v3(), uSunView: v3(),
    uSunCol: v3(), uAmbSky: v3(), uAmbGround: v3(), uSkyTop: v3(), uSkyMid: v3(), uSkyLow: v3(), uSunGlow: v3(),
    uWaterA: v3(), uWaterB: v3(), uFlash: v3(), uFloorLight: v3(),
    uSunDisc: v3(), uCloud: v3(), uCloudShade: v3(), uRidge0: v3(), uRidge1: v3(), uRidge2: v3(), uRidge3: v3(),
    uRidgeKind: { value: new Vector4(1, 0, 0, 1) }, uStars: f1(), uAurora: f1(), uClouds: f1(1), uMoon: f1(), uHorizon: f1(0.02),
    uScroll: { value: new Vector2() },
  }
  const paper = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: PAPER_VERT, fragmentShader: PAPER_FRAG, uniforms: { ...U, uOpacity: f1(1) } })
  const fold = paper.clone()
  fold.uniforms = { ...U, uOpacity: f1(1), uRecovery: f1(), uFlex: { value: new Vector4(0.03, 0.01, 11, 0) } }
  fold.defines = { FLEX: 1 }
  const body = paper.clone()
  body.uniforms = { ...U, uOpacity: f1(1) }
  body.defines = { BODY: 1 }
  const body2 = body.clone()
  body2.uniforms = { ...U, uOpacity: f1(1) }
  body2.side = 2
  const sheet = paper.clone()
  sheet.uniforms = { ...U, uOpacity: f1(1) }
  sheet.side = 2
  const veil = paper.clone()
  veil.uniforms = { ...U, uOpacity: f1(0.5) }
  veil.side = 2
  veil.transparent = true
  veil.depthWrite = false
  const depth = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: DEPTH_VERT, fragmentShader: 'precision mediump float; layout(location=0) out vec4 o; void main(){ o=vec4(1.0); }', uniforms: { uTime: U.uTime }, side: 2, colorWrite: false })
  const skyMat = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: U, side: BackSide, depthWrite: false })
  const sky = new Mesh(new SphereGeometry(1, 24, 16), skyMat)
  sky.frustumCulled = false
  sky.renderOrder = 10 // after everything solid, so nothing is painted behind a hill
  const cam = new OrthographicCamera(-62, 62, 62, -62, 1, 320)
  // The shader always holds the shadow map, so it must exist on the card even when nothing is cast into it.
  const prime = (renderer) => { renderer.setRenderTarget(target); renderer.clear(true, true, false); renderer.setRenderTarget(null) }
  return { U, grain, paper, fold, body, body2, sheet, veil, depth, sky, prime, shadow: { target, cam, size: shadowSize } }
}

/** Point the shadow camera at the stretch of world in front of the plane, snapped to whole texels so edges do not crawl. */
export function aimShadow(kit, focus) {
  const { cam, size } = kit.shadow
  const sun = kit.U.uSun.value
  cam.position.copy(focus).addScaledVector(sun, 150)
  cam.up.set(0, 0, -1)
  cam.lookAt(focus)
  cam.updateMatrixWorld()
  const texel = (cam.right - cam.left) / size
  const o = new Vector3().applyMatrix4(cam.matrixWorldInverse)
  const dx = o.x - Math.round(o.x / texel) * texel, dy = o.y - Math.round(o.y / texel) * texel
  const right = new Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new Vector3().setFromMatrixColumn(cam.matrixWorld, 1)
  cam.position.addScaledVector(right, dx).addScaledVector(up, dy)
  cam.updateMatrixWorld()
  cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
  kit.U.uShadowM.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
}

export function toGeometry(a) {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(a.pos, 3))
  g.setAttribute('normal', new BufferAttribute(a.nor, 4, true))
  g.setAttribute('aCol', new BufferAttribute(a.col, 4, true))
  g.setAttribute('aUv', new BufferAttribute(a.uv, 4))
  g.setAttribute('aFx', new BufferAttribute(a.fx, 4, false))
  return g
}

const tmp = new Color()
/** sRGB hex to a linear vector, scaled. */
export function setLinear(v, hex, k = 1) {
  tmp.setHex(hex)
  v.set(Math.pow(((hex >> 16) & 255) / 255, 2.2) * k, Math.pow(((hex >> 8) & 255) / 255, 2.2) * k, Math.pow((hex & 255) / 255, 2.2) * k)
  return v
}
