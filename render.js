
/* ───────────── renderer: WebGL2, sun shadows, HDR with the Blackout film curve ───────────── */
const canvas=$('c');
const gl=canvas.getContext('webgl2',{antialias:false,powerPreference:'high-performance'});
function fail(t){$('status').textContent=t;throw new Error(t)}
if(!gl)fail('This game needs WebGL2. Use an up-to-date Chrome, Edge or Firefox with hardware acceleration on.');
if(!gl.getExtension('EXT_color_buffer_float'))fail('Your graphics driver does not support HDR rendering.');
function prog(vs,fs){
  const p=gl.createProgram();
  for(const[t,s]of[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const o=gl.createShader(t);gl.shaderSource(o,'#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DArray;precision highp sampler2DShadow;\n'+s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))fail(gl.getShaderInfoLog(o));gl.attachShader(p,o)}
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))fail(gl.getProgramInfoLog(p));
  const u={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const n=gl.getActiveUniform(p,i).name;u[n.replace('[0]','')]=gl.getUniformLocation(p,n)}
  return{p,u};
}
function mesh(data){
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
  let off=0;[3,3,2,2,1,3].forEach((n,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,56,off);off+=n*4});
  gl.bindVertexArray(null);
  let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(let i=0;i<data.length;i+=14)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],data[i+k]);hi[k]=Math.max(hi[k],data[i+k])}
  return{vao,n:data.length/14,lo,hi};
}
const WORLD_VS=`
layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec2 aUV;layout(location=3)in vec2 aLM;layout(location=4)in float aL;layout(location=5)in vec3 aC;
uniform mat4 uVP,uM,uM2;out vec3 vP,vN,vC;out vec2 vUV;flat out int vL;
void main(){vec4 w=uM*vec4(aP,1);vec3 n=mat3(uM)*aN;if(aL>7.5){w=mix(w,uM2*vec4(aP,1),aLM.x);n=normalize(mix(n,mat3(uM2)*aN,aLM.x));}
 else{vec3 sc=vec3(dot(uM[0].xyz,uM[0].xyz),dot(uM[1].xyz,uM[1].xyz),dot(uM[2].xyz,uM[2].xyz));n=mat3(uM)*(aN/max(sc,vec3(1e-9)));}
 vP=w.xyz;vN=n;vUV=aL>7.5?aUV:aUV*vec2(1.,length(uM[1].xyz));vL=int(aL+.5);vC=aC;gl_Position=uVP*w;}`;
const WORLD_FS=()=>`
in vec3 vP,vN,vC;in vec2 vUV;flat in int vL;out vec4 o;
uniform sampler2DArray uAlb,uNrm;uniform sampler2D uArmA,uArmN;uniform sampler2DShadow uSM;uniform mat4 uSMVP;
uniform vec3 uTint,uCam,uSunC,uSunDir,uMuzP,uMuzC,uMat;uniform float uWet,uFab,uTri,uTime,uNightK,uGround;uniform vec4 uW[16];uniform int uWN;
float hb(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
float nb(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hb(i),hb(i+vec2(1,0)),f.x),mix(hb(i+vec2(0,1)),hb(i+1.),f.x),f.y);}
vec3 spec(vec3 N,vec3 V,vec3 L,float rough){vec3 H=normalize(L+V);float a=max(rough*rough,.02),a2=a*a,nh=max(dot(N,H),0.),d=nh*nh*(a2-1.)+1.;
 float F=.04+.96*pow(clamp(1.-dot(V,H),0.,1.),5.);return vec3(min(a2/(3.14159*d*d),60.)*F*.25*max(dot(N,L),0.));}
float shd(vec3 w,vec3 n){vec4 q=uSMVP*vec4(w+n*.025,1);vec3 c=q.xyz*.5+.5;if(c.x<=0.||c.y<=0.||c.x>=1.||c.y>=1.||c.z>=1.)return 1.;float t=1./2048.,s=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture(uSM,vec3(c.xy+vec2(float(i),float(j))*t*1.3,c.z-.0006));return s/9.;}
void main(){
 vec3 Ng=normalize(vN);
 vec2 uv=vUV;int uDyn=1;