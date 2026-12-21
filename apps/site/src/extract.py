import re, sys
s=open('src/page.en.html').read()
s=re.sub(r'<script.*?</script>','',s,flags=re.S)
out=[]
def add(t):
    t=t.strip()
    if t and re.search(r'[A-Za-z]{2}',t) and t not in out: out.append(t)
for t in re.findall(r'>([^<>]+)<',s): add(t)
for t in re.findall(r'(?:aria-label|alt|content|data-cycle|data-out)="([^"]*)"',s): add(t)
for t in re.findall(r"data-lanes='([^']*)'",s): add('LANES '+t)
print(len(out))
for i,t in enumerate(out): print(i,'|',t)
