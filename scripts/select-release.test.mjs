import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {selectRelease} from './select-release.mjs'
test('binds selection to reviewed commit and exact expected bytes',()=>{
  const root=mkdtempSync(join(tmpdir(),'marketplace-release-'))
  try{
    const id='idleproject.hello-panel',version='1.0.0',commit='a'.repeat(40),filename=id+'-'+version+'.idleext',bytes=Buffer.from('synthetic package'),digest=createHash('sha256').update(bytes).digest('hex')
    const p={manifest:{id,version},sha256:digest,size:bytes.length,filename,sourceCommit:commit}
    writeFileSync(join(root,filename),bytes)
    writeFileSync(join(root,'inventory.json'),JSON.stringify({schemaVersion:1,sourceCommit:commit,sdkCommit:'9b3a210f0cc3032b827d479c8a60c23a50e207f4',packages:[p]}))
    const expected={id,version,digest,commit}
    assert.equal(selectRelease(root,expected).tag,'ext-'+id+'-v'+version)
    for(const patch of [{digest:'b'.repeat(64)},{id:'../escape'},{commit:'b'.repeat(40)},{version:'1.0.0\n'}])assert.throws(()=>selectRelease(root,{...expected,...patch}))
    writeFileSync(join(root,filename),'changed');assert.throws(()=>selectRelease(root,expected))
  }finally{rmSync(root,{recursive:true,force:true})}
})
