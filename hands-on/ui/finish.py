from lib3 import *
port=int(sys.argv[1]); w=Page(port,match='chrome://wallet/'); w.ev(JS); w.cmd('Page.bringToFront')
if 'explain-recovery' in w.ev('location.href'):
    vclick(w,'^Skip$',2); vclick(w,"^I'll back up later$",3); vclick(w,'^Go to portfolio$',3)
print('wallet:',w.ev('location.href'))
