#!/usr/bin/env python3
# genesis-generator values for the private chain: fast clock and the throwaway premine.
# args: accounts.json values.env genesis_time
import json,sys
acc={a['name']:a['address'] for a in json.load(open(sys.argv[1]))}
q=10**18
bal={'actor':10_000_000,'keeper':10_000_000,'operator':10_000,'fee':100,'A':11_000,'B':6_000,
     'L':41_000,'X':3_000,'late':6_000,'relay':1_000}
small={'s01':3900,'s02':3650,'s03':3400,'s04':3100,'s05':2850,'s06':2600,'s07':2250,'s08':1800,'s09':1350,'s10':350}
for k,v in small.items(): bal[k]=v+1000
for i in range(1,7): bal[f'ui{i}']=50_000
premine={acc[k]:{'balance':f'{v}QRL'} for k,v in bal.items()}
env=f'''export PRESET_BASE="mainnet"
export CHAIN_ID="3151917"
export DEPOSIT_CONTRACT_ADDRESS="Q{'42'*64}"
export CL_EXEC_BLOCK="0"
export DEPOSIT_CONTRACT_BLOCK="0x{'00'*32}"
export WITHDRAWAL_ADDRESS="Q{'00'*64}"
export SLOT_DURATION_IN_SECONDS=3
export SLOTS_PER_EPOCH=8
export NUMBER_OF_VALIDATORS=64
export GENESIS_FORK_VERSION="0x10000038"
export GENESIS_TIMESTAMP={sys.argv[3]}
export GENESIS_DELAY=0
export GENESIS_GASLIMIT=20000000
export EXECUTION_FOLLOW_DISTANCE=16
export EPOCHS_PER_EXECUTION_VOTING_PERIOD=64
export SHARD_COMMITTEE_PERIOD=16
export MIN_VALIDATOR_WITHDRAWABILITY_DELAY=16
export MAX_PER_EPOCH_ACTIVATION_CHURN_LIMIT=8
export CHURN_LIMIT_QUOTIENT=65536
export EJECTION_BALANCE=20000000000000
export KEYSTORE_PASSWORD="password"
export LIGHT_KDF_ENABLED=true
export EL_AND_CL_MNEMONIC=""
export EL_PREMINE_ADDRS='{json.dumps(premine)}'
'''
open(sys.argv[2],'w').write(env)
