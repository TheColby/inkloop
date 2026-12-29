const $=s=>document.querySelector(s)
const canvas=$('canvas'), ctx=canvas.getContext('2d'), dialog=$('dialog')
const colors=['#f43e19','#184dda','#eda600']
const original=document.documentElement.outerHTML
const historyStack=[]
let state,pen=0,active=null,context,source,start,duration,frame

function example(){
  const strokes=[]
  for(let j=0;j<2;j++){
    const path=[]
    for(let i=0;i<=180;i++){
      const a=i/180
      const x=j ? 7+240*a+17*Math.sin(6*Math.PI*a) : 254*a
      const y=j ? 73+42*Math.sin(6*Math.PI*a+.4) : 58-44*Math.sin(4*Math.PI*a-.32)*(1-.28*a)
      path.push([Math.round(x),Math.round(y)])
    }
    strokes.push([j,path])
  }
  for(let i=0;i<16;i++) strokes.push([2,[[4+16*i,[21,92,68,107,38,19,75,31][i%8]]]])
  return strokes
}
function message(s){$('#hint').textContent=s}
try{
  const raw=location.hash.slice(1)||$('#seed').textContent
  state=raw?decode(raw):{strokes:example(),bpm:104,scale:Object.keys(scales)[0]}
}catch{
  message('Could not read this sketch. Showing the example.')
  state={strokes:example(),bpm:104,scale:Object.keys(scales)[0]}
}
state=settings(state)
state.sounds=[...state.sounds]
const baseline=encode(state)
$('#restore').hidden=!(location.hash||$('#seed').textContent)
$('#restore').onclick=()=>{
 if(active!==null)return
 remember();state=decode(baseline);pen=0;grid();update()
 message('Original restored. Undo to recover your remix.')
}
const roots=['C','C♯ / D♭','D','D♯ / E♭','E','F','F♯ / G♭','G','G♯ / A♭','A','A♯ / B♭','B']
roots.forEach((name,i)=>$('#root').add(new Option(name,i)))
patches.forEach(([name],i)=>$('#sound').add(new Option(name,i)))
for(const name of Object.keys(scales))$('#mode').add(new Option(name,name))
function grid(){
 const {beats,num,den,root,custom,scale,bpm,sounds}=state
 $('#octaves').value=state.octaves
 $('#root').value=root
 $('#sound').value=sounds[pen]
 $('#mode').value=scale
 $('#custom').value=custom
 $('#tuning').hidden=scale!=='Custom'
 const size=(scales[scale]||parseTuning(custom)).length
 $('#degree').textContent=size+' tones per octave'+(size*state.octaves>127?' · Narrow the range to reach every step.':'')
 $('#tempo').value=bpm
 $('#num').value=num
 $('#den').value=den
 $('#beatsCount').value=beats
 $('#beatsCount').max=Math.min(64,16*den)
 const bars=Math.floor(beats/num),extra=beats%num
 $('#meter').textContent=[bars?bars+' bar'+(bars===1?'':'s'):'',extra?extra+' beat'+(extra===1?'':'s'):''].filter(Boolean).join(' + ')+' · '+seconds(state).toFixed(2)+' s'
 const row=$('#beats')
 row.style.gridTemplateColumns='repeat('+beats+',minmax(0,1fr))'
 const stride=Math.ceil(beats*24/(canvas.clientWidth||1000))
 row.innerHTML=Array.from({length:beats},(_,i)=>{
   const first=i%num===0
   const visible=stride===1||i%(num*Math.ceil(stride/num))===0
   return '<span class="'+(first?'bar':'')+'">'+(visible?(stride===1?i%num+1:Math.floor(i/num)+1):'')+'</span>'
 }).join('')
 $('#paper').style.setProperty('--bar',100*num/beats+'%')
 canvas.style.backgroundSize=100/(beats*4)+'% 6.25%'
 document.querySelectorAll('.pen').forEach((b,i)=>{
   b.title=patches[sounds[i]][0]
   b.setAttribute('aria-label',['Red','Blue','Gold'][i]+' · '+b.title)
 })
}
grid()
function change(s){
 const next={...state,...s}
 if(next.beats>16*next.den){
   message('This meter allows up to '+16*next.den+' beats per loop. Shorten the loop first.')
   grid();return
 }
 if(encode(next).length>8500){message('Sketch full. Undo a stroke first.');grid();return}
 remember();state=next
 grid();update()
}
$('#octaves').onchange=e=>change({octaves:+e.target.value})
$('#root').onchange=e=>change({root:+e.target.value})
$('#sound').onchange=e=>{
 const sounds=state.sounds.slice()
 sounds[pen]=+e.target.value
 change({sounds})
}
$('#custom').onchange=e=>{
 try{
  const custom=e.target.value.trim().replace(/\s+/g,' ')
  if(!/^[0-9., /]+$/.test(custom))throw Error('Use numbers, spaces, commas and ratios only.')
  parseTuning(custom)
  change({custom,octaves:Math.min(state.octaves,Math.floor(127/parseTuning(custom).length))})
  message('Custom tuning applied.')
 }catch(err){message(err.message);grid()}
}
for(const [id,key,max] of [['num','num',64],['den','den',32],['beatsCount','beats',64]]){
 $('#'+id).onchange=e=>change({[key]:Math.max(1,Math.min(max,Math.round(+e.target.value||state[key])))})
}
$('#one').onclick=()=>change({beats:state.num})
document.querySelectorAll('.pen').forEach((b,i)=>{
  b.style.setProperty('--color',colors[i])
  b.onclick=()=>{
    pen=i
    document.querySelectorAll('.pen').forEach((el,k)=>el.setAttribute('aria-pressed',k===i))
    $('#sound').value=state.sounds[pen]
  }
})
$('.pen').click()

function paint(){
  const w=canvas.width,h=canvas.height
  ctx.clearRect(0,0,w,h)
  ctx.lineCap='round'
  ctx.globalCompositeOperation='multiply'
  let seed=12
  function noise(){seed=seed*16807%2147483647;return seed/2147483647-.5}
  for(const [v,pts] of state.strokes){
    ctx.strokeStyle=ctx.fillStyle=colors[v]
    const width=Math.max(9*devicePixelRatio,w/48)*[1,.38,.73][v]
    if(pts.length===1){
      ctx.beginPath()
      ctx.arc(pts[0][0]*w/256,pts[0][1]*h/128,width*.62,0,Math.PI*2)
      ctx.fill()
      continue
    }
    for(let pass=0;pass<10;pass++){
      ctx.globalAlpha=pass?.42:1
      let prev
      for(let i=0;i<pts.length;i++){
        const [x,y]=pts[i]
        const size=width*(.62+.37*Math.sin(12*i/pts.length+.5))
        const off=pass?size*(pass-5)/8:0
        const point=[x*w/256+off,y*h/128+off+(pass?noise()*size*.3:0)]
        if(prev){
          ctx.beginPath()
          ctx.lineWidth=pass?Math.max(1,size*.085):size
          ctx.moveTo(...prev);ctx.lineTo(...point);ctx.stroke()
        }
        prev=point
      }
    }
    ctx.globalAlpha=1
  }
}
new ResizeObserver(()=>{
  grid()
  canvas.width=canvas.clientWidth*devicePixelRatio
  canvas.height=canvas.clientHeight*devicePixelRatio
  paint()
}).observe(canvas)

function remember(){
  historyStack.push(encode(state))
  if(historyStack.length>50) historyStack.shift()
}
function draw(e){
  if(active!==e.pointerId)return
  const r=canvas.getBoundingClientRect()
  const coord=(x,n)=>Math.min(n-1,Math.max(0,Math.floor(x*n)))
  const p=[coord((e.clientX-r.left)/r.width,256),coord((e.clientY-r.top)/r.height,128)]
  const pts=state.strokes.at(-1)[1]
  if(String(pts.at(-1))===String(p))return
  pts.push(p)
  if(encode(state).length>8000){
    pts.pop()
    if(!pts.length)state.strokes.pop()
    finish(e)
    message('Sketch full. Export it or undo a stroke to make room.')
    return
  }
  paint()
}
canvas.onpointerdown=e=>{
  if(active!==null||e.button!==0)return
  active=e.pointerId
  canvas.setPointerCapture(active)
  remember()
  state.strokes.push([pen,[]])
  draw(e)
}
function finish(e){
  if(active!==e.pointerId)return
  active=null
  update()
}
canvas.onpointermove=draw
canvas.onlostpointercapture=finish
canvas.onpointerup=e=>{draw(e);finish(e)}
function replace(strokes){if(active!==null)return;remember();state.strokes=strokes;update()}
$('#undo').onclick=()=>{if(active===null&&historyStack.length){state=decode(historyStack.pop());pen=Math.min(pen,state.sounds.length-1);grid();update()}}
$('#clear').onclick=()=>replace([])
$('#demo').onclick=()=>replace(example())
$('#tempo').onchange=e=>{
  remember();state.bpm=Math.max(60,Math.min(180,Math.round(+e.target.value||104)))
  grid();update()
}
$('#mode').onchange=e=>{
 const scale=e.target.value
 const size=(scales[scale]||parseTuning(state.custom)).length
 change({scale,octaves:Math.min(state.octaves,Math.floor(127/size))})
}

function stop(){
  source?.stop()
  source=null
  cancelAnimationFrame(frame)
  $('#cursor').hidden=true
  $('#play').textContent='▶ Play'
}
function play(keep=false){
  const data=render(state)
  const buffer=context.createBuffer(1,data.length,44100)
  buffer.copyToChannel(data,0)
  const now=context.currentTime
  const phase=keep?((now-start)/duration)%1:0
  stop()
  source=context.createBufferSource()
  source.buffer=buffer
  source.loop=true
  source.connect(context.destination)
  duration=buffer.duration
  start=now-phase*duration
  source.start(now,phase*duration)
  $('#play').textContent='■ Stop'
  $('#cursor').hidden=false
  function tick(){
    $('#cursor').style.left=100*((context.currentTime-start)/duration%1)+'%'
    frame=requestAnimationFrame(tick)
  }
  tick()
}
function update(){
  paint()
  if(source)play(true)
  if(location.hash)try{history.replaceState(null,'',location.href.split('#')[0])}catch{}
}
$('#play').onclick=async()=>{
  if(source)return stop()
  try{
    context ||= new AudioContext()
    await context.resume()
    if(!source)play()
  }catch{message('Audio unavailable. Try exporting WAV.')}
}
document.onkeydown=e=>{
  if(dialog.open||e.repeat||active!==null)return
  if(e.code==='Space'&&!e.target.matches('input,select,button')){e.preventDefault();$('#play').click()}
  if((e.metaKey||e.ctrlKey)&&e.key==='z'&&!e.target.matches('input')){e.preventDefault();$('#undo').click()}
}
function save(data,type,ext){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([data],{type}))
  a.download='inkloop.'+ext
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  dialog.close()
}
$('#save').onclick=()=>{if(active===null)dialog.showModal()}
$('#audio').onclick=()=>save(wav(render(state)),'audio/wav','wav')
for(const [id,encoder,type] of [['mp3',mp3,'audio/mpeg'],['flac',flac,'audio/flac']]){
 $('#'+id).onclick=()=>{
  try{save(encoder(render(state)),type,id)}
  catch(err){dialog.close();message('Export failed. '+err.message)}
 }
}
$('#notes').onclick=()=>{
 try{
  save(midi(state),'audio/midi','mid')
  message('MIDI uses ±2 semitone pitch bends.'+(Number.isInteger(Math.log2(state.den))?'':' This denominator requires an adjusted MIDI tempo and meter.'))
 }catch(err){dialog.close();message(err.message)}
}
$('#page').onclick=()=>{
  const html=original.replace(/(<script id="seed"[^>]*>)[^<]*/,(_,tag)=>tag+encode(state))
  save('<!doctype html>'+html,'text/html','html')
}
$('#link').onclick=$('#share').onclick=async()=>{
  if(active!==null)return
  const base=/^https?:$/.test(location.protocol)?location.href.split('#')[0]:'https://thecolby.github.io/inkloop/'
  const url=base+'#'+encode(state)
  if(dialog.open)dialog.close()
  if(url.length>32000){message('Large drawing. Export editable HTML to share this sketch.');return}
  try{await navigator.clipboard.writeText(url);message('Remix link copied. Open it and press Play.')}catch{prompt('Copy this remix link',url)}
}
if(location.hash)message('Press Play to hear the sketch. Draw a new part, then copy your remix link.')
