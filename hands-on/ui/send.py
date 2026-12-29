# send.py <port> <chainId hex> <from> <to> <amount> <tag>: sends the network's coin through Brave's own Send and confirm screens
from lib3 import *
port=int(sys.argv[1]); chain,frm,to,amt,tag=sys.argv[2:7]
w=Page(port,match='chrome://wallet/crypto'); w.cmd('Page.bringToFront'); w.ev(JS)
nav(w,'brave://wallet/crypto/portfolio/assets',3)
nav(w,'brave://wallet/crypto/send?chainId=%s&token=ETH&account=60_0_0_%s&recipient=%s#token'%(chain,frm,to),8)
click(w,"__all().filter(e=>e.tagName=='INPUT'&&e.type=='number'&&e.getBoundingClientRect().width>0)[0]",.4); w.type(amt); time.sleep(2)
print('SEND SCREEN:',text(w,700)[60:420])
click(w,"__find('leo-button','^Review send')[0]",6); print('REVIEW:',text(w,1500)[-420:]); w.shot('/work/shots/%s_review.png'%tag)
click(w,"__find('leo-button','^Confirm')[0]",6)
print('AFTER CONFIRM:',w.ev('location.href')[:140]); print(text(w,1500)[-300:]); w.shot('/work/shots/%s_sent.png'%tag)
