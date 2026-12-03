import {drawTown} from '../../src/pixel/town';
import {DEFAULT_LOOK,HAIRSTYLES,TOP_COLORS,SKINS,HAIR_COLORS} from '../../src/pixel/character';
import {blank,rect,stamp,put} from '../../src/pixel/grid';
import {textGrid} from '../../src/pixel/font';
import {writeFileSync} from 'node:fs';
const out=decodeURIComponent(new URL('.',import.meta.url).pathname);
const members=Array.from({length:12},(_,i)=>({id:String(i),slot:i,status:'in' as const,health:{clean:3,fed:3,splatted:false},look:{...DEFAULT_LOOK,hair:HAIRSTYLES[i],top:TOP_COLORS[i%8],skin:SKINS[i%6],hairColor:HAIR_COLORS[i%8]}}));
function sign(lines:string[],w:number,accent:string,side:number=1){
 const h=lines.length*9+8,face=blank(w,h);rect(face,0,0,w,h,accent);rect(face,2,2,w-4,h-5,'#fbf3e6');rect(face,3,h-3,w-6,2,'#e29bb6');
 lines.forEach((s,i)=>{const t=textGrid(s,'#6c6690');if(t.w>w-8)throw Error('Text overflow '+s);stamp(face,t,Math.floor((w-t.w)/2),4+i*9)});
 const g=blank(w+3,h+Math.ceil(w/2)+10);const offset=side===1?0:Math.floor(w/2);
 for(const x of [7,w-10]){const y=h+Math.floor(side*x/2)+offset-1;rect(g,x,y,3,10,'#a87650');rect(g,x,y,1,10,'#e0b483')}
 for(let y=0;y<face.h;y++)for(let x=0;x<w;x++)if(face.cells[y][x])put(g,x,y+Math.floor(side*x/2)+offset,face.cells[y][x]!);
 // Tiny pastel end grain, rather than a dark outline.
 for(let x=0;x<w;x++)put(g,x,h+Math.floor(side*x/2)+offset,'#9c8bc6');
 return g;
}
const data:any[]=[];
for(const count of [4,12])for(const mode of ['welcome','message'])for(let option=0;option<3;option++){
 const base=drawTown(members.slice(0,count),20,'day',null);const g=base.grid;const {OX,OY,N}=base.L;
 const specs= option===0? [{lines:mode==='welcome'?['WELCOME TO','CLOVER']:['DRINK','WATER'],w:66,c:'#b5a4dc',x:OX-43,y:OY-61,side:1}]:option===1?[
 {lines:mode==='welcome'?['WELCOME']:['DRINK'],w:50,c:'#a0ccd0',x:OX-74,y:OY+94,side:1},
 {lines:mode==='welcome'?['TO CLOVER']:['WATER'],w:58,c:'#f5b9cf',x:OX+18,y:OY+105,side:-1}]:[{lines:mode==='welcome'?['WELCOME','TO CLOVER']:['DRINK','WATER'],w:58,c:'#a0ccd0',x:OX-(N-1)*24+72,y:OY+(N-1)*12+13,side:-1}];
 let touchedOwned=0;const regions:any[]=[];
 for(const s of specs){let b=sign(s.lines,s.w,s.c,s.side);if(option===0){const tall=blank(b.w,100); for(const x of [7,s.w-10]){const bottom=OY+Math.max(12,Math.ceil(Math.abs(s.x+x-OX)/2))+3-s.y;rect(tall,x,30,3,bottom-30,'#a87650');rect(tall,x,30,1,bottom-30,'#e0b483')}stamp(tall,b,0,0);b=tall;}for(let y=0;y<b.h;y++)for(let x=0;x<b.w;x++)if(b.cells[y][x]&&g.own?.[s.y+y]?.[s.x+x]!=null)touchedOwned++;stamp(g,b,s.x,s.y);regions.push({x:s.x,y:s.y,w:b.w,h:b.h})}
 if(touchedOwned)throw Error(`Owned overlap ${count} ${mode} ${option}: ${touchedOwned}`);
 const x0=Math.min(...regions.map(r=>r.x)),y0=Math.min(...regions.map(r=>r.y));const x1=Math.max(...regions.map(r=>r.x+r.w)),y1=Math.max(...regions.map(r=>r.y+r.h));
 data.push({count,mode,option,grid:{w:g.w,h:g.h,cells:g.cells},focus:{x:Math.floor((x0+x1)/2),y:Math.floor((y0+y1)/2)},regions});
}
writeFileSync(out+'scenes.json',JSON.stringify(data));console.log('12 scenes; zero covered home/resident cells.');
