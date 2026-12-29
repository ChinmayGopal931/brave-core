from lib3 import *
port=int(sys.argv[1]); tag=sys.argv[2]; want=sys.argv[3] if len(sys.argv)>3 else None
w=Page(port,match='chrome://wallet/crypto'); w.cmd('Page.bringToFront'); w.ev(JS)
nav(w,'brave://wallet/crypto/portfolio/activity',5)
t=text(w,2500); i=t.find('Activity'); print(time.strftime('%H:%M:%S'),'ACTIVITY:',t[60:900]); w.shot('/work/shots/%s_activity.png'%tag)
