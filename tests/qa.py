"""Run from any directory with Python 3.10+ and Node 18+. No network or live accounts."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit,unquote
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import os,subprocess,re,json
root=Path(__file__).resolve().parents[1]
os.chdir(root)
class Page(HTMLParser):
    def __init__(self,path):
        super().__init__()
        self.ids=Counter()
        self.scripts=[]
        self.in_script=False
        self.refs=[]
        self.feed(path.read_text(encoding='utf8'))
        self.close()
        assert not [i for i,n in self.ids.items() if n>1],path
        for src in self.refs:
            url=urlsplit(src)
            if not url.netloc and not url.scheme and url.path:
                assert Path(unquote(url.path)).is_file(),(path,src)
        for script in self.scripts:
            subprocess.run(['node','--check'],input=script,text=True,check=True)
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if a.get('id'):self.ids[a['id']]+=1
        if tag=='script':
            self.in_script=not a.get('src') and a.get('type','text/javascript') in ['text/javascript','application/javascript']
        if tag in ['script','link','img','source']:
            self.refs.append(a.get('src') or a.get('href') or '')
    def handle_data(self,text):
        if self.in_script and text.strip() and not text.strip().startswith('<!-- LAZY-LOADED MODULE:'):
            self.scripts.append(text)
    def handle_endtag(self,tag):
        if tag=='script':self.in_script=False
def syntax(f):
    subprocess.run(['node','--check',str(f)],check=True)
files=list(Path('js').rglob('*.js'))+[Path('sw.js')]
with ThreadPoolExecutor(max_workers=4) as pool:list(pool.map(syntax,files))
pages=[Page(p) for p in Path('.').glob('*.html')]
print(len(files),'JavaScript files,',len(pages),'pages and',sum(len(p.scripts) for p in pages),'inline scripts checked')
for f in Path('css').glob('*.css'):
    for ref in re.findall(r'url\(\s*["\x27]?([^"\x27)\s]+)',f.read_text()):
        u=urlsplit(ref)
        if not u.netloc and not u.scheme and u.path:assert (f.parent/unquote(u.path)).is_file(),(f,ref)
for icon in json.loads(Path('manifest.json').read_text())['icons']:assert Path(icon['src']).is_file()
for f in re.findall(r"file:\s*'(js/[^']+\.js)'",Path('js/bells-n-barz-boot.js').read_text()):assert Path(f).is_file(),f
for f in sorted(Path('tests').glob('*.cjs')):
    for tz in (['Africa/Nairobi','America/New_York'] if f.name=='progress.cjs' else ['Africa/Nairobi']):
        subprocess.run(['node',str(f)],env={**os.environ,'TZ':tz},check=True)
print('QA checks passed')
