from PIL import Image
import json,base64,io,pathlib
p=pathlib.Path(__file__).parent
scenes=json.loads((p/'scenes.json').read_text()); data=[]
for s in scenes:
 g=s.pop('grid'); im=Image.new('RGB',(g['w'],g['h']),'#d6e8f2'); px=im.load()
 for y,row in enumerate(g['cells']):
  for x,c in enumerate(row):
   if c: px[x,y]=tuple(bytes.fromhex(c[1:]))
 name=f"option-{s['option']+1}-{s['count']}-{s['mode']}.png";im.save(p/name)
 buf=io.BytesIO();im.save(buf,format='PNG');s['src']='data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode();s['w'],s['h']=im.size;data.append(s)
 if s['count']==12 and s['mode']=='welcome':
  x,y=s['focus'].values();im.crop((x-140,y-100,x+140,y+100)).resize((560,400),Image.Resampling.NEAREST).save(p/f"detail-{s['option']+1}.png")
font=base64.b64encode((p/'../../src/assets/pn-pixel.woff').resolve().read_bytes()).decode()
html='''<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
@font-face{font-family:PN;src:url(data:font/woff;base64,FONT)}
*{box-sizing:border-box}body{margin:0;color:var(--foreground,#3e3858);font:16px PN,monospace}button,select{font:16px PN,monospace;color:#51486e;background:#fbf3e6;border:2px solid #9c8bc6;padding:9px;cursor:pointer}button[aria-pressed=true]{background:#cfc0ee}nav,.controls{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}nav button{flex:1;min-width:80px}h2{font-size:24px;margin:16px 0 6px}p{line-height:1.5;margin:8px 0 12px}.muted{font-size:12px;color:var(--muted-foreground,#77718a)}.view{background:#d6e8f2;overflow:auto;max-width:100%;height:300px;border:3px solid #b5a4dc;touch-action:pan-x pan-y}canvas{display:block;image-rendering:pixelated}.label{font-size:12px;margin:14px 0 6px}.detail{height:220px}.controls button{font-size:12px}.message{padding:12px;background:#e3eedc;color:#51486e;border:2px solid #a5d38e}#note{min-height:48px}.compare{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(210px,1fr))}.mini{height:190px}h3{font-size:16px;margin:8px 0}footer{margin-top:16px;font-size:12px;line-height:1.5}
</style></head><body>
<nav aria-label="Placement"><button data-option="0">1. Billboard</button><button data-option="1">2. Two signs</button><button data-option="2">3. House-side</button></nav>
<div class="controls"><button id="count">12 residents</button><button id="message">Welcome message</button><button id="zoom">Phone close view</button></div>
<h2 id="title"></h2><p id="note"></p>
<div class="view" id="town"><canvas></canvas></div><div class="muted">Swipe to explore. Whole-pixel view, no shrinking the town.</div>
<div class="label">SIGN DETAIL</div><div class="view detail" id="detail"><canvas></canvas></div>
<p class="message" id="copy"></p>
<div class="label">COMPARE PLACEMENTS · SAME TOWN AND SCALE</div><div class="compare" id="compare"></div>
<footer>All options change the same town message. Sign item: 3 BUX. House-side is a placement option, not a private sign. Mockup only.</footer>
<script>const scenes=DATA;const titles=['Compact isometric billboard','Two signs on the green','A little house-side sign'];const notes=['Familiar town entrance, with lilac trim and painted wood. Still the most visible option.','Two pastel signs share one town message. More playful, but takes up two spots on the green.','A quieter teal sign beside the last house. Least imposing, easier to miss.'];let option=0,count=12,mode='welcome',zoom=1;const images={};
function scene(o=option){return scenes.find(s=>s.option===o&&s.count===count&&s.mode===mode)}
function paint(el,s,scale,detail=false){const c=el.querySelector('canvas');c.width=s.w;c.height=s.h;c.style.width=s.w*scale+'px';c.style.height=s.h*scale+'px';c.getContext('2d').drawImage(images[s.src],0,0);el.scrollLeft=Math.round(s.focus.x*scale-el.clientWidth/2);el.scrollTop=Math.round(s.focus.y*scale-el.clientHeight/2);}
function render(){document.querySelector('#title').textContent=titles[option];document.querySelector('#note').textContent=notes[option];document.querySelectorAll('[data-option]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.option===option)));document.querySelector('#count').textContent=count+' residents';document.querySelector('#message').textContent=mode==='welcome'?'Welcome message':'Custom message';document.querySelector('#zoom').textContent=zoom===1?'Phone close view':'Town view';paint(document.querySelector('#town'),scene(),zoom);paint(document.querySelector('#detail'),scene(),2,true);document.querySelector('#copy').textContent=mode==='welcome'?'Welcome to Clover':'Drink water';document.querySelector('#compare').innerHTML='';for(let o=0;o<3;o++){const a=document.createElement('section');a.innerHTML='<h3>'+['1. Billboard','2. Two signs','3. House-side'][o]+'</h3><div class="view mini"><canvas></canvas></div>';document.querySelector('#compare').append(a);paint(a.querySelector('.view'),scene(o),1)}}
document.querySelectorAll('[data-option]').forEach(b=>b.onclick=()=>{option=+b.dataset.option;render()});document.querySelector('#count').onclick=()=>{count=count===12?4:12;render()};document.querySelector('#message').onclick=()=>{mode=mode==='welcome'?'message':'welcome';render()};document.querySelector('#zoom').onclick=()=>{zoom=zoom===1?2:1;render()};Promise.all(scenes.map(s=>new Promise(r=>{const i=new Image;i.onload=()=>{images[s.src]=i;r()};i.src=s.src}))).then(()=>{render();window.addEventListener('resize',render)});
</script></body></html>'''.replace('FONT',font).replace('DATA',json.dumps(data))
(p/'index.html').write_text(html)
