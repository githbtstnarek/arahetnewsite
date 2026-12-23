#!/usr/bin/env python3
"""Simple answers about coffee (basics for a buyer; the full encyclopedia is kept outside the repo): turns the texts in this folder into content/encyclopedia/{ru,hy,en}.json.
Run from the repo root before tools/build.py.
articles.txt  @number|title ru|title hy|title en, then lines r| h| e| = short answer|paragraph|paragraph...
glossary.txt  term ru|hy|en|meaning ru|hy|en|article number, j-<blog article> or empty|group (GR)|one more sentence ru|hy|en
sources.txt   article number|link|link..."""
import json,os,re
D=os.path.dirname(os.path.abspath(__file__))
rd=lambda f:open(os.path.join(D,f),encoding='utf-8').read()
SEC=[["Приготовить дома", "Պատրաստել տանը", "Brew at home", [59, 49, 58, 56, 54, 57, 60, 62]],
["Напитки и молоко", "Ըմպելիքներ և կաթ", "Drinks and milk", [66, 51, 64, 65]],
["Если вкус не нравится", "Եթե համը դուր չի գալիս", "If you do not like the taste", [73, 96, 97, 43, 52, 39]],
["Выбрать и посчитать", "Ընտրել և հաշվել", "Choose and count", [84, 16, 35, 36, 79, 85, 86]],
["Как устроена техника", "Ինչպես է աշխատում տեխնիկան", "How the equipment works", [78, 42, 50, 76]],
["Здоровье и уход за машиной", "Առողջություն և մեքենայի խնամք", "Health and machine care", [74, 81, 40]]]
GR=[['d','Напитки','Ըմպելիքներ','Drinks'],['t','Вкус','Համ','Taste'],['b','Зерно и обжарка','Հատիկ և բովում','Beans and roasting'],['p','Приготовление','Պատրաստում','Brewing'],['m','Техника и уход','Տեխնիկա և խնամք','Equipment and care']]
TR=dict(zip('абвгдеёжзийклмнопрстуфхцчшщъыьэюя',['a','b','v','g','d','e','e','zh','z','i','y','k','l','m','n','o','p','r','s','t','u','f','h','c','ch','sh','sch','','y','','e','yu','ya']))
slug=lambda s:'-'.join(re.sub(r'[^a-z0-9]+',' ',''.join(TR.get(c,c) for c in s.lower())).split()[:7])
src={int(l.split('|')[0]):[u for u in l.split('|')[1:] if u] for l in rd('sources.txt').split('\n') if l}
arts=[]
for b in re.split(r'(?m)^@',rd('articles.txt')):
    if not b.strip():continue
    L=b.strip().split('\n');n,*t=L[0].split('|');body={x[0]:x[2:].split('|') for x in L[1:]}
    assert len(t)==3 and set(body)=={'r','h','e'} and len({len(v) for v in body.values()})==1,L[0]
    arts.append((int(n),t,[body[k] for k in 'rhe']))
order=[n for s in SEC for n in s[3]];assert sorted(order)==sorted(a[0] for a in arts)
arts.sort(key=lambda a:order.index(a[0]));sl={a[0]:slug(a[1][0]) for a in arts}
assert len({slug(a[1][0]) for a in arts})==len(arts)
terms=[l.split('|') for l in rd('glossary.txt').split('\n') if l];assert all(len(t)==11 for t in terms)
os.makedirs('content/encyclopedia',exist_ok=True)
for i,lang in enumerate(['ru','hy','en']):
    o={'s':[{'t':s[i],'n':len(s[3])} for s in SEC],
       'a':[{'g':sl[n],'t':t[i],'l':b[i][0],'p':b[i][1:],'src':src.get(n,[])} for n,t,b in arts],
       'd':[{'t':g[1+i],'w':sorted(([t[i],t[3+i]+' '+t[8+i],t[6] if t[6][:1] in ('','j') else 'e-'+sl[int(t[6])]] for t in terms if t[7]==g[0]),key=lambda x:x[0].lower().replace('ё','е'))} for g in GR]}
    f='content/encyclopedia/%s.json'%lang
    json.dump(o,open(f,'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'));print(f,os.path.getsize(f)//1024,'KB')
