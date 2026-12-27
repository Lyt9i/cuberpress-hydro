// Produce the same entry point for GitHub Pages and double-clicking from disk.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const read = file => readFileSync(file, 'utf8');
const assets = readdirSync('dist/assets');
if (assets.length !== 2) throw Error('Unexpected split assets: '+assets.join());
const load = ext => read('dist/assets/'+assets.find(f => f.endsWith(ext)));
const fonts = 'src/assets/fonts/';
const notices = ['LICENSE-PistonPad', 'THIRD_PARTY_NOTICES.txt', ...readdirSync(fonts).filter(f=>f.endsWith('.txt')).map(f=>fonts+f)]
  .map(f=>f+'\n'+read(f)).join('\n\n');
const html = read('dist/studio.html')
  .replace(/<script [^>]+src="[^"]+\.js"><\/script>/, () => '<script type="module">'+load('.js').replace(/<\/script/gi,'<\\/script')+'</script>')
  .replace(/<link [^>]*href="[^"]+\.css"[^>]*>/, () => '<style>'+load('.css')+'</style>')
  .replace('</body>', () => '<!--\n'+notices.replaceAll('--','- -')+'\n-->\n</body>');
if (!html.includes('<style>') || !html.includes('<script type="module">')) throw Error('Missing styles or JS');
writeFileSync('index.html', html);

