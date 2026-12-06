import math,json
AVG397=.6*397+.4*(247+247*.88)
SRC={ # downstream by source, same in all scenarios
 'dm':dict(show=.30,kit=.08,conv=.10,apply=.10,close=.30),
 'paid':dict(show=.20,kit=.05,conv=.06,apply=.05,close=.25),
 'yt':dict(show=.35,kit=.08,conv=.12,apply=.12,close=.30)}
S={
 'Okay':dict(buckets=[(.934,150),(.06,2000),(.0055,20000),(.0005,150000)],cr=.003,adsp=20000,cpl=15,boostN=3,boostD=50,cpm=8,ytv=50000,ytc=.01,ytl=.35,tools=2000),
 'Good':dict(buckets=[(.802,300),(.17,3000),(.025,25000),(.003,300000)],cr=.005,adsp=35000,cpl=11,boostN=5,boostD=75,cpm=6,ytv=150000,ytc=.015,ytl=.40,tools=5000),
 'Great':dict(buckets=[(.692,400),(.25,3500),(.05,30000),(.008,400000)],cr=.007,adsp=50000,cpl=8,boostN=8,boostD=100,cpm=5,ytv=400000,ytc=.02,ytl=.45,tools=10000),
}
POSTS=12000; DMSHARE=.85; REPLY=.30; REG=.40; BUMP=.30; HELD=.70; REF=.07; COMM=.12; PROC=.03
out={}
for k,v in S.items():
  views=sum(POSTS*s*a for s,a in v['buckets']); viralviews=POSTS*v['buckets'][-1][0]*v['buckets'][-1][1]
  boost=v['boostN']*v['boostD']*30; bviews=boost/v['cpm']*1000
  comments=views*DMSHARE*v['cr']+bviews*v['cr']*.6
  replies=comments*REPLY
  regs={'dm':replies*REG,'paid':v['adsp']/v['cpl'],'yt':v['ytv']*v['ytc']*v['ytl']}
  r=dict(att=0,kitR=0,bumpR=0,mid=0,apps=0,held=0,ht=0)
  for s,n in regs.items():
    d=SRC[s]; kb=n*d['kit']; r['kitR']+=kb*27; r['bumpR']+=kb*BUMP*17
    a=n*d['show']; r['att']+=a; r['mid']+=a*d['conv']; ap=a*d['apply']; r['apps']+=ap; h=ap*HELD; r['held']+=h; r['ht']+=h*d['close']
  midR=r['mid']*AVG397; htR=r['ht']*3600
  community=6*r['mid']; ic=community*.40*.08/3; icR=ic*3600
  gross=r['kitR']+r['bumpR']+midR+htR+icR
  ref=gross*REF; comm=(htR+icR)*(1-REF)*COMM; proc=gross*PROC; ads=v['adsp']+boost
  # team
  closers=max(1,math.ceil(r['held']/100)); setters=max(1,math.ceil(replies/5000))
  icactive=3*(r['ht']+ic); coaches=max(1,math.ceil(icactive/60)); support=max(1,math.ceil((r['mid']+r['ht'])/400))
  team=[('Content lead / strategist',1,5000),('Video QC and editing',2 if k=='Okay' else 3 if k=='Good' else 5,2500),
        ('Account and posting managers',4 if k=='Okay' else 6 if k=='Good' else 8,1800),('Hook and script writer',1 if k!='Great' else 2,3000),
        ('YouTube long-form editor',1,3000),('Media buyer',1,5000 if k!='Great' else 7000),
        ('Human setters (AI handles first touch)',setters,2500),('Closers (base; commission separate)',closers,1000),
        ('Sales manager',0 if closers<4 else 1,6000),('Inner circle coaches',coaches,5000),('Community manager',1,4000),
        ('Customer support',support,2000),('Funnel and automation ops',1,4000)]
  payroll=sum(n*c for _,n,c in team)
  net=gross-ref-comm-proc-ads-payroll-v['tools']
  paidrev=0
  d=SRC['paid'];n=regs['paid'];a=n*d['show']
  paidrev=n*d['kit']*27*(1+BUMP*17/27)+a*d['conv']*AVG397+a*d['apply']*HELD*d['close']*3600
  out[k]=dict(posts=POSTS,views=views,viralposts=POSTS*v['buckets'][-1][0],viralshare=viralviews/views,median_bucket=v['buckets'][0][1],
    bviews=bviews,boost=boost,comments=comments,dmday=comments/30,replies=replies,regs=regs,regtot=sum(regs.values()),**r,midR=midR,htR=htR,
    community=community,ic=ic,icR=icR,gross=gross,ref=ref,comm=comm,proc=proc,ads=ads,adsp=v['adsp'],payroll=payroll,tools=v['tools'],net=net,
    team=team,headcount=sum(n for _,n,_ in team),paidroas=paidrev/v['adsp'],cpl=v['cpl'],buckets=v['buckets'],cr=v['cr'])
for k,o in out.items():
  print(f"\n== {k}: views {o['views']/1e6:.1f}M (viral posts {o['viralposts']:.0f}, {o['viralshare']*100:.0f}% of views) boosted {o['bviews']/1e6:.2f}M on ${o['boost']:,}")
  print(f" comments {o['comments']:,.0f} ({o['dmday']:,.0f}/day) replies {o['replies']:,.0f}; regs "+", ".join(f"{a} {b:,.0f}" for a,b in o['regs'].items())+f" = {o['regtot']:,.0f}; live {o['att']:,.0f}")
  print(f" kit ${o['kitR']:,.0f} bump ${o['bumpR']:,.0f} | $397 {o['mid']:,.0f} = ${o['midR']:,.0f} | calls {o['apps']:,.0f} booked {o['held']:,.0f} held {o['ht']:,.0f} closed ${o['htR']:,.0f}")
  print(f" community {o['community']:,.0f} -> IC/mo {o['ic']:,.1f} ${o['icR']:,.0f}")
  print(f" gross ${o['gross']:,.0f} ref ${o['ref']:,.0f} comm ${o['comm']:,.0f} proc ${o['proc']:,.0f} ads ${o['ads']:,.0f} payroll ${o['payroll']:,.0f} ({o['headcount']} ppl) tools ${o['tools']:,} NET ${o['net']:,.0f}; paid ROAS {o['paidroas']:.2f}")
json.dump(out,open('/tmp/claude-0/s/166402464877/scratchpad/model.json','w'))
