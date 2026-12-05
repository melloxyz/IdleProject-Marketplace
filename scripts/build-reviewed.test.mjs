import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {validateReviewedDirectory} from './build-reviewed.mjs'
const candidate={id:'example.reader',version:'1.0.0',category:'dashboards',githubId:123,githubLogin:'example',files:['extension.json','panel.json']}
function fixture(fn){
  const root=mkdtempSync(join(tmpdir(),'marketplace-review-')),dir=join(root,candidate.id)
  mkdirSync(dir);writeFileSync(join(dir,'extension.json'),JSON.stringify({id:candidate.id,version:candidate.version,permissions:['panel.render'],resources:['panel.json']}));writeFileSync(join(dir,'panel.json'),'{}')
  try{fn(root,dir)}finally{rmSync(root,{recursive:true,force:true})}
}
test('accept only reviewed exact file inventory and publisher',()=>fixture((root,dir)=>{
  assert.equal(validateReviewedDirectory(root,candidate),dir)
  assert.throws(()=>validateReviewedDirectory(root,{...candidate,id:'../escape'}))
  assert.throws(()=>validateReviewedDirectory(root,{...candidate,githubId:93786073}))
  assert.throws(()=>validateReviewedDirectory(root,{...candidate,version:'1.0.1'}))
  writeFileSync(join(dir,'run.js'),'throw Error("must never run")')
  assert.throws(()=>validateReviewedDirectory(root,candidate))
}))
test('reject extra permissions and symbolic resources',()=>fixture((root,dir)=>{
  writeFileSync(join(dir,'extension.json'),JSON.stringify({id:candidate.id,version:candidate.version,permissions:['panel.render','game.state.read'],resources:['panel.json']}))
  assert.throws(()=>validateReviewedDirectory(root,candidate))
  writeFileSync(join(dir,'extension.json'),JSON.stringify({id:candidate.id,version:candidate.version,permissions:['panel.render'],resources:['panel.json']}))
  rmSync(join(dir,'panel.json'))
  if(process.platform!=='win32'){symlinkSync(join(dir,'extension.json'),join(dir,'panel.json'));assert.throws(()=>validateReviewedDirectory(root,candidate))}
}))

import {execFileSync} from 'node:child_process'
import {assertCommittedBytes} from './build-reviewed.mjs'
test('reject working-tree CRLF even when Git normalizes it to the same LF blob',()=>{
  const root=mkdtempSync(join(tmpdir(),'marketplace-exact-bytes-'))
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()
  try{
    git('init','-q')
    git('config','core.autocrlf','false')
    git('config','commit.gpgsign','false')
    writeFileSync(join(root,'.gitattributes'),'* text=auto eol=lf\n')
    writeFileSync(join(root,'panel.json'),'{"text":"reviewed"}\n')
    git('add','--','.gitattributes','panel.json')
    git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','fixture')
    assert.doesNotThrow(()=>assertCommittedBytes(root,'panel.json'))
    writeFileSync(join(root,'panel.json'),'{"text":"reviewed"}\r\n')
    assert.throws(()=>assertCommittedBytes(root,'panel.json'),/committed bytes/)
  }finally{rmSync(root,{recursive:true,force:true})}
})
