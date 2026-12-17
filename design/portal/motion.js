/* Portal motion uses 1280 × 1024 artboard units. Time is in seconds. */
(function (root) {
  'use strict';
  const tau = 2 * Math.PI;
  const {sin, cos, PI} = Math;
  const wrap = (n, period) => ((n % period) + period) % period;
  const round = n => Math.round(n * 100) / 100;

  // Each silhouette shares the two original birds' swept leading edge and fan tail.
  // A downstroke straightens the arm. On recovery the wrist folds and the tips follow.
  const flock = [
    // key, starting centre, span, ink, bank, wrist, flight period, glide cycle, initial beat and phase
    ['high',322,254,38,'#0a2958',4, 0.31,22,3.8,0.18,0.67],
    ['low',284,300,33,'#173765',3, 0.30,22,4.6,0.12,0.74],
    ['rise',368,201,28,'#183660',-8, 0.35,22,4.1,0.02,0.04],
    ['bank',215,267,25,'#34547b',-15, 0.16,22,4.3,0.77,0.81],
    ['sweep',1022,286,34,'#102f57',11, 0.20,22,4.7,0.16,0.11],
    ['glide',1080,237,23,'#2d5178',-5, 0.06,22,4.4,0.00,0.60]
  ].map(([key,cx,cy,span,ink,roll,lift,period,cycle,beat,start],index) =>
    ({id:'bird-'+key,cx,cy,span,ink,roll,lift,period,cycle,beat,start,index}));

  // Joint coordinates are projected into a head-on view. Body remains stable.
  function silhouette(b,t) {
    const u = wrap(t/b.cycle + b.start,1);
    const q = u/.52;
    const power = q < 1 ? Math.min(1, q*7, (1-q)*5) : 0;
    const angle = tau*(q*3+b.beat);
    const stroke = sin(angle), follow = sin(angle-.49);
    const fold = Math.max(0, cos(angle))*power;
    const float = .035*sin(tau*u);
    const arm = b.lift+float+power*(.68*stroke-b.lift+.09);
    const tip = b.lift+float+power*(.80*follow-b.lift+.01);
    const base = -arm*18, wrist = base-2.2-1.8*fold;
    const edge = base-21*tip+1.5;
    const reach = 47-9*fold-7*tip*tip, elbow = 24-3*fold-3*arm*arm;
    // Projection of a shallow bank changes the two apparent wing lengths.
    const roll = (b.roll+4.6*(sin(tau*u)-sin(tau*b.start)))*PI/180;
    function part(sign) {
      const span = 1 - sign*b.roll*.003;
      const point = (x,y) => {
        x *= sign*span;
        return round(54+x*cos(roll)-y*sin(roll))+' '+round(42+y*cos(roll)+x*sin(roll));
      };
      const tipY=edge+(wrist-edge)*.35;
      const crown=point(2.1,-3), shoulder=point(6,-5+base*.34), chest=point(3.2,4.35);
      const fore=point(elbow*.68,wrist-.55), lead=point(elbow,wrist);
      const outer=point(elbow+6,wrist+.55), feather=point(reach-6,tipY+1.4), apex=point(reach,edge);
      const primary=point(reach-5.2,tipY+6.2), cuff=point(elbow+6,wrist+5.85);
      const back=point(elbow,wrist+5.7), arm=point(elbow*.68,wrist+5.55), under=point(8,base*.34+1.85);
      const curve=(a,b,c)=>' C'+a+' '+b+' '+c;
      if(sign<0) return 'M'+crown+curve(shoulder,fore,lead)+curve(outer,feather,apex)+curve(primary,cuff,back)+curve(arm,under,chest)
        +' L'+point(6.6,6.5)+' Q'+point(0,9.6)+' '+point(-6.6,6.5);
      return ' L'+chest+curve(under,arm,back)+curve(cuff,primary,apex)+curve(feather,outer,lead)+curve(fore,shoulder,crown)
        +' Q'+point(0,-5.35)+' '+point(-2.1,-3)+' Z';
    }
    return part(-1)+part(1);
  }

  function flight(b,t) {
    const stride = 1390;
    // The smaller pair coasts through the far arc while the leaders pass behind the gate.
    const clock = tau*t/b.period;
    const arc = b.index < 4 ? clock : clock - .75*(sin(clock-1.07)+sin(1.07));
    const x = wrap(b.cx+55+arc*stride/tau,stride)-55;
    const k = b.index*.37;
    const u = t/b.cycle+b.start;
    const phase = b.index<4 ? 0 : 1.3;
    const y = b.cy - 52*(sin(arc+phase)-sin(phase))
      + 13*(sin(arc*3+k)-sin(k)) + 3*(sin(tau*u)-sin(tau*b.start));
    const bank = 6*(sin(arc*3+k)-sin(k));
    const size = b.span/94 * (1+.17*(sin(arc+k)-sin(k)));
    return {x,y,bank,size,d:silhouette(b,t)};
  }

  // The two ends of the panorama dissolve over 96 artboard pixels.
  // Only the strip moves. The aperture receives a single, fixed alpha mask.
  const overlap=96, seconds=84;
  function tile(canvas,source,cloud) {
    const c=canvas.getContext('2d');
    const w=canvas.width, h=canvas.height, margin=overlap/cloud.w;
    c.drawImage(source,0,0,w,h);
    const fade=c.createLinearGradient(0,0,w,0);
    fade.addColorStop(0,'transparent'); fade.addColorStop(margin,'#fff');
    fade.addColorStop(1-margin,'#fff'); fade.addColorStop(1,'transparent');
    c.globalCompositeOperation='destination-in'; c.fillStyle=fade; c.fillRect(0,0,w,h);
    c.globalCompositeOperation='source-over';
    return canvas;
  }
  function drift(ctx,strip,mask,cloud,sky,t) {
    const step=cloud.w-overlap, start=cloud.x-sky.x+step*wrap(t/seconds,1);
    ctx.clearRect(0,0,sky.w,sky.h);
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    for(let x=start-step;x<sky.w;x+=step) {
      if(x+cloud.w>0) ctx.drawImage(strip,x,cloud.y-sky.y,cloud.w,cloud.h);
    }
    ctx.globalCompositeOperation='destination-in';
    ctx.drawImage(mask,0,0,sky.w,sky.h);
    ctx.restore();
  }
  // The same renderer works on a browser canvas and an export canvas.
  function birds(context,Path,t,enabled) {
    context.clearRect(0,0,1280,480);
    for(const b of flock){
      if (!enabled(b.id)) continue;
      const frame=flight(b,t);
      context.save();
      context.translate(frame.x,frame.y);
      context.rotate(frame.bank*PI/180);
      context.scale(frame.size,frame.size);
      context.translate(-54,-42);
      context.fillStyle=b.ink;
      context.fill(new Path(frame.d));
      context.restore();
    }
  }
  // The track records the body origin, height, and two planted-foot positions
  // in the original artwork. Draw the shadows separately on the ground plane.
  function walk(ctx,atlas,track,t,showFigure=true,showShadow=true) {
    const last=track.frames.length-1;
    // Interpolate placement independently of the discrete articulated pose.
    // Each foot keeps the same slot even when the planted leg changes.
    const at=Math.min(last,Math.max(0,t*track.fps));
    const i=Math.round(at), lo=Math.floor(at);
    const a=track.frames[lo], b=track.frames[Math.min(lo+1,last)];
    const sample=k=>a[k]+(b[k]-a[k])*(at-lo);
    const x=sample(0),y=sample(1),h=sample(2);
    const ratio=h/track.scale;
    if (showShadow) {
      const ground=(cx,cy,rx,ry,strength)=>{
        ctx.save();
        ctx.translate(cx,cy);
        ctx.rotate(.09);
        ctx.scale(rx,ry);
        const shade=ctx.createRadialGradient(0,0,0,0,0,1);
        shade.addColorStop(0,'rgba(6,22,51,'+strength+')');
        shade.addColorStop(1,'rgba(11,33,70,0)');
        ctx.fillStyle=shade;
        ctx.fillRect(-1,-1,2,2);
        ctx.restore();
      };
      const size=.22+.12*Math.min(1,Math.max(0,(y-570)/24));
      ground(x+h*size*.45,y+1,h*size,h*.062,.38);
      ground(sample(3),sample(4),h*.12,h*.034,.75/(1+sample(5)*.6));
      ground(sample(6),sample(7),h*.12,h*.034,.75/(1+sample(8)*.6));
    }
    if (showFigure) {
      const {columns,width,height,anchor}=track;
      ctx.drawImage(atlas, (i%columns)*width, Math.floor(i/columns)*height,width,height,
        x-ratio*width/2,y-ratio*anchor,width*ratio,height*ratio);
    }
    return i;
  }
  // A shallow arc, always behind the arch. Vertical scroll rewinds it exactly.
  function sunOffset(fraction) {
    const p=Math.max(0,Math.min(1,fraction));
    return [132*sin(p*PI/1.83), 250*p];
  }
  root.portalMotion={flock,silhouette,flight,birds,tile,drift,seconds,walk,sunOffset};
})(globalThis);
