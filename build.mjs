import {readFileSync,writeFileSync} from 'node:fs'
const mark='data:image/png;base64,'+readFileSync('assets/inkloop.png').toString('base64')
const html=readFileSync('template.html','utf8').replace('assets/inkloop.png',mark).replace(/<script src="([\w./-]+\.js)"><\/script>/g,
  (_,file)=>'<script>'+readFileSync(file,'utf8')+'</script>')
const notices=['LICENSE','vendor/NOTICE','vendor/LGPL-3.0.txt']
  .map(file=>readFileSync(file,'utf8')).join('\n')
const attribution='<!-- Inkloop source and build instructions: https://github.com/TheColby/inkloop\n'+notices+'\n-->'
writeFileSync('inkloop.html',html.replace('<html lang="en">',tag=>tag+'\n'+attribution))
