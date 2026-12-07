import pdfplumber,re,json
import os
HERE = os.path.dirname(os.path.abspath(__file__))
f = os.environ.get("ADILABAD_RAW", "/mnt/user-data/uploads/Adilabad&Nirmal all files").rstrip("/") + "/adilabad_data/raw_docs/eci_2023_telangana_results.pdf"
txt=""
with pdfplumber.open(f) as p:
    for pg in p.pages[:6]: txt+=(pg.extract_text() or '')+"\n"
res={}; cur=None
for line in txt.split("\n"):
    m=re.match(r'Constituency (\d+) - (.+?) TOTAL ELECTORS (\d+)',line)
    if m:
        n=int(m.group(1))
        if n>10: break
        cur={'no':n,'name':m.group(2),'electors':int(m.group(3)),'cands':[]}; res[n]=cur; continue
    if not cur: continue
    m=re.match(r'TURN OUT TOTAL: (\d+) (\d+) (\d+) ([\d.]+)',line)
    if m: cur['general'],cur['postal'],cur['total'],cur['turnout']=int(m.group(1)),int(m.group(2)),int(m.group(3)),float(m.group(4)); continue
    m=re.search(r'\b(GENERAL|SC|ST|NOTA)\s+(\S+)\s.*?(\d+)\s+(\d+)\s+(\d+)\s+(\S+)(\s+\d+)?$',line)
    if m and int(m.group(3))+int(m.group(4))==int(m.group(5)):
        party=m.group(2) if m.group(1)!='NOTA' else 'NOTA'
        g,po,t=int(m.group(3)),int(m.group(4)),int(m.group(5))
        if g+po!=t: print('WARN sum',line)
        cur['cands'].append({'party':party,'votes':t,'line':line})
for n,c in res.items():
    s=sum(x['votes'] for x in c['cands'])
    print(n,c['name'],c['electors'],c.get('total'),c.get('turnout'),'cands',len(c['cands']),'sum',s,'OK' if s==c.get('total') else 'MISMATCH')
json.dump(res,open(os.path.join(HERE,'eci2023.json'),'w'),indent=1)
