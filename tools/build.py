#!/usr/bin/env python3
"""Build step for the Arahet site (run from the repo root after editing js/app.js, css/site.css or index.html).
1. Stamps cache versions on css/site.css and js/app.js in index.html.
2. Points canonical, hreflang, Open Graph and JSON-LD at SITE.
3. Writes 404.html.
Then run tools/prerender.js (static pages per route and language + sitemap.xml).
When the site moves to its own domain, change SITE here and in tools/prerender.js, run both again."""
import hashlib,re,json
SITE='https://githbtstnarek.github.io/arahetnewsite/'
h=lambda f:hashlib.md5(open(f,'rb').read()).hexdigest()[:8]
a=open('js/app.js').read();a=re.sub(r"const SITE='[^']*';","const SITE='%s';"%SITE,a,count=1);a=re.sub(r"const CMV='[^']*';","const CMV='%s';"%h('js/coffee-map.js'),a,count=1);a=re.sub(r"const ENV='[^']*';","const ENV='%s';"%hashlib.md5(b''.join(open('content/encyclopedia/%s.json'%l,'rb').read() for l in ['ru','hy','en'])).hexdigest()[:8],a,count=1);a=re.sub(r"const SSV='[^']*';","const SSV='%s';"%h('js/sub-scene.js'),a,count=1);a=re.sub(r"const CTV='[^']*';","const CTV='%s';"%hashlib.md5(b''.join(open(f,'rb').read() for f in ['js/coffeetech.js','js/three.min.js','js/yerevan.json'])).hexdigest()[:8],a,count=1);open('js/app.js','w').write(a)
s=open('index.html').read()
s=re.sub(r'href="css/site\.css(\?v=[^"]*)?"','href="css/site.css?v=%s"'%h('css/site.css'),s)
s=re.sub(r"js/app\.js\?v=[^'\"\s]*'","js/app.js?v=%s'"%h('js/app.js'),s)
s=re.sub(r'href="js/app\.js\?v=[^"]*"','href="js/app.js?v=%s"'%h('js/app.js'),s)
s=re.sub(r'<link rel="canonical"[^>]*>','<link rel="canonical" href="%s">'%SITE,s)
s=re.sub(r'(<link rel="alternate" hreflang="[^"]+" href="[^"]*">)+',''.join('<link rel="alternate" hreflang="%s" href="%s%s/">'%(l,SITE,l) for l in ['ru','hy','en'])+'<link rel="alternate" hreflang="x-default" href="%s">'%SITE,s)
s=re.sub(r'https://arahet\.com/img/','%simg/'%SITE,s)
s=s.replace('"https://arahet.com/#','"%s#'%SITE).replace('"url": "https://arahet.com/ru/"','"url": "%sru/"'%SITE).replace('"url": "https://arahet.com/"','"url": "%s"'%SITE)
open('index.html','w').write(s)
base=re.sub(r'https?://[^/]+','',SITE)
n=s.replace('<head>','<head>\n<base href="%s"><meta name="robots" content="noindex">'%base,1)
open('404.html','w').write(n)
print('ok',h('css/site.css'),h('js/app.js'))
