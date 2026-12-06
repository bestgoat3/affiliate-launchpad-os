import json
AVG397=.6*397+.4*(247+247*.88); HT=3409
PLAT=['Instagram','Facebook','TikTok','YouTube','Threads','X']
def ppd(age): return [3,4,5][age-1] if age<=3 else 5.5
def vpv(age,g,cap):
  if age<=3: return [60,120,200][age-1]
  return min(cap,300*g**(age-4))
def ob_day(age): return [10,10,20,20,30,30,40,40][age-1] if age<=8 else 50
CASES={'Low':(1.0,300),'Mid':(1.04,1500),'High':(1.08,4000)}
def run(g,cap):
  rows=[];prev=None
  for w in range(1,27):
    starts=[(1,PLAT[i//3]) for i in range(18)]+[(s,PLAT[(k)%6]) for k,s in enumerate(range(3,27,2))]
    acc=[(w-s+1,p) for s,p in starts if s<=w]
    posts=sum(ppd(a)*7 for a,_ in acc)
    v={p:0 for p in PLAT}
    for a,p in acc: v[p]+=vpv(a,g,cap)*ppd(a)*7
    views=sum(v.values()); dmv=v['Instagram']+v['Facebook']+v['TikTok']; tx=v['Threads']+v['X']; yt=v['YouTube']
    comments=dmv*.8*.006; dmword=dmv*.2*.002
    s_dm=comments*.12+dmword*.25
    s_tx=tx*.0005           # link-in-profile style, no DM automation
    s_yt=yt*.005*.04*.40    # shorts -> long-form -> description link -> page
    s_in=s_dm+s_tx+s_yt
    likers=views*.03; followers=views*.004
    ob=min(sum(ob_day(a)*7 for a,p in acc if p in('Instagram','Facebook','TikTok','Threads','X')), likers+followers)
    s_ob=ob*.15*.25
    rows.append(dict(w=w,accts=len(acc),posts=round(posts),vpv=round(views/posts),views=round(views),comments=round(comments),dms=round(dmword),follows=round(followers),s_in=round(s_in,1),ob=round(ob),s_ob=round(s_ob,1)))
  return rows
def funnel(su):
  form=su*.70; book=form*.15*.60; held=book*.70; ht_form=held*.20
  rest=su-book; kit=rest*.07; dn=(rest-kit)*.10; att=rest*.35; mid=att*.10; ht_cls=att*.03*.70*.30
  return dict(book=book,held=held,ht=ht_form+ht_cls,kit=kit,dn=dn,att=att,mid=mid,calls=held+att*.03*.70)
out={}
for name,(g,cap) in CASES.items():
  rows=run(g,cap);cum={'in':0,'ob':0}
  for i,r in enumerate(rows):
    for mode,su_key in (('in','s_in'),('ob',None)):
      su=r['s_in'] if mode=='in' else r['s_in']+r['s_ob']
      prevsu=(rows[i-1]['s_in'] if mode=='in' else rows[i-1]['s_in']+rows[i-1]['s_ob']) if i else 0
      f=funnel(su); fp=funnel(prevsu)
      rev=f['kit']*27+f['dn']*17+fp['mid']*AVG397+fp['ht']*HT   # class & calls land a week later
      r[mode]=dict(su=round(su),att=round(fp['att']),kit=round(f['kit']),dn=round(f['dn']),mid=round(fp['mid'],1),calls=round(fp['calls'],1),ht=round(fp['ht'],1),rev=round(rev))
      cum[mode]+=rev; r[mode]['cum']=round(cum[mode])
  out[name]=rows
  for r in rows:
    if r['w'] in (1,4,8,12,26): print(name,r['w'],r['accts'],r['posts'],r['vpv'],r['views'],r['comments'],'IN',r['in'],'OB',r['ob'])
  t=rows[-1]; print(name,'monthly views ~',round(sum(x['views'] for x in rows[-4:])),'cum in',cum['in'],'cum ob',cum['ob'])
# revenue per signup check
f=funnel(1000); print('per1000 signups rev', f['kit']*27+f['dn']*17+f['mid']*AVG397+f['ht']*HT, 'ht',f['ht'])
json.dump(out,open('/tmp/claude-0/s/166402464877/scratchpad/ramp2.json','w'))
