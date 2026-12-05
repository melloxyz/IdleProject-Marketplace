import {readFileSync,lstatSync,appendFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
export function selectRelease(root,{id,version,digest,commit}){
  const matches=(s,re)=>typeof s==='string'&&re.exec(s)?.[0]===s
  if(!matches(id,/^[a-z][a-z0-9-]{0,31}\.[a-z][a-z0-9-]{0,31}$/)||!matches(version,/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/)||!matches(digest,/^[a-f0-9]{64}$/)||!matches(commit,/^[a-f0-9]{40}$/))throw Error('Invalid expected identity')
  const inventory=JSON.parse(readFileSync(join(root,'inventory.json'),'utf8'))
  if(inventory.schemaVersion!==1||inventory.sourceCommit!==commit||inventory.sdkCommit!=='9b3a210f0cc3032b827d479c8a60c23a50e207f4')throw Error('Unexpected inventory origin')
  const entries=inventory.packages.filter(p=>p.manifest.id===id&&p.manifest.version===version)
  if(entries.length!==1)throw Error('Reviewed release not unique')
  const p=entries[0],filename=id+'-'+version+'.idleext',path=join(root,filename)
  const stat=lstatSync(path)
  if(!stat.isFile()||stat.isSymbolicLink()||stat.size<1||stat.size>1_500_000||stat.size!==p.size||p.filename!==filename||p.sourceCommit!==commit||p.sha256!==digest||createHash('sha256').update(readFileSync(path)).digest('hex')!==digest)throw Error('Package mismatch')
  return {filename,tag:'ext-'+id+'-v'+version}
}
if(process.argv[1]?.endsWith('select-release.mjs')){
  const result=selectRelease(process.argv[2],{id:process.env.EXPECTED_ID,version:process.env.EXPECTED_VERSION,digest:process.env.EXPECTED_DIGEST,commit:process.env.GITHUB_SHA})
  if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,'filename='+result.filename+'\ntag='+result.tag+'\n')
  console.log(JSON.stringify(result))
}
