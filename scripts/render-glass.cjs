// Rendu du verre (app/verre.jpg) : rubans de verre torsadés, lancer de rayons avec
// réfraction par longueur d'onde (dispersion), éclairage studio sur fond noir.
//   npx electron scripts/render-glass.cjs sortie.jpg [largeur] [échantillons] [variante]
const { app, BrowserWindow } = require('electron')
const fs = require('fs')
const a = process.argv.slice(process.argv.findIndex(x => x.endsWith('render-glass.cjs')) + 1)
const out = a[0], W = +(a[1] || 900), SPP = +(a[2] || 64), V = +(a[3] || 0)

const frag = `#version 300 es
precision highp float; precision highp int;
uniform vec2 R; uniform int F; uniform float V; uniform sampler2D prev; out vec4 o;
uint st; float rnd(){st=st*747796405u+2891336453u;uint w=((st>>((st>>28u)+4u))^st)*277803737u;w=(w>>22u)^w;return float(w)/4294967296.;}
mat2 rot(float t){float c=cos(t),s=sin(t);return mat2(c,-s,s,c);}
const float TILT=.62;
// Un ruban : section fine et arrondie, qui ondule et se tord sur sa longueur.
float ribbon(vec3 p,float off,float dep,float wid,float th,float ph,float tw){
  float s=p.x;
  vec2 c=vec2(off+.6*sin(.42*s+ph)+.12*sin(.95*s+ph*2.),dep+.45*cos(.45*s+ph*1.7));
  float an=ph*.6+tw*s+.55*sin(.42*s+ph);
  float k=wid*(1.+.28*sin(.5*s+ph*3.));
  vec2 q=rot(an)*(p.yz-c);
  q.y-=.22/k*(q.x*q.x)-.08*k;
  // section en lentille : épaisse au centre, douce sur les bords
  float e=th*(.45+.55*sqrt(max(1.-min(q.x*q.x/(k*k),1.),0.)));
  vec2 d=vec2(max(abs(q.x)-k,0.),q.y);
  return (length(d)-e)*.42;
}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*h*k/6.;}
float map(vec3 p){
  p.xy=rot(TILT)*p.xy;
  float d=ribbon(p,-2.3,.3,.75,.17,.3+V,.22);
  d=smin(d,ribbon(p,-1.0,-.7,.95,.22,1.9+V*1.3,.18),.16);
  d=smin(d,ribbon(p,.4,.5,.8,.16,3.5+V*.7,.25),.16);
  d=smin(d,ribbon(p,1.6,-.6,1.0,.24,5.1+V*1.1,.16),.16);
  return smin(d,ribbon(p,2.8,.4,.7,.15,6.3+V*.9,.24),.16);
}
vec3 nrm(vec3 p){vec2 e=vec2(.0012,-.0012);return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));}
float strip(vec3 d,vec3 n,float off,float w,vec3 t,float lo,float hi){
  float x=abs(dot(d,normalize(n))-off),y=dot(d,normalize(t));
  return smoothstep(w,w*.55,x)*smoothstep(lo,lo+.25,y)*smoothstep(hi,hi-.25,y);
}
// Le studio : quelques néons étroits et deux grands réflecteurs très faibles.
float sky(vec3 d){
  float l=0.;
  l+=7.*strip(d,vec3(.8,.6,.25),.42,.045,vec3(-.6,.8,0.),-.8,.9);
  l+=4.*strip(d,vec3(-.5,.85,.1),.55,.03,vec3(.85,.5,0.),-.9,.7);
  l+=5.*strip(d,vec3(.3,-.95,-.2),.62,.05,vec3(.95,.3,0.),-.7,.9);
  l+=2.5*strip(d,vec3(1.,-.2,.4),-.66,.05,vec3(.2,1.,0.),-.9,.9);
  l+=.07*smoothstep(.35,1.,dot(d,normalize(vec3(.5,.8,.55))));
  l+=.05*smoothstep(.3,1.,dot(d,normalize(vec3(-.7,-.4,-.5))));
  return l;
}
vec3 spectrum(float k){ // k de 0 (rouge) à 1 (violet), somme neutre
  vec3 c=vec3(exp(-pow((k-.16)/.17,2.))+.28*exp(-pow((k-.97)/.10,2.)),exp(-pow((k-.45)/.17,2.)),exp(-pow((k-.78)/.17,2.)));
  return c/vec3(.302,.300,.278);
}
vec3 sampleRay(vec2 f){
  vec2 uv=(f-.5*R)/R.y;
  vec3 ro=vec3(uv*4.6,7.),rd=normalize(vec3(uv*.22,-1.));
  float k=rnd(),ior=1.40+.17*k*k+.05*k; float T=1.; bool inside=false,hit=false;
  for(int b=0;b<14;b++){
    float t=.004; bool h=false; float sg=inside?-1.:1.;
    for(int i=0;i<420;i++){float d=sg*map(ro+rd*t);if(d<.0005){h=true;break;}t+=max(d,.0008);if(t>14.)break;}
    if(!h)break;
    hit=true; ro+=rd*t; vec3 n=nrm(ro)*sg;
    if(inside)T*=exp(-.10*t);
    float eta=inside?ior:1./ior,c=clamp(-dot(rd,n),0.,1.),s2=eta*eta*(1.-c*c),Fr=1.;
    if(s2<1.){float ct=sqrt(1.-s2),n1=inside?ior:1.,n2=inside?1.:ior;
      float rs=(n1*c-n2*ct)/(n1*c+n2*ct),rp=(n1*ct-n2*c)/(n1*ct+n2*c);Fr=.5*(rs*rs+rp*rp);}
    if(rnd()<Fr){rd=reflect(rd,n);ro+=n*.003;}
    else{rd=normalize(refract(rd,n,eta));ro-=n*.003;inside=!inside;}
  }
  if(!hit)return vec3(0.);
  return spectrum(k)*min(T*sky(rd),9.);
}
void main(){
  st=uint(gl_FragCoord.x)*1973u+uint(gl_FragCoord.y)*9277u+uint(F)*26699u+1u; rnd();rnd();
  vec3 c=vec3(0.); for(int i=0;i<2;i++)c+=sampleRay(gl_FragCoord.xy+vec2(rnd(),rnd())-.5);
  o=texelFetch(prev,ivec2(gl_FragCoord.xy),0)+vec4(c,2.);
}`
const show = `#version 300 es
precision highp float; uniform sampler2D prev; uniform vec2 R; out vec4 o;
vec3 at(ivec2 p){vec4 v=texelFetch(prev,clamp(p,ivec2(0),ivec2(R)-1),0);return v.rgb/v.a;}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec3 c=at(p);
  // léger halo, comme une vraie optique
  vec3 g=vec3(0.);float n=0.;float u=R.y/1000.;for(int i=-6;i<=6;i++)for(int j=-6;j<=6;j++){float w=exp(-float(i*i+j*j)/14.);g+=w*min(at(p+ivec2(vec2(i,j)*3.*u)),3.);n+=w;}
  c=c*.93+.07*g/n;
  float l=dot(c,vec3(.3,.55,.15)); c=mix(vec3(l),c,.86);
  c=c*.98/(1.+.5*c); c=pow(clamp(c,0.,1.),vec3(1./2.05));
  o=vec4(smoothstep(0.,1.,c)*.45+c*.55,1.);}`

async function render(frag, show, W, H, SPP, V) {
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('webgl2', { preserveDrawingBuffer: true, powerPreference: 'high-performance' })
  if (!g.getExtension('EXT_color_buffer_float')) return 'ERR float'
  const prog = fs => {
    const p = g.createProgram()
    for (const [t, s] of [[g.VERTEX_SHADER, '#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID==1?3:-1,gl_VertexID==2?3:-1),0.,1.);}'], [g.FRAGMENT_SHADER, fs]]) {
      const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o)
      if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(o))
      g.attachShader(p, o)
    }
    g.linkProgram(p); return p
  }
  const p1 = prog(frag), p2 = prog(show)
  const buf = [0, 1].map(() => {
    const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA32F, W, H)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST)
    const f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0)
    return { t, f }
  })
  g.viewport(0, 0, W, H); g.useProgram(p1)
  const loc = n => g.getUniformLocation(p1, n)
  g.uniform2f(loc('R'), W, H); g.uniform1f(loc('V'), V)
  g.enable(g.SCISSOR_TEST)
  const n = SPP / 2, T = 4
  for (let i = 0; i < n; i++) {
    g.bindTexture(g.TEXTURE_2D, buf[i % 2].t); g.bindFramebuffer(g.FRAMEBUFFER, buf[1 - i % 2].f); g.uniform1i(loc('F'), i)
    for (let k = 0; k < T; k++) { g.scissor(0, Math.floor(H * k / T), W, Math.ceil(H / T)); g.drawArrays(g.TRIANGLES, 0, 3); g.readPixels(0, Math.floor(H * k / T), 1, 1, g.RGBA, g.FLOAT, new Float32Array(4)) }
    if (i % 4 === 0) await new Promise(r => setTimeout(r))
  }
  g.disable(g.SCISSOR_TEST); g.useProgram(p2); g.uniform2f(g.getUniformLocation(p2, 'R'), W, H)
  g.bindTexture(g.TEXTURE_2D, buf[n % 2].t); g.bindFramebuffer(g.FRAMEBUFFER, null); g.drawArrays(g.TRIANGLES, 0, 3)
  return c.toDataURL('image/jpeg', .93)
}
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } })
  await w.loadURL('data:text/html,<body></body>')
  try {
    const t = Date.now()
    const url = await w.webContents.executeJavaScript(`(${render})(${JSON.stringify(frag)},${JSON.stringify(show)},${W},${Math.round(W * .5)},${SPP},${V}).catch(e=>'ERR '+e.message)`)
    if (!url.startsWith('data:')) { console.log(url); return app.exit(1) }
    fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); console.log('ok', (Date.now() - t) / 1000, 's')
  } catch (e) { console.log(e) }
  app.quit()
})
