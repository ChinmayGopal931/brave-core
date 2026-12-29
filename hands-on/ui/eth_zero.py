# eth_zero.py <port> <tag> <value hex> [name of page]: the console way from the report: connect the imported account, switch to chain 1337, eth_sendTransaction with a fixed old-style gas price, Confirm, then Retry
from lib3 import *
import re
port=int(sys.argv[1]); tag=sys.argv[2]; val=sys.argv[3]; ME='0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'
def vispanel(secs=12,want=None):
    for _ in range(secs*2):
        for q in panels(port):
            try:
                if q.ev('document.visibilityState')=='visible' and len(text(q,50))>5 and (not want or re.search(want,text(q,2500))): return q
            except Exception: pass
        time.sleep(.5)
    return None
ts=[t for t in targets(port) if t['type']=='page' and 'example.com' in t['url']]
s=attach(port,ts[0]) if ts else Page(port,url='https://example.com/'); time.sleep(2); s.cmd('Page.bringToFront'); print('page',s.ev('location.href'),s.ev('typeof window.ethereum'))
s.ev("window.R={};window.go=(k,m,p)=>{R[k]='waiting';ethereum.request({method:m,params:p}).then(x=>R[k]=JSON.stringify(x)).catch(e=>R[k]='ERROR '+e.code+' '+e.message);return 1}")
if not s.ev("ethereum.selectedAddress"):
    s.ev("go('connect','eth_requestAccounts',[])"); q=vispanel(12,'Connect wallet')
    if q:
        time.sleep(1); print('POP-UP:',text(q,300)); vclick(q,'^Test key$',1.2); vclick(q,'^Next$',2.5); q.shot('/work/shots/%s_connect.png'%tag); vclick(q,'^Connect$',3)
    print('connect:',s.ev("R.connect"))
if s.ev("ethereum.chainId")!='0x539':
    s.cmd('Page.bringToFront'); s.ev("go('switch','wallet_switchEthereumChain',[{chainId:'0x539'}])"); q=vispanel(10,'[Ss]witch')
    if q: print('POP-UP:',text(q,250)); time.sleep(1.5); q.shot('/work/shots/%s_switch.png'%tag); click(q,"__find('leo-button','^Switch network')[0]",3)
    print('switch:',s.ev("R.switch"),'chain now',s.ev("ethereum.chainId"),'account',s.ev("ethereum.selectedAddress"))
s.cmd('Page.bringToFront'); s.ev("go('pay','eth_sendTransaction',[{from:'%s',to:'0x70997970C51812dc3A010C7d01b50e0d17dc79C8',value:'%s',gas:'0x5208',gasPrice:'0x77359400'}])"%(ME,val)); q=vispanel(14,'Confirm')
if not q: print('no pop-up; site:',s.ev('R.pay')); sys.exit()
time.sleep(1); print('PAYMENT POP-UP:',text(q,600)); q.shot('/work/shots/%s_1popup.png'%tag); q.ev(JS); vclick(q,'^Confirm$',5); print('AFTER CONFIRM:',text(q,700)); q.shot('/work/shots/%s_2after.png'%tag); print('site:',s.ev('R.pay'))
if 'Retry' in text(q,900):
    vclick(q,'^Retry$',5); q=vispanel(8) or q; q.ev(JS); print('AFTER RETRY:',text(q,600)[:400]); q.shot('/work/shots/%s_3retry.png'%tag)
    if q.ev("__find('leo-button','^Confirm').length"): vclick(q,'^Confirm$',5); print('AFTER SECOND CONFIRM:',text(q,700)); q.shot('/work/shots/%s_4retry_after.png'%tag)
