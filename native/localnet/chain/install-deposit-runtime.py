#!/usr/bin/env python3
# Installs the canonical deposit runtime of Qrysm's bytecode into the EL genesis before CL genesis.
# args: genesis.json bytecode.bin expected_runtime_sha256
import json,sys,hashlib
g=json.load(open(sys.argv[1])); assert g['config']['chainId']==3151917
a=g['alloc']['Q'+'42'*64]; assert a.get('balance','0') in ('0','0x0'), a.get('balance')
c=open(sys.argv[2]).read().strip().removeprefix('0x'); rt=bytes.fromhex(c[c.rfind('f3fe')+4:])
assert hashlib.sha256(rt).hexdigest()==sys.argv[3]
print('generator runtime', hashlib.sha256(bytes.fromhex(a['code'][2:])).hexdigest(), 'storage entries', len(a.get('storage',{})))
a['code']='0x'+rt.hex()
open(sys.argv[1],'w').write(json.dumps(g,indent=2)+'\n'); print('installed 281ca3dc runtime')
