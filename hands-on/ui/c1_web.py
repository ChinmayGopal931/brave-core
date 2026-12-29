# c1_web.py <port> <tag>: the steps of the report: example.com adds a network, approve it, then Deposit, "ETH on Unichain test", Continue
from lib3 import *
port=int(sys.argv[1]); tag=sys.argv[2]
s=Page(port,url='https://example.com/'); time.sleep(3); s.cmd('Page.bringToFront'); print('page',s.ev('location.href'),s.ev('typeof window.ethereum'))
s.ev("window.r='waiting';ethereum.request({method: 'wallet_addEthereumChain', params: [{chainId: '0x82', chainName: 'Unichain test', nativeCurrency: {name: 'Ether', symbol: 'ETH', decimals: 18}, rpcUrls: ['https://mainnet.unichain.org']}]}).then(x=>window.r='ok '+JSON.stringify(x),e=>window.r='error '+e.code+' '+e.message);1")
q=None
for _ in range(40):
    for p in panels(port):
        try:
            if p.ev('document.visibilityState')=='visible' and 'Approve' in text(p,1500): q=p
        except Exception: pass
    if q or s.ev('window.r')!='waiting': break
    time.sleep(.5)
if q: print('POP-UP:',text(q,400)); time.sleep(1); q.shot('/work/shots/%s_1popup.png'%tag); vclick(q,'^Approve$',4)
for _ in range(40):
    if s.ev('window.r')!='waiting': break
    time.sleep(.5)
print('site answer:',s.ev('window.r'),'| open pop-ups:',[text(p,120) for p in panels(port) if p.ev('document.visibilityState')=='visible'])
w=Page(port,match='chrome://wallet/'); w.cmd('Page.bringToFront'); nav(w,'brave://wallet/crypto/portfolio/assets',4)
vclick(w,'^Deposit$',5); print('deposit page:',w.ev('location.href'))
click(w,"__all().filter(e=>e.tagName=='INPUT'&&e.type!='checkbox'&&e.getBoundingClientRect().width>0)[0]",.5); w.type('Ether'); time.sleep(4)
print('list:',text(w,1500)[-500:]); w.shot('/work/shots/%s_2list.png'%tag)
vclick(w,'^(Ether )?.*ETH on Unichain test',2); w.shot('/work/shots/%s_3picked.png'%tag); vclick(w,'^Continue$',4)
print('AFTER CONTINUE:',w.ev('location.href'),'|',text(w,900).split('Deposit | ')[-1][:400]); w.shot('/work/shots/%s_4deposit.png'%tag)
