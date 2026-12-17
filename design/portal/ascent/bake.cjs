const sharp=require('sharp'),fs=require('node:fs'),path=require('node:path');
const {WIDTH,HEIGHT,SCALE,ANCHOR,FPS,W,H,colors,depth,pose,solve,model,final}=require('./walk.cjs');
// Sample the model directly at each playback rate. Removing the transparent
// margins from the 60 Hz tiles keeps the larger sheet under 4096 × 4096.
const site=process.argv.includes('--site');
const fps=site?60:FPS,last=site?12*fps:final;
const all=Array.from({length:last+1},(_,f)=>pose(f*final/last));
const round=n=>Math.round(n*100)/100;
// Reserve zero for full contact, even when a swing just cleared the ground.
const frames=all.map(({root:[x,y],unit,feet})=>[round(x),round(y),round(unit*100),
 ...[...feet].sort((a,b)=>a.side-b.side).flatMap(f=>[round(f.loc[0]),round(f.loc[1]),f.lift ? Math.max(.01,round(f.lift)) : 0])]);
const cols=site?35:25,left=site?11:0,top=site?14:0;
const width=WIDTH-2*left,height=site?190:HEIGHT;
const data={fps,columns:cols,width,height,scale:SCALE,anchor:ANCHOR-top,frames};

// Stabilize the torso through turns while retaining a gentle rise over each
// supporting foot. Smooth in projected space, leaving the boots pinned.
const radius=Math.round(10*last/final);
const center=all.map(p=>p.root[1]-.972*p.unit*p.hip[1]);
all.forEach((p,i)=>{
 let sum=0,mass=0;
 for(let u=-radius;u<=radius;u++){
   const weight=radius+1-Math.abs(u);
   const j=i+u;
   sum+=weight*center[j<0?-j:j>last?2*last-j:j];
   mass+=weight;
 }
 const correction=(center[i]-sum/mass)/(.972*p.unit);
 const rise=-.70*p.stride*Math.cos(2*Math.PI*(p.phase-.06));
 solve(p,correction+rise);
});

async function sample(n,ss) {
 colors.fill(0);depth.fill(-1e6);model(all[n]);
 return sharp(colors,{raw:{width:W,height:H,channels:4}})
   .resize(WIDTH*ss,HEIGHT*ss,{kernel:'lanczos3'}).raw().toBuffer();
}
async function run(){
 const full=site||process.argv.includes('--atlas'),ss=full?1:2;
 const poses=full?all.map((_,i)=>i):[0,7,10,14,19,23,28,58,82,124,205,254,281,325,346,final];
 const k=full?cols:4,w=width*ss,h=height*ss;
 const sheetWidth=k*w,sheetHeight=Math.ceil(poses.length/k)*h;
 if(full&&Math.max(sheetWidth,sheetHeight)>4096)throw Error('Oversized traveler sheet');
 const sheet=Buffer.alloc(sheetWidth*sheetHeight*4);
 for(let i=0;i<poses.length;i++){
   const raw=await sample(poses[i],ss);
   const x=(i%k)*w,y=Math.floor(i/k)*h;
   for(let row=0;row<HEIGHT*ss;row++){
     const start=(row*WIDTH+left)*ss*4;
     const j=row-top*ss;
     // Reject any visible pixels at or beyond a tile edge, before trimming.
     for(let col=0;col<WIDTH*ss;col++){
       if(j>0&&j<h-1&&col>left*ss&&col<left*ss+w-1)continue;
       if(raw[(row*WIDTH*ss+col)*4+3])throw Error('Clipped pose '+poses[i]+' at '+col+', '+row);
     }
     if(j>=0&&j<h)raw.copy(sheet,((y+j)*sheetWidth+x)*4,start,start+w*4);
   }
 }
 const img=sharp(sheet,{raw:{width:sheetWidth,height:sheetHeight,channels:4}});
 if(full){
   const dest=site?path.join(__dirname,'../../../public/media/v2/athena'):__dirname;
   await img.webp({quality:91,alphaQuality:100,effort:5,smartSubsample:true}).toFile(path.join(dest,'traveler.webp'));
   fs.writeFileSync(path.join(dest,'track.json'),JSON.stringify(data));
 }else await img.flatten({background:'#d3e3ec'}).png().toFile('./poses.png');
 console.log('frames',poses.length,'atlas',sheetWidth,sheetHeight,'boundary pixels',0);
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1});
module.exports={all,data,sample};
