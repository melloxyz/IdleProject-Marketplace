import {test} from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,sign} from 'node:crypto'
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
const cli=process.env.CATALOG_TOOLS_CLI
if(!cli)throw Error('CATALOG_TOOLS_CLI is required')
test('exact app parser accepts valid signed synthetic catalog and rejects tampering or wrong root',()=>{
  const dir=mkdtempSync(join(tmpdir(),'marketplace-signing-fixture-'))
  try{
    const root=generateKeyPairSync('ed25519'),delegate=generateKeyPairSync('ed25519'),other=generateKeyPairSync('ed25519')
    const now=Math.floor(Date.now()/1000)
    const file=(name,data)=>{const path=join(dir,name);writeFileSync(path,data);return path}
    const run=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:10_000})
    const ok=(...args)=>{const result=run(...args);assert.equal(result.status,0,result.stderr)}
    const rp=file('root.der',root.publicKey.export({type:'spki',format:'der'}))
    const wrong=file('wrong.der',other.publicKey.export({type:'spki',format:'der'}))
    const delegation=file('delegation.json',JSON.stringify({schemaVersion:1,epoch:1,issuedAt:now-60,expiresAt:now+86400,firstRevision:1,lastRevision:10,publicKey:delegate.publicKey.export({type:'spki',format:'der'}).toString('base64')}))
    const catalog=file('catalog.json',JSON.stringify({schemaVersion:1,revision:1,issuedAt:now,expiresAt:now+3600,entries:[],revocations:[]}))
    const dp=join(dir,'delegation.payload'),cp=join(dir,'catalog.payload')
    ok('delegation-payload',delegation,dp);ok('catalog-payload',catalog,cp)
    const ds=file('delegation.sig',sign(null,readFileSync(dp),root.privateKey))
    const cs=file('catalog.sig',sign(null,readFileSync(cp),delegate.privateKey))
    const bundle=join(dir,'signed.json')
    ok('assemble',rp,delegation,ds,catalog,cs,bundle)
    ok('verify',rp,bundle)
    assert.notEqual(run('verify',wrong,bundle).status,0)
    const bad=file('bad.sig',Buffer.alloc(64))
    assert.notEqual(run('assemble',rp,delegation,ds,catalog,bad,join(dir,'bad.json')).status,0)
    assert.notEqual(run('assemble',rp,delegation,ds,catalog,cs,bundle).status,0)
  }finally{rmSync(dir,{recursive:true,force:true})}
})
