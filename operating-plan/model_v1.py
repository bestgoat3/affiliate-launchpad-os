import math,json
AVG397=.6*397+.4*(247+247*.88)
HT=.40*3600+.35*3600*.92+.25*3900*.90   # cash collected per $3.6K sale: full / financing-BNPL (8% fee) / in-house plan 3x1300 (10% default)
out={}
for views in (20e6,25e6,30e6):
  comments=views*.85*.005; replies=comments*.30; dmregs=replies*.40; yt=150000*.015*.40
  regs=dmregs+yt; att=regs*.30
  kit=regs*.08; kitR=kit*27; bumpR=kit*.30*17
  mid=att*.10; midR=mid*AVG397
  apps=att*.10; held=apps*.70; ht=held*.35; htR=ht*HT
  community=6*mid; ic=community*.40*.08/3; icR=ic*HT
  newIC=ht+ic; active=newIC*3; pods=math.ceil(active/20)
  coaches=max(1,math.ceil(pods/10)); csm=max(1,math.ceil(active/300)); closers=max(1,math.ceil(held/100))
  setters=max(1,math.ceil(replies/12000))
  gross=kitR+bumpR+midR+htR+icR
  ref=(kitR+bumpR+midR)*.07+(htR+icR)*.05
  comm=(htR+icR)*.95*.12; proc=gross*.03
  team=[('Karl: face, 3 group calls a week, class pitch',1,0),('Content lead (taste, hooks, QC sign-off)',1,6000),('Video QC reviewers',2,2500),
   ('Human setters (hot leads, voice notes)',setters,2500),('Closers (base; 12% commission)',closers,1000),('Head coach / program lead',1,7000),
   ('Pod coaches (10 pods of 20 each)',max(0,coaches-1),5000),('Customer success managers',csm,4500),('Ops and automation manager',1,5000),
   ('Support and community moderator',1,2500),('Finance and payments (part-time)',1,2000)]
  payroll=sum(n*c for _,n,c in team); heads=sum(n for _,n,_ in team)
  tools=9000
  net=gross-ref-comm-proc-payroll-tools
  out[int(views/1e6)]=dict(comments=comments,dmday=comments/30,replies=replies,regs=regs,att=att,kitR=kitR,bumpR=bumpR,mid=mid,midR=midR,apps=apps,held=held,ht=ht,htR=htR,community=community,ic=ic,icR=icR,newIC=newIC,active=active,pods=pods,coaches=coaches,csm=csm,closers=closers,setters=setters,gross=gross,ref=ref,comm=comm,proc=proc,payroll=payroll,heads=heads,tools=tools,net=net,team=team,HT=HT)
for k,o in out.items():
  print(k,{a:round(b,1) if isinstance(b,float) else b for a,b in o.items() if a!='team'})
json.dump(out,open('/tmp/claude-0/s/166402464877/scratchpad/ops.json','w'))
