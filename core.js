
/* ───────────── engine core: globals the borrowed code expects, world solids, collision ───────────── */
const $=id=>document.getElementById(id);
const FLOOR=0,WALL=1,METAL=2,WOOD=3,STEEL=4,CLOTH=5,PLAIN=6,LAMP=7;
const AXES=[[0,2,1],[1,0,2],[2,0,1]];
const boxes=[];
let enemies=[],parts=[],decals=[],casings=[],eye=[0,1.6,0],time=0;
let pl={p:[0,0,0],v:[0,0,0],camYaw:0,camPitch:0,bob:0,lens:0,boots:0,stepN:0,ground:true,hp:100,dead:0};
const game={nextId:1,night:false};
const SUN=norm([.42,.72,.38]);
const HALF=90; /* the playable square */

/* quaternion helpers for physics objects */
function quatMat(p,q){const{x,y,z,w}=q;return[1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y),0, 2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x),0, 2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y),0, p[0],p[1],p[2],1]}
const yawQuat=a=>({x:0,y:Math.sin(a/2),z:0,w:Math.cos(a/2)});
const rotQ=(q,v)=>{const m=quatMat([0,0,0],q);return M.point(m,v)};

/* a solid is an oriented box or a ball, fixed to the map or riding a rigid body */
let solids=[],statics=[];
function placeSolid(s,m){
  s.m=m;const c=M.point(m,s.off);s.c=c;
  if(s.ball){s.min=[c[0]-s.r,c[1]-s.r,c[2]-s.r];s.max=[c[0]+s.r,c[1]+s.r,c[2]+s.r];return s}
  const e=[0,1,2].map(i=>Math.abs(m[i])*s.h[0]+Math.abs(m[4+i])*s.h[1]+Math.abs(m[8+i])*s.h[2]);
  s.min=sub(c,e);s.max=add(c,e);return s;
}
const toLocal=(s,p)=>{const d=sub(p,s.c),m=s.m;return[d[0]*m[0]+d[1]*m[1]+d[2]*m[2],d[0]*m[4]+d[1]*m[5]+d[2]*m[6],d[0]*m[8]+d[1]*m[9]+d[2]*m[10]]};
const dirWorld=(m,v)=>[m[0]*v[0]+m[4]*v[1]+m[8]*v[2],m[1]*v[0]+m[5]*v[1]+m[9]*v[2],m[2]*v[0]+m[6]*v[1]+m[10]*v[2]];
function pointVel(body,p){const v=body.linvel(),w=body.angvel(),c=body.worldCom(),r=[p[0]-c.x,p[1]-c.y,p[2]-c.z],k=cross([w.x,w.y,w.z],r);return[v.x+k[0],v.y+k[1],v.z+k[2]]}

/* ragdoll joint (a small sphere) against the floor and every solid; bodies and ragdolls push each other */
function collide(p,prev,r){
  const h=1/120;
  if(p[1]<r){p[1]=r;prev[0]=lerp(prev[0],p[0],.22);prev[2]=lerp(prev[2],p[2],.22);prev[1]=lerp(prev[1],p[1],.6)}
  if(Math.abs(p[0])>HALF)p[0]=Math.sign(p[0])*HALF;if(Math.abs(p[2])>HALF)p[2]=Math.sign(p[2])*HALF;
  for(let n=0;n<solids.length;n++){
    const s=solids[n],mn=s.min,mx=s.max;
    if(p[0]<=mn[0]-r||p[0]>=mx[0]+r||p[1]<=mn[1]-r||p[1]>=mx[1]+r||p[2]<=mn[2]-r||p[2]>=mx[2]+r)continue;
    let nm,pen;
    if(s.ball){const d=sub(p,s.c),L=len(d);if(L>=s.r+r)continue;nm=L>1e-5?mul(d,1/L):[0,1,0];pen=s.r+r-L}
    else{
      const q=toLocal(s,p),o=toLocal(s,prev);let best=1e9,ax=-1,sg=1;
      if(Math.abs(q[0])>=s.h[0]+r||Math.abs(q[1])>=s.h[1]+r||Math.abs(q[2])>=s.h[2]+r)continue;
      for(let i=0;i<3;i++)for(const k of[-1,1]){const face=k*(s.h[i]+r),d=Math.abs(q[i]-face)+(Math.abs(o[i]-face)>.25?.05:0);if(d<best){best=d;ax=i;sg=k}}
      pen=sg>0?s.h[ax]+r-q[ax]:q[ax]+s.h[ax]+r;nm=mul([s.m[ax*4],s.m[ax*4+1],s.m[ax*4+2]],sg);
    }
    for(let i=0;i<3;i++)p[i]+=nm[i]*pen;
    const b=s.body,vb=b?pointVel(b,p):[0,0,0];
    const vel=[(p[0]-prev[0])/h,(p[1]-prev[1])/h,(p[2]-prev[2])/h];
    const rel=sub(vel,vb),vn=dot(rel,nm);
    const tan=sub(rel,mul(nm,vn)),keep=add(mul(tan,.82),mul(nm,Math.max(vn,0)*.15));
    const out=add(vb,keep);for(let i=0;i<3;i++)prev[i]=p[i]-out[i]*h;
    if(b&&b.isDynamic()){
      const j=Math.min(Math.min(pen,.08)*900,b.mass()*.7);
      b.applyImpulseAtPoint({x:-nm[0]*j,y:-nm[1]*j,z:-nm[2]*j},{x:p[0],y:p[1],z:p[2]},pen>.004);
    }