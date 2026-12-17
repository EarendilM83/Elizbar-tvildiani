'use strict';
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const {WIDTH,HEIGHT,SCALE,ANCHOR,FPS,SS,W,H,colors,depth,pose,solve,model,final,times,contact}=require('./walk.cjs');
const all=Array.from({length:final+1},(_,i)=>pose(i));
// The pelvis stabilizes the head between two successive landings.
const centerY=all.map(p=>p.root[1]-p.hip[1]*p.unit*.98367);
all.forEach((p,i)=>{
 let sum=0,mass=0;
 for(let u=-7;u<=7;u++){
   const w=8-Math.abs(u);
   sum+=centerY[Math.max(0,Math.min(final,i+u))]*w;mass+=w;
 }
 solve(p,.73*(centerY[i]-sum/mass)/(p.unit*.98367));
});
const round=n=>Math.round(n*100)/100;
const move=all.map(({root:[x,y],unit,feet})=>[round(x),round(y),round(unit*100),
 ...[...feet].sort((a,b)=>a.side-b.side).flatMap(f=>[round(f.loc[0]),round(f.loc[1]),round(f.lift)])]);
const cols=19,rows=Math.ceil(all.length/cols);
const data={fps:FPS,columns:cols,width:WIDTH,height:HEIGHT,scale:SCALE,anchor:ANCHOR,frames:move};
async function raster(n,ss){
 colors.fill(0);depth.fill(-1e6);model(all[n]);
 return await sharp(colors,{raw:{width:W,height:H,channels:4}}).resize(WIDTH*ss,HEIGHT*ss,{kernel:'lanczos3'}).raw().toBuffer();
}
async function main(){
 const full=process.argv.includes('--atlas'), ss=full?1:2;
 const samples=process.argv.slice(2).filter(k=>/^\d+$/.test(k)).map(Number);
 const frames=full?all.map((_,i)=>i):samples.length?samples:[0,6,11,14,20,27,60,63,67,77,202,233];
 const k=full?cols:Math.min(4,frames.length),w=WIDTH*ss,h=HEIGHT*ss;
 const sheet=Buffer.alloc(k*w*Math.ceil(frames.length/k)*h*4);
 let edges=0;
 for(let i=0;i<frames.length;i++){
  const raw=await raster(frames[i],ss),left=(i%k)*w,top=Math.floor(i/k)*h;
  for(let y=0;y<h;y++){
   if(raw[4*w*y+3]>25||raw[4*w*(y+1)-1]>25)edges++;
   raw.copy(sheet,((top+y)*k*w+left)*4,y*4*w,(y+1)*w*4);
  }
  for(let x=0;x<w;x++)if(raw[x*4+3]>25||raw[4*(w*(h-1)+x)+3]>25)edges++;
 }
 const image=sharp(sheet,{raw:{width:w*k,height:Math.ceil(frames.length/k)*h,channels:4}});
 if(!full){
  console.log((await image.flatten({background:'#eee'}).jpeg({quality:95}).toBuffer()).toString('base64'));
  return;
 }
 if(edges)throw new Error('Clipped samples: '+edges);
 const buf=await image.webp({quality:91,alphaQuality:100,effort:4,smartSubsample:true}).toBuffer();
 fs.writeFileSync(path.join(__dirname,'traveler.webp'),buf);
 fs.writeFileSync(path.join(__dirname,'track.json'),JSON.stringify(data));
 console.log('frames',frames.length,'atlas',w*k,h*rows,'bytes',buf.length,'clipped',edges);
 console.log('Contacts',times.map((n,i)=>[n,round(n/FPS),...contact[i+1].slice(0,2).map(round)]));
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
module.exports={data,all,raster};
