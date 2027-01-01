# 下載臺北市建管處「公寓大廈組織報備查詢」，整理成 communities.json：[[行政區,[[社區名,地址],...]],...]
import csv,io,json,re,sys,urllib.request
URL='https://data.taipei/api/frontstage/tpeod/dataset/resource.download?rid=b879cc87-7f42-4911-8093-d1f055ea9c45'
raw=open(sys.argv[1],'rb').read() if len(sys.argv)>1 else urllib.request.urlopen(urllib.request.Request(URL,headers={'User-Agent':'sunmap community list (github.com/autopost-m/sunmap)'}),timeout=120).read()
for enc in('utf-8-sig','cp950'):
    try:text=raw.decode(enc);break
    except UnicodeDecodeError:pass
rows=csv.reader(io.StringIO(text));head=[h.strip() for h in next(rows)]
ni,ai,di=head.index('管委會名稱'),next(i for i,h in enumerate(head) if '地址' in h),head.index('行政區')
out,seen={},set()
for r in rows:
    if len(r)<=max(ni,ai,di) or not r[di].strip():continue
    d=r[di].strip();n=re.sub(r'\s','',r[ni]);n=re.sub(r'(公寓大廈|住戶)?(管理委員會|管理負責人|管理委員|管委會|管理組織).*$','',n);n=re.sub(r'^(臺北市|台北市)(?=.{3,})','',n)
    a=re.sub(r'\s','',r[ai]);a=re.sub(r'^.{0,3}[臺台]北市','',a);a=re.sub('^'+d,'',a);a=re.sub(r'^.{1,3}里(?=.+[路街道])','',a)
    a=re.sub(r'(?<!\d)巷','',a);a=re.sub(r'(?<!\d)弄','',a)
    if len(n)<2 or not re.search(r'\d',a) or (d,n) in seen:continue
    seen.add((d,n));out.setdefault(d,[]).append([n,a])
res=[[d,sorted(v)] for d,v in sorted(out.items())];total=sum(len(v) for _,v in res)
print(total,{d:len(v) for d,v in res})
if total<5000:sys.exit('筆數太少，不更新')
json.dump(res,open('communities.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
