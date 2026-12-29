import json,sys
d=json.load(open(sys.argv[1]+'/Default/Preferences'))['brave']['wallet']
def f(o,p=''):
    if isinstance(o,dict):
        for k,v in o.items(): f(v,p+'/'+k)
    elif isinstance(o,list):
        for i,v in enumerate(o): f(v,p+'/%d'%i)
    elif isinstance(o,str) and ('account_name' in p or 'account_address' in p or p.endswith('/address')) and 'token' not in p.lower() and 'asset' not in p.lower(): print(p[-70:],'=',o)
f(d.get('keyrings',{}))
print('networks:',[(n['chainId'],n['chainName'],n['nativeCurrency']['decimals'],n.get('supportedKeyrings')) for n in d.get('custom_networks',{}).get('ethereum',[])])
