// Mockup generator only. Never modifies production source.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const tmp = fs.mkdtempSync('/tmp/pn-billboard-');
let town = fs.readFileSync(path.join(root, 'src/pixel/town.ts'), 'utf8')
  .replace(/from "\.\//g, 'from "' + root + '/src/pixel/')
  .replace(/from "\.\.\/\.\.\/shared\//g, 'from "' + root + '/shared/');
town = 'import { rect } from "' + root + '/src/pixel/grid";\nimport { textGrid } from "' + root + '/src/pixel/font";\n' + town;
town = town.replace('const busI = N - 2, busJ = 3;', 'const busI = 5, busJ = 3;');
// Reserve the apex for the billboard supports. Reserve both shelter tiles.
town = town.replace('const reserved = new Set<string>();', `const reserved = new Set<string>(['0,0', '0,1', '1,0', '1,1', '4,4']);`);
town = town.replace('// bus stop by the road', `// Mockup background billboard. Face clears the topmost roof by 20+ cells;
  // narrow supports stay inside the unoccupied apex, away from both home rows.
  const boardX = OX - 54, boardY = OY - 70;
  things.push({ d: 0, k: 0, draw: () => {
    rect(g,OX-12,boardY+34,4,48,'#9c8bc6');
    rect(g,OX+8,boardY+34,4,48,'#9c8bc6');
    rect(g,boardX,boardY,108,36,'#b5a4dc');
    rect(g,boardX+3,boardY+3,102,29,'#fff1b8');
    stamp(g,textGrid('DRINK WATER','#6c6690'),boardX+23,boardY+8);
    stamp(g,textGrid('CALL YOUR MOM','#6c6690'),boardX+16,boardY+19);
  }});
  const shelter2 = center(4,4);
  things.push({d: 7.8, k: 1, draw: () => {
    stamp(g,SHELTER,shelter2[0]-10,shelter2[1]-16);
    stamp(g,SIGN,shelter2[0]+14,shelter2[1]-12);
  }});
  // bus stop by the road`);
fs.writeFileSync(path.join(tmp,'town.ts'), town);
const entry = `import {drawTown} from '${tmp}/town';
import {drawTown as originalTown} from '${root}/src/pixel/town';
import {DEFAULT_LOOK,TOP_COLORS,HAIRSTYLES} from '${root}/src/pixel/character';
import {writeFileSync} from 'node:fs';
const members=Array.from({length:12},(_,i)=>({id:String(i),slot:i,status:'in' as const,health:{clean:3,fed:3,splatted:false},look:{...DEFAULT_LOOK,hair:HAIRSTYLES[i],top:TOP_COLORS[i%TOP_COLORS.length]}}));
const scene=drawTown(members,20,'day'); const original=originalTown(members,20,'day');
const {OX,OY}=scene.L;
const point=(i:number,j:number)=>[OX+(i-j)*24,OY+(i+j+1)*12];
const box=(x:number,y:number,w:number,h:number)=>({x,y,w,h});
const shelters=[point(5,3),point(4,4)];
const regions=[box(OX-54,OY-70,108,36),box(OX-12,OY-36,4,48),box(OX+8,OY-36,4,48),...shelters.flatMap(([x,y])=>[box(x-10,y-16,20,14),box(x+14,y-12,5,10)])];
let collisions=0;
for(const b of regions)for(let y=b.y;y<b.y+b.h;y++)for(let x=b.x;x<b.x+b.w;x++)if(original.grid.own?.[y]?.[x]!=null)collisions++;
if(collisions)throw new Error('Billboard/shelter intersects '+collisions+' existing building/character cells');
// All existing owned pixels survive the mockup composition, including health effects.
let changedOwned=0;
for(let y=0;y<original.grid.h;y++)for(let x=0;x<original.grid.w;x++)if(original.grid.own?.[y]?.[x]!=null && original.grid.cells[y][x]!==scene.grid.cells[y][x])changedOwned++;
if(changedOwned)throw new Error('Changed '+changedOwned+' building/character cells');
writeFileSync('${__dirname}/grid.json',JSON.stringify(scene.grid));
console.log(JSON.stringify({residents:12,layout:scene.L,collisions,changedOwned,regions}));`;
fs.writeFileSync(path.join(tmp,'entry.ts'),entry);
execFileSync(path.join(root,'node_modules/.bin/esbuild'),[path.join(tmp,'entry.ts'),'--bundle','--platform=node','--format=esm','--outfile='+path.join(tmp,'entry.mjs')],{stdio:'inherit'});
execFileSync(process.execPath,[path.join(tmp,'entry.mjs')],{stdio:'inherit'});
const htmlPath=path.join(__dirname,'index.html');
let html=fs.readFileSync(htmlPath,'utf8');
html=html.replace(/const grid=.*?;const canvas=/s,'const grid='+fs.readFileSync(path.join(__dirname,'grid.json'),'utf8')+';const canvas=');
html=html.replace('overflow:hidden;display:flex;justify-content:center;height:320px;', 'overflow:auto;display:block;height:460px;');
html=html.replace('Two bus shelters in the central green.<br>One elevated billboard for this town.', '12 residents. No homes or people covered.<br>Swipe across the town to see every home.');
html=html.replace("let balance=18;", "document.querySelector('.map').scrollLeft=Math.floor((grid.w-document.querySelector('.map').clientWidth)/2);let balance=18;");
fs.writeFileSync(htmlPath,html);
