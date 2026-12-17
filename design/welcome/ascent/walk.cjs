// Bake the articulated traveler to a transparent texture atlas. World Y is up,
// +Z is toward the camera. Trail points are in the illustration's pixel space.

const {cos,sin,PI,hypot,abs,sqrt,min,max,round,floor,atan2}=Math;
const tau=2*PI, tilt=.18, eye=Math.sqrt(1-tilt*tilt);
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>mul(a,1/(hypot(...a)||1));
const clamp=x=>min(1,max(0,x)),ease=x=>clamp(x)**2*(3-2*clamp(x));
const blend=(a,b,t)=>add(mul(a,1-t),mul(b,t));
const right=a=>[cos(a),0,sin(a)],ahead=a=>[sin(a),0,-cos(a)],up=[0,1,0];
const WIDTH=142,HEIGHT=298, SCALE=234, ANCHOR=264, FPS=30, SS=2;
const W=WIDTH*SS,H=HEIGHT*SS,colors=Buffer.alloc(W*H*4),depth=new Float32Array(W*H);
const pixels=SCALE*SS/100;
function point(v,l){
 return [W/2+v[0]*pixels,ANCHOR*SS+(-v[1]*eye+v[2]*tilt)*pixels,v[2]*eye+v[1]*tilt,l]
}
function tri(a,b,c,color){
 const ax=a[0],ay=a[1],bx=b[0]-ax,by=b[1]-ay,cx=c[0]-ax,cy=c[1]-ay,area=bx*cy-by*cx;
 if(abs(area)<.001)return;
 const xmax=min(W-1,floor(max(ax,b[0],c[0]))),xmin=max(0,Math.ceil(min(ax,b[0],c[0])));
 const ymax=min(H-1,floor(max(ay,b[1],c[1]))),ymin=max(0,Math.ceil(min(ay,b[1],c[1])));
 const dz=b[2]-a[2],ez=c[2]-a[2],du=b[3]-a[3],dv=c[3]-a[3];
 for(let y=ymin;y<=ymax;y++)for(let x=xmin;x<=xmax;x++){
  const u=((x-ax)*cy-(y-ay)*cx)/area,v=(bx*(y-ay)-by*(x-ax))/area;
  if(u<-.00001||v<-.00001||u+v>1.00001)continue;
  const i=y*W+x,z=a[2]+u*dz+v*ez;
  if(depth[i]>=z)continue;
  depth[i]=z;
  let light=a[3]+u*du+v*dv;
  const fleck=(((x*18963)^(y*7323)^(x*y*137))&127)/127;light*=.84+.32*fleck;
  const shade=max(0,1-light);
  colors[4*i]=min(255,color[0]*light+4*shade);
  colors[4*i+1]=min(255,color[1]*light+4*shade);
  colors[4*i+2]=min(255,color[2]*light+5*shade);
  colors[4*i+3]=255;
 }
}
const key=norm([-.54,.86,.45]),rim=norm([.5,.55,-.54]);
// A stack of cross sections with smooth surface normals, open to soft side light.
function surface(rings,ink,cols=28){
 const rows=rings.map(sample=>Array.from({length:cols},(_,i)=>sample(tau*i/cols)));
 let prev;
 for(let j=0;j<rows.length;j++){
   const row=rows[j],next=rows[min(rows.length-1,j+1)],last=rows[max(0,j-1)];
   const pts=row.map((v,i)=>{
     const n=norm(cross(sub(next[i],last[i]), sub(row[(i+1)%cols],row[(i+cols-1)%cols])));
     const light=.18+.71*max(0,dot(n,key))+.22*max(0,dot(n,rim))+.13*n[1]+.04*n[2]+.75*max(0,dot(n,key))**8+.35*(1-abs(n[2]))**3;
     return point(v,light);
   });
   if(prev)for(let i=0;i<cols;i++){
    const k=(i+1)%cols;
    tri(prev[i],prev[k],pts[i],ink);tri(pts[i],pts[k],prev[k],ink)
   }
   prev=pts;
 }
}
function shape(p,angle,sections,ink,cols,offset){
 const R=right(angle),B=mul(ahead(angle),-1);
 surface(sections.map(([h,w,d,f=0],j)=>a=>{
   const wave=offset?offset(a,h,j):0;
   return add(add(p,[0,h,0]),add(mul(R,(w+wave)*cos(a)),mul(B,(d+wave)*sin(a)-f)));
 }),ink,cols)
}
function ball(p,w,h,d,ink,angle=0,cols=16){
 const data=[];for(let j=0;j<=9;j++){const t=PI*(j/9-.5);data.push([h*sin(t),w*cos(t),d*cos(t)])}
 shape(p,angle,data,ink,cols);
}
function limb(bottom,top,profile,ink,cols=18){
 const dir=norm(sub(top,bottom)),R=norm(cross(dir,[0,0,1])),B=cross(R,dir);
 surface(profile.map(([t,r])=>a=>add(blend(bottom,top,t),add(mul(R,r*cos(a)),mul(B,r*sin(a))))),ink,cols)
}

// Flight center line. Unit stations avoid the rough perspective of the concrete risers.
const landings=[
 [1075,842,231],[1039,811,219],[1004,784,207],[971,759,196],[943,737,186],
 [922,717,178],[906,698,171],[893,682,164],[881,666,158],[870,652,153],
 [861,639,148],[853,628,143],[845,618,138],[839,609,134],[833,600,130],
 [828,591.5,125],[823,586,121],[819,575,106],[815,564,90]
];
const times=[0,14,27,40,53,66,79,92,105,118,131,144,157,170,183,196,209,224,240,258];
const final=times.at(-1);
let z=0;
const path=landings.map(([x,y,h],j)=>{
 const angle=-.65+.22*ease((j-3)/11)+.32*ease((j-13)/5);
 if(j) z-=h*(j>=17?.18:.138);
 return [x,y,z,angle,h];
});
function ground([x,y,z,angle,h],side) {
 const dx=h*.039*side;
 return [x+dx*cos(angle),y+.075*dx*cos(angle),z+dx*sin(angle),angle,h];
}
const contact=[ground(path[0],-1),...path.map((p,i)=>ground(p,i%2?-1:1)),ground(path.at(-1),-1)];
function pose(frame){
 let i=1;while(i<times.length-1&&times[i]<frame)i++;
 const t=clamp((frame-times[i-1])/(times[i]-times[i-1]));
 const a=contact[i-1],p=contact[i],b=contact[i+1],side=i%2?1:-1;
 const w=t-.016*sin(tau*t);
 const weight=[.5*(1-w)**2, .5+w-w*w, .5*w*w];
 const value=k=>a[k]*weight[0]+p[k]*weight[1]+b[k]*weight[2];
 const root=[value(0),value(1),value(2)];
 const yaw=value(3),unit=value(4)*.01;
 const world=pt=>[(pt[0]-root[0])/unit,((pt[2]-root[2])*tilt-(pt[1]-root[1]))/(unit*eye),(pt[2]-root[2])/unit];
 const stairs=1-ease((i-15+t)/2.2);
 const rise=sin(PI*t),v=ease((t-.11)/.825),swing=blend(a,b,v);
 const motion=min(1,frame/12,(final-frame)/15);
 const gait=-side*cos(PI*t)*motion;
 const turn=yaw+.078*gait;
 const F=ahead(yaw),R=right(turn);
 const roll=rise*(1-t)*.76;
 const lift=(6.3+stairs*6.3)*sin(PI*(t-.25*t*(1-t)))**1.36+sin(roll)*2;
 const feet=[
  {side,pt:world(p),loc:p,yaw:p[3]+side*.048,lift:0,roll:0},
  {side:-side,pt:add(world(swing),[0,lift,0]),loc:swing,yaw:(1-v)*a[3]+v*b[3]-side*.048,lift,roll}
 ];
 const hip=add(mul(R,side*rise*1.18),mul(F,1+stairs*.18));
 let high=52-1.7*(1-rise)*stairs;
 for (const f of feet){
  f.ankle=add(f.pt,add(mul(ahead(f.yaw),4*sin(f.roll)),[0,4.2*cos(f.roll),0]));
  const d=sub(add(hip,mul(R,f.side*4.12)),f.ankle);
  high=min(high,f.ankle[1]+sqrt(max(1,48.42**2-d[0]*d[0]-d[2]*d[2])));
 }
 hip[1]=high;
 return {i,t,root,unit,yaw,turn,stairs,gait,hip,feet};
}
function solve(p,adjust=0){
 const {feet,turn,yaw,hip}=p;
 const R=right(turn),F=ahead(yaw);
 hip[1]+=adjust;
 for(const f of feet){
  const top=f.hip=add(hip,mul(R,f.side*4.12));
  const axis=sub(top,f.ankle),d=norm(axis);
  const pole=add(F,mul(R,.085*f.side));
  const bend=norm(sub(pole,mul(d,dot(d,pole))));
  f.knee=add(blend(top,f.ankle,.506),mul(bend,sqrt(max(.2,24.4**2-dot(axis,axis)/4))));
 }
 return p;
}

const wool=[52,51,53],seam=[27,26,28],trousers=[50,50,52],welt=[13,12,14],oxford=[24,23,25],skin=[139,129,120],hair=[33,32,34],linen=[168,168,166];
const sq=x=>x*x;
function pants(b,t,profile,yaw,side,calf){
 const axis=norm(sub(t,b)),F=ahead(yaw);
 const horizontal=norm(cross(F,axis)),rear=cross(horizontal,axis);
 const rings=profile.map(([k,width,depth=width,wrinkle=0])=>a=>{
   const x=cos(a),z=sin(a),pleat=.32*Math.exp(-70*x*x)-.17*Math.exp(-130*sq(abs(x)-.21));
   const offset=pleat*(calf?.78:1)+.095*sin(7*a+3*k)+wrinkle*(cos(a*2+k*14)*.45+.55);
   const fall=wrinkle*.036*sin(3*a+side)+.002*sin(6*a);
   return add(blend(b,t,k+fall),add(mul(horizontal,x*(width+offset)),mul(rear,z*(depth+offset))));
 });
 surface(rings,trousers,32);
}
function shoe(f){
 const {yaw,roll,pt}=f,R=right(yaw),F=ahead(yaw);
 function local(h,x,z){
  return add(pt,add(mul(R,x),add([0,h*cos(roll)-z*sin(roll),0],mul(F,z*cos(roll)+h*sin(roll)))));
 }
 function layer(data,ink){
  surface(data.map(([h,r,d,c])=>a=>local(h,r*cos(a)*(1-.09*sin(a)),c-d*sin(a))),ink,24);
 }
 layer([[.08,1.98,2.7,-.2],[.88,2.23,2.9,-.2]],welt);
 layer([[.65,2.25,6.85,3.83],[.99,2.49,7,3.8],[1.13,2.42,6.98,3.8]],welt);
 layer([[1.11,2.4,6.91,3.8],[1.57,2.39,6.82,3.8],[2.1,2.32,6.54,3.78],[2.56,2.28,6.12,3.46],[2.85,2.2,4.9,2.52],[3.8,2.13,3.2,.62],[4.8,2.08,2.78,.19],[5.25,1.95,2.65,.1],[5.35,1.75,2.19,0]],oxford);
 layer([[4.9,1.91,2.25,0],[7,1.88,1.9,0]],seam);
}
function hand(cuff,yaw,side,swing){
 const F=ahead(yaw),R=right(yaw);
 const pos=(distance,width,front)=>add(cuff,add([0,-distance,0],add(mul(R,side*width),mul(F,front+(swing*.17+.09)*distance))));
 const wrist=pos(.2,0,0),knuckle=pos(3.73,-.3,.2);
 limb(knuckle,wrist,[[-.1,.84],[.13,1.37],[.67,1.14],[1,1.25]],skin,14);
 ball(pos(2.8,-.28,.24),1.07,1.7,1.84,skin,yaw,16);
 for(let i=0;i<4;i++){
   const length=[7.3,7.82,7.41,6.56][i], offset=1.39-i*.77;
   const a=pos(3.4,-.21,offset),b=pos(length-1.34,-.51,offset-.11),c=pos(length,-1.31,offset-.04);
   limb(b,a,[[-.1,.25],[.08,.37],[.8,.42],[1,.4]],skin,10);
   limb(c,b,[[0,.1],[.32,.33],[1,.39]],skin,10);
 }
 limb(pos(5.2,-1.39,2.15),pos(1.5,-.57,1.1),[[0,.14],[.13,.46],[.75,.6],[1,.43]],skin,12);
}
function model(p){
 const {hip,feet,yaw,turn,gait,stairs,t}=p;
 const F=ahead(yaw),lean=2.3+3.12*stairs+.32*sin(PI*t);
 const shoulderYaw=yaw-.172*gait,rs=right(shoulderYaw);
 const shoulders=add(hip,add([0,29,0],mul(F,lean)));
 const collar=add(shoulders,add([0,3.1,0],mul(F,.5)));
 for(const f of feet){
  shoe(f);
  ball(f.knee,3.17,3.35,3.47,trousers,yaw,22);
  pants(f.knee,f.hip,[[-.058,2.55],[0,3.1,3.45,.16],[.052,3.16,3.7,-.13],[.11,3.13,3.66,.15],[.2,3.32,3.66],[.46,3.98,4.49],[.68,4.27,4.86],[.79,4.38,5.21,-.2],[.85,4.59,5.33],[1.04,4.71,5.62]],yaw,f.side,false);
  pants(f.ankle,f.knee,[[-.055,2.36,2.87],[0,2.49,2.89],[.045,2.42,2.74,-.1],[.105,2.53,2.82,.21],[.13,2.43,2.63,-.21],[.18,2.43,2.71,.08],[.36,2.56,2.72],[.59,2.88,3.33],[.73,2.96,3.31],[.84,2.92,3.23,.18],[.9,2.92,3.34,-.24],[.958,3.06,3.37,.19],[1,3.22,3.36],[1.074,2.84,3.11]],yaw,f.side,true);
 }
 const sections=[[-3.13,10.15,7.46],[-2.76,10.2,7.54],[-2.3,10.26,7.41],[1,9.85,7.26],[6,9.16,6.69],[9,8.75,6.41],[10.3,8.63,6.23],[11.2,8.7,6.38],[13,8.61,6.41],[16.8,9.37,6.9],[20.5,10.31,7.27],[24,10.82,7.1],[27.6,11.42,6.4],[29.27,11.81,5.68],[30.26,10.43,5.36],[31.52,7.03,4.99],[32.47,4.07,3.55]];
 const coat=sections.map(([h,w,d])=>a=>{
    const side=cos(a),back=sin(a);
    const flare=clamp((8-h)/13),upper=clamp((h-7)/22);
    const angle=turn+(shoulderYaw-turn)*upper;
    const seamFade=Math.exp(-sq(side/.046));
    const crease=-.42*seamFade-.28*Math.exp(-sq((abs(side)-.76)*16))+.33*sin(6*a+.35*h)*Math.exp(-sq((h-12)/6))+.071*cos(14*a+h*.19)+.04*sin(10*a-.8*h);
    const vent=flare**2*max(0,back)*1.15*seamFade;
    const drape=flare**2*(.42*cos(a*6-gait)+.2*cos(10*a)+.4*gait*side);
    const kick=feet.reduce((v,f)=>v+max(0,dot(sub(f.knee,hip),F))*max(0,side*f.side),0);
    const height=h+flare**2*(.56*side*gait+.18*cos(3*a)+max(0,-back)*kick*.32+vent);
    const center=add(hip,add([0,height,0],mul(F,lean*(h-.9)/28)));
    return add(center,add(mul(right(angle),side*(w+crease+drape)),mul(ahead(angle),-back*(d+crease+drape-vent)-flare**2*(.36+.35*side*gait))));
 });
 surface(coat,wool,72);
 const neck=add(collar,mul(F,.9));
 ball(neck,3.46,5.7,3.92,skin,yaw);
 shape(collar,shoulderYaw,[[-2.5,7.2,5.63],[-.98,6.2,5.51],[1.24,4.78,4.94],[1.69,4.42,4.79]],seam,36);
 shape(collar,shoulderYaw,[[1.04,4.21,4.41],[2.64,4,4.43],[2.94,3.91,4.26]],linen,36);
 for(const side of [-1,1]){
   const move=side*gait;
   const S=add(shoulders,add(mul(rs,side*10.77),[0,-1.36+move*.27,0]));
   const elbow=add(S,add([0,-14.21+.55*move*move,0],add(mul(rs,side*1.71),mul(F,move*4.06-3.45))));
   const cuff=add(elbow,add([0,-12.32+.8*move,0],add(mul(F,4.03+move*3.1),mul(rs,-.39*side))));
   limb(elbow,S,[[-.12,2.21],[-.02,3.09],[.05,3.21],[.11,2.97],[.18,3.28],[.25,3.09],[.63,3.78],[.77,3.81],[.92,3.61],[1,3.58],[1.049,3.33],[1.113,2.61],[1.165,1.16],[1.178,.18]],wool,26);
   limb(cuff,elbow,[[.037,2.61],[.058,2.69],[.085,2.64],[.4,2.7],[.66,3.02],[.785,3.19],[.827,2.94],[.88,3.21],[.958,3.3],[1.03,3.01],[1.14,1.9]],wool,26);
   limb(cuff,elbow,[[-.027,2.12],[.036,2.16],[.16,2.17]],linen,20);
   for(let j=0;j<3;j++)ball(add(blend(cuff,elbow,.144+.071*j),add(mul(rs,side*1.52),mul(F,-2.12))),.31,.32,.28,seam,yaw,9);
   hand(cuff,yaw,side,move);
 }
 const head=add(neck,add(mul(F,1.78+stairs*.61),[0,8.29,0]));
 const face=yaw-.024+.045*gait;
 shape(head,face,[[-5.8,2.58,3.18,1.54],[-4.45,3.78,4.8,1],[-1.48,4.5,5.65,.12],[1.74,4.46,5.48],[5.45,3,3]],skin,36);
 for(const side of [-1,1]){
   const ear=add(add(head,mul(right(face),4.39*side)),[0,-1.31,0]);
   ball(ear,.59,1.42,1.02,skin,face);
   ball(add(ear,mul(right(face),side*.49)),.17,.83,.54,[96,78,69],face);
 }
 shape(head,face,[[-4.3,2.79,2.5,-2.08],[-3.5,3.4,3.23,-2.13],[-2.57,3.86,3.85,-1.9],[-.6,4.66,5.38,-.77],[1.06,4.83,5.98,-.28],[2.94,4.98,6.18,.16],[4.72,4.55,5.79,.48],[5.99,3.25,4.28,.7],[6.73,1.56,2.38,1.11],[6.97,.05,.05,1]],hair,48,(a,h)=>.107*sin(15*a+h*1.9)+.127*cos(10*a-h)+.096*sin(11*a-.32*h));
}
module.exports={WIDTH,HEIGHT,SCALE,ANCHOR,FPS,SS,W,H,colors,depth,pose,solve,model,final,times,contact};
