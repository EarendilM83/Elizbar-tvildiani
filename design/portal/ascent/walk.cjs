// Bake the articulated traveler to a transparent texture atlas. World Y is up,
// +Z is toward the camera. Trail points are in the illustration's pixel space.
const {cos,sin,PI,hypot,abs,sqrt,min,max,round,floor,atan2}=Math;
const tau=2*PI, tilt=.235, eye=Math.sqrt(1-tilt*tilt);
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>mul(a,1/(hypot(...a)||1));
const clamp=x=>min(1,max(0,x)),ease=x=>clamp(x)**2*(3-2*clamp(x));
const blend=(a,b,t)=>add(mul(a,1-t),mul(b,t));
const right=a=>[cos(a),0,sin(a)],ahead=a=>[sin(a),0,-cos(a)],up=[0,1,0];
const WIDTH=136,HEIGHT=208, SCALE=152, ANCHOR=174, FPS=30, SS=3;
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
  const fleck=(((x*18963)^(y*7323)^(x*y*137))&127)/127;light*=.89+.22*fleck;
  const shade=max(0,1-light);
  colors[4*i]=min(255,color[0]*light+6*shade);
  colors[4*i+1]=min(255,color[1]*light+9*shade);
  colors[4*i+2]=min(255,color[2]*light+19*shade);
  colors[4*i+3]=255;
 }
}
const key=norm([-.68,.84,.42]),rim=norm([.5,.55,-.54]);
// A stack of cross sections with smooth surface normals, open to soft side light.
function surface(rings,ink,cols=28){
 const rows=rings.map(sample=>Array.from({length:cols},(_,i)=>sample(tau*i/cols)));
 let prev;
 for(let j=0;j<rows.length;j++){
   const row=rows[j],next=rows[min(rows.length-1,j+1)],last=rows[max(0,j-1)];
   const pts=row.map((v,i)=>{
     const n=norm(cross(sub(next[i],last[i]), sub(row[(i+1)%cols],row[(i+cols-1)%cols])));
     const light=.59+.57*max(0,dot(n,key))+.35*max(0,dot(n,rim))+.12*n[1]+.045*n[2];
     return point(v,light);
   });
   if(prev)for(let i=0;i<cols;i++){
    const k=(i+1)%cols;
    tri(prev[i],prev[k],pts[i],ink);tri(pts[i],pts[k],prev[k],ink)
   }
   prev=pts;
 }
}
function shape(p,angle,sections,ink,cols,offset,roll=0){
 const R=right(angle),F=ahead(angle);
 const B=add(mul(F,-cos(roll)),mul(up,sin(roll)));
 const vertical=add(mul(up,cos(roll)),mul(F,sin(roll)));
 surface(sections.map(([h,w,d,f=0],j)=>a=>{
   const wave=offset?offset(a,h,j):0;
   return add(add(p,mul(vertical,h)),add(mul(R,(w+wave)*cos(a)),mul(B,(d+wave)*sin(a)-f)));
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
const trail=[
 [618,1005],[656,974],[696,945],[734,915],[766,891],[781,865],
 [765,840],[737,820],[698,801],[659,784],[635,766],[633,748],[654,730],[685,712],
 [718,694],[733,677],[710,658],[679,644],[648,634],[618,621],
 [626,607],[611,594],[604,582],[602,571],[600,561],[598,551],
 [597,541],[596,531],[595,524],[594,515]
];
const heights=y=>y>=582 ? 78+.138*(y-582)+.000065*(y-582)**2 : 78+.132*(y-582);
const contact=trail.map(([x,y],i)=>{
 const left=trail[max(0,i-1)],r=trail[min(i+1,trail.length-1)];
 const angle=atan2(r[0]-left[0],(left[1]-r[1])*1.28);
 const size=heights(y),sg=i%2?1:-1;
 const z=i<22 ? (y-582)*1.07 : (22-i)*12;
 return [x+sg*size*.04*cos(angle),y+sg*size*.04*sin(angle)*tilt,z+sg*size*.04*sin(angle),angle]
});
function flank(c,sign){
 const angle=c[3],r=heights(c[1])*.08*sign;
 return [c[0]+r*cos(angle),c[1]+r*sin(angle)*tilt,c[2]+r*sin(angle),angle]
}
contact.unshift(flank(contact[0],1));contact.push(flank(contact.at(-1),-1));
// Spend a little longer shifting weight at the hairpins and on the last two
// steps. Keep all 446 source intervals for the slower, standalone illustration.
const beats=[16,14,13,14,14,15,14,13,14,14,14,15,14,13,14,15,14,13,14,15,14,16,16,16,16,16,16,16,18,20];
const times=[0];
for(const duration of beats)times.push(times.at(-1)+duration);
const final=times.at(-1);
function pose(frame){
 const time=min(final,max(0,frame));
 let i=1;while(i<beats.length&&times[i]<time)i++;
 const duration=beats[i-1],t=(time-times[i-1])/duration;
 const a=contact[i-1],pivot=contact[i],b=contact[i+1];
 const lr=i%2?1:-1;
 // Match speed across the unequal beats and ease to rest at either end.
 const enter=i===1?0:2*duration/(duration+beats[i-2]);
 const exit=i===beats.length?0:2*duration/(duration+beats[i]);
 const phase=t+t*(1-t)*((1-t)*(enter-1)-t*(exit-1));
 const w=phase-.013*sin(tau*phase);
 const root=blend(blend(a,pivot,(1+w)/2),blend(pivot,b,w/2),w);
 const yaw=pivot[3]+((1-phase)**2*(a[3]-pivot[3])+phase**2*(b[3]-pivot[3]))/2;
 const unit=heights(root[1])/100;
 const world=p=>[(p[0]-root[0])/unit,((p[2]-root[2])*tilt-(p[1]-root[1]))/unit/eye,(p[2]-root[2])/unit];
 const stairs=ease((i-21+phase)/2);
 const settle=ease((time-times.at(-3))/(final-times.at(-3)));
 const stride=ease(time/beats[0])*(1-settle);
 // Arc the free foot past the supporting boot instead of cutting straight
 // across it on switchbacks. Both ends of this arc are the original contacts.
 const axis=right(pivot[3]),mid=blend(a,b,.5);
 const gap=lr*dot(sub(mid,pivot),axis);
 const swingPhase=clamp((t-.05)/(i===beats.length ? .81 : .90));
 const v=ease(swingPhase);
 const arc=(7.8*heights(pivot[1])/100-gap)*lr*4*v*(1-v);
 const swing=add(blend(a,b,v),mul([axis[0],axis[2]*tilt,axis[2]],arc));
 const clearance=swingPhase===1 ? 0 : sin(PI*swingPhase)**1.65;
 const roll=clearance*(.13+.34*cos(PI*swingPhase));
 const height=clearance*(6.6+stairs*1.8-2.3*settle);
 // Let the trailing heel peel up about the ball of the boot before
 // toe-off. The toes stay fixed until the other foot takes the weight.
 function boot(side,loc,angle,lift,heel,pitch){
   const offset=add(mul(ahead(angle),9.8*(1-cos(heel))),[0,lift+9.8*sin(heel),0]);
   return {side,loc,yaw:angle,lift,roll:heel+pitch,pt:add(world(loc),offset)};
 }
 const push=i===beats.length ? 0 : .255*ease((phase-.70)/.30);
 const release=i===1 ? 0 : .255*(1-ease((t-.05)/.22));
 const feet=[boot(-lr,pivot,pivot[3],0,push,0),boot(lr,swing,(1-v)*a[3]+v*b[3],height,release,roll)];
 const gait=lr*cos(PI*phase)*stride;
 const turn=yaw+.082*gait;
 const R=right(turn),F=ahead(yaw);
 const shift=-lr*sin(PI*phase)*(1.75+.3*stairs)*(1-settle);
 const hip=add(mul(R,shift),mul(F,1.1*(1-settle)));
 let high=51.2+1.1*sin(PI*phase)**2+.95*settle;
 for(const f of feet){
   f.ankle=add(f.pt,add(mul(ahead(f.yaw),4.35*sin(f.roll)),[0,4.35*cos(f.roll),0]));
   const delta=sub(add(hip,mul(R,f.side*4.3)),f.ankle);
   high=min(high,f.ankle[1]+sqrt(max(1,48.0**2-delta[0]**2-delta[2]**2)));
 }
 hip[1]=high;
 return {root,yaw,hip,unit,gait,feet,turn,stairs,settle,phase,stride,arm:lr*cos(PI*(phase-.055))*stride};
}
// Solve the knees after stabilizing the hips. A soft extension limit keeps
// the trailing knee from snapping straight as weight passes to the other leg.
function solve(p,adjust){
 const {feet,hip,turn,yaw}=p,R=right(turn),F=ahead(yaw);
 hip[1]+=adjust;
 for(const f of feet){
   f.hip=add(hip,mul(R,f.side*4.3));
   const axis=sub(f.hip,f.ankle),d=norm(axis);
   const pole=add(F,mul(R,.09*f.side));
   const bend=norm(sub(pole,mul(d,dot(pole,d))));
   const spare=25**2-dot(axis,axis)/4-9;
   const flex=sqrt(9+(spare+hypot(spare,32))/2);
   f.knee=add(blend(f.hip,f.ankle,.506),mul(bend,flex));
 }
 return p;
}
const reds=[217,33,12], belt=[185,29,12],deep=[144,23,13],navy=[22,39,67],boot=[17,26,42],skin=[170,99,69],hair=[17,30,47];
function model(p){
 const {hip,feet,yaw,gait,turn,settle,arm}=p;
 const F=ahead(yaw),R=right(yaw);
 const lean=.5+(2.85+1.15*p.stairs+.32*p.stride*sin(tau*p.phase))*(1-settle);
 const shoulderYaw=yaw-.16*gait;
 const shoulders=add(hip,add([0,28,0],mul(F,lean)));
 const collar=add(shoulders,[0,3.8,0]);
 for(const f of feet){
   limb(f.knee,f.hip,[[-.08,2],[0,3.5],[.4,4],[.85,4.7],[1,4]],navy);
   limb(f.ankle,f.knee,[[0,2.28],[.04,2.7],[.085,2.46],[.13,2.66],[.2,2.4],[.52,3.3],[.76,3.4],[.9,3.2],[.945,3.55],[1,3.3]],navy);
   const foot=f.pt,angle=f.yaw;
   shape(foot,angle,[[.12,1.98,6,3.5],[.45,2.43,6.86,3.65],[1.15,2.49,6.9,3.65],[1.36,2.35,6.65,3.4]],boot,20,null,f.roll);
   shape(foot,angle,[[1.33,2.36,6.7,3.45],[2.55,2.26,6.1,3.1],[3.2,2.21,4.85,2.1],[4.3,2.2,2.78,.24],[6.1,2.1,2.2,0]],[31,46,66],20,null,f.roll)
 }
 const coat=[];
 const sections=[[-19,13.85,10.4],[-18.55,14,10.3],[-13,12.9,9.4],[-6,11.15,8.62],[2,10.1,7.73],[10,8.85,6.6],[13,8.68,6.66],[17,9.4,7.12],[23,10.65,7.6],[26,11.2,7.05],[29.5,11.8,6.15],[31.4,8.3,5.65],[33,4.2,4.95]];
 for(const [y,w,d] of sections){
   const upper=clamp((y-8)/22),lower=clamp((10-y)/29);
   const alpha=turn+(shoulderYaw-turn)*upper;
   const c=add(hip,add([0,y,0],mul(F,lean*(y-1)/31)));
   coat.push(a=>{
     const flare=lower**2;
     const drape=(.18+.55*flare)*(sin(a*6+gait*.6)+.44*cos(11*a-.38*y))-.35*Math.exp(-((a-PI/2)**2)*900);
     const side=cos(a);
     const kick=feet.reduce((v,f)=>v+max(0,dot(sub(f.knee,hip),F))*max(0,side*f.side),0);
     const h=flare*(.65*sin(a*4+gait)+1.6*side*gait+max(0,-sin(a))*kick*.21);
     const z=sin(a)*(d+drape)+flare*(2.25-3.1*side*gait-.64*kick*max(0,-sin(a)));
     return add(c,add(mul(right(alpha),side*(w+drape)+flare*1.6*gait),add(mul(ahead(alpha),-z),[0,h,0])));
   })
 }
 surface(coat,reds,68);
 const waist=add(hip,mul(F,lean*.35));
 shape(waist,turn,[[10.1,9.15,6.83],[10.45,9.4,7.16],[12.24,9.38,7.15],[12.56,9,6.79]],belt,44);
 for(const side of [-1,1]){
   const S=add(shoulders,mul(right(shoulderYaw),side*10.7));
   const elbow=add(S,add([0,-14.7,0],add(mul(R,side*2.4),mul(F,side*arm*5.25-3))));
   const cuff=add(elbow,add([0,-12,0],add(mul(F,6.2+side*arm*5),mul(R,-1.35*side))));
   limb(elbow,S,[[-.05,2.4],[.02,3.76],[.095,3.64],[.16,3.88],[.21,3.7],[.72,4.24],[.92,4.06],[1.08,3.14],[1.17,1.15]],reds,24);
   limb(cuff,elbow,[[0,2.98],[.04,3.04],[.13,3.07],[.22,3.16],[.62,3.51],[.73,3.88],[.78,3.38],[.9,3.99],[1,3.8],[1.13,2.18]],reds,22);
   ball(add(cuff,add([0,-2,0],mul(F,1.1))),1.68,3.33,2.2,[39,31,31],yaw);
 }
 const neck=add(collar,mul(F,.82));
 ball(neck,4,5.45,4.12,skin,yaw);
 const head=add(neck,add(mul(F,1.74),[0,8.28,0]));
 const face=yaw*.92;
 shape(head,face,[[-5.95,2.05,3,1.4],[-4.4,3.9,4.71,1],[-1.33,4.84,5.87,0],[2,4.68,5.99],[5.5,3,3]],skin,32);
 for(const side of [-1,1])ball(add(add(head,mul(right(face),4.72*side)),[0,-1.18,0]),.73,1.5,1.13,skin,face);
 shape(head,face,[[-4.36,2.95,2.4,-2.18],[-2.35,4.23,3.73,-1.99],[.35,5.06,5.24,-.91],[2.55,5.32,6.24],[4.61,4.97,5.69],[6.26,3.48,4.15],[7.17,1.65,2.2],[7.45,.05,.05]],hair,36,(a,h)=>.145*sin(13*a+h*1.9)+.137*cos(10*a-h));
 shape(collar,shoulderYaw,[[-2.4,7.9,6.28],[-.6,6.48,6.23],[2.77,5.58,5.58],[3,5.6,5.5]],deep,36);
 shape(collar,shoulderYaw,[[-1.2,7.12,6.47],[1.86,6.12,6.2],[2.94,5.56,5.69]],reds,36)
}
module.exports={WIDTH,HEIGHT,SCALE,ANCHOR,FPS,SS,W,H,colors,depth,pose,solve,model,final,times};
