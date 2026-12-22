#!/usr/bin/env python3
"""Coffee encyclopedia: turns the texts in this folder into content/encyclopedia/{ru,hy,en}.json.
Run from the repo root before tools/build.py.
articles.txt  @number|title ru|title hy|title en, then lines r| h| e| = short answer|paragraph|paragraph...
glossary.txt  term ru|hy|en|meaning ru|hy|en|article number
sources.txt   article number|link|link..."""
import json,os,re
D=os.path.dirname(os.path.abspath(__file__))
rd=lambda f:open(os.path.join(D,f),encoding='utf-8').read()
SEC=[(1,'История и традиции','Պատմություն և ավանդույթներ','History and traditions'),
(6,'Растение и сорта','Բույսը և սորտերը','The plant and its varieties'),
(12,'Ферма и урожай','Ֆերմա և բերք','Farm and harvest'),
(16,'От ягоды к зерну','Պտղից մինչև հատիկ','From cherry to bean'),
(23,'Кофе по странам','Սուրճն ըստ երկրների','Coffee by country'),
(29,'Обжарка и производство','Բովում և արտադրություն','Roasting and production'),
(37,'Свежесть, вода и помол','Թարմություն, ջուր և աղացվածք','Freshness, water and grind'),
(43,'Как вода берёт вкус','Ինչպես է ջուրը վերցնում համը','How water takes flavour'),
(49,'Эспрессо','Էսպրեսո','Espresso'),
(54,'Способы приготовления','Պատրաստման եղանակներ','Ways to brew'),
(64,'Молоко и напитки','Կաթ և ըմպելիքներ','Milk and drinks'),
(69,'Вкус и самочувствие','Համ և ինքնազգացողություն','Taste and wellbeing'),
(75,'Кофемашины и уход','Սրճեփ մեքենաներ և խնամք','Coffee machines and care'),
(83,'Цена и кофе в офисе','Գինը և սուրճը գրասենյակում','Price and office coffee'),
(89,'Кофейные автоматы','Սուրճի ավտոմատներ','Coffee vending'),
(94,'Для любопытных','Հետաքրքրասերների համար','For the curious')]
TR=dict(zip('абвгдеёжзийклмнопрстуфхцчшщъыьэюя',['a','b','v','g','d','e','e','zh','z','i','y','k','l','m','n','o','p','r','s','t','u','f','h','c','ch','sh','sch','','y','','e','yu','ya']))
slug=lambda s:'-'.join(re.sub(r'[^a-z0-9]+',' ',''.join(TR.get(c,c) for c in s.lower())).split()[:7])
src={int(l.split('|')[0]):[u for u in l.split('|')[1:] if u] for l in rd('sources.txt').split('\n') if l}
arts=[]
for b in re.split(r'(?m)^@',rd('articles.txt')):
    if not b.strip():continue
    L=b.strip().split('\n');n,*t=L[0].split('|');body={x[0]:x[2:].split('|') for x in L[1:]}
    assert len(t)==3 and set(body)=={'r','h','e'} and len({len(v) for v in body.values()})==1,L[0]
    arts.append((int(n),t,[body[k] for k in 'rhe']))
assert [a[0] for a in arts]==list(range(1,len(arts)+1))
assert len({slug(a[1][0]) for a in arts})==len(arts)
terms=[l.split('|') for l in rd('glossary.txt').split('\n') if l];assert all(len(t)==7 for t in terms)
os.makedirs('content/encyclopedia',exist_ok=True)
for i,lang in enumerate(['ru','hy','en']):
    o={'s':[{'t':s[1+i],'f':s[0],'to':(SEC[k+1][0] if k+1<len(SEC) else len(arts)+1)-1} for k,s in enumerate(SEC)],
       'a':[{'g':slug(t[0]),'t':t[i],'l':b[i][0],'p':b[i][1:],'src':src.get(n,[])} for n,t,b in arts],
       'd':sorted(([t[i],t[3+i],int(t[6])] for t in terms),key=lambda x:x[0].lower().replace('ё','е'))}
    f='content/encyclopedia/%s.json'%lang
    json.dump(o,open(f,'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'));print(f,os.path.getsize(f)//1024,'KB')
