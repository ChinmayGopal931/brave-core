# Full onboarding of a throwaway wallet: onboard.py <port>
import sys,time
from cdp import *
port=int(sys.argv[1])
p=Page(port,url='brave://wallet/')
from until import until
until(lambda: (p.ev(JS),p.ev("__find('button','Need a new wallet').length"))[1],40); time.sleep(.7)
def click(js,wait=.8,tries=20):
    for _ in range(tries):
        b=p.ev("(()=>{const e="+js+";return e?__box(e):null})()")
        if b and b[2]>0: break
        time.sleep(.5)
    else: print('NOT FOUND',js); return None
    time.sleep(.4); b=p.ev("(()=>{const e="+js+";return e?__box(e):null})()"); p.click(b[0],b[1]); time.sleep(wait); return b
click("__find('button','Need a new wallet')[0]",2)
for t in ('self-custody wallet','agree to the Terms of use'):
    b=p.ev("(()=>{const e=__find('leo-checkbox,label',%s)[0];if(!e)return null;const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()"%json.dumps(t))
    p.click(b[0]+12,b[1]+min(24,b[3]/2)); time.sleep(.6)
click("__find('leo-button','^Continue')[0]",2.5)
click("__find('leo-button','^Continue with')[0]",3)
click("__find('button','^12 words')[0]",.8)
click("__find('leo-button','^Continue')[0]",3)
PW='throwaway-Container-1!'
click("__find('input','Enter new password')[0]",.3); p.type(PW); time.sleep(.3)
click("__find('input','Re-enter password')[0]",.3); p.type(PW); time.sleep(.8)
click("__find('leo-button','^Continue')[0]",4)
for i in range(30):
    if 'create-password' not in p.ev('location.href'): break
    time.sleep(2)
print(i,p.ev('location.href')); print(p.ev('document.body.innerText')[:600]); p.shot('/work/shots/onboard.png')
