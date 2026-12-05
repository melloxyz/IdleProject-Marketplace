import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync, readdirSync, mkdirSync, writeFileSync, realpathSync } from 'node:fs'
import { join, resolve, basename } from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

const root=resolve(fileURLToPath(new URL('..',import.meta.url)))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const run=(exe,args,cwd)=>execFileSync(exe,args,{cwd,encoding:'utf8',timeout:60_000,maxBuffer:1024*1024}).trim()
const fields=(v,names)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===names.length&&names.every(k=>Object.hasOwn(v,k))
const requireThat=(ok,message)=>{if(!ok)throw Error(message)}
function regular(path,max){
  const s=lstatSync(path)
  requireThat(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=max,'invalid source file')
  return readFileSync(path)
}
function dir(path){
  const s=lstatSync(path);requireThat(s.isDirectory()&&!s.isSymbolicLink(),'invalid source directory')
}
export function assertCommittedBytes(sourceRoot,path){
  const actual=regular(join(sourceRoot,path),256*1024)
  const committed=execFileSync('git',['show','HEAD:'+path],{cwd:sourceRoot,timeout:10_000,maxBuffer:256*1024})
  requireThat(actual.equals(committed),'Source differs from committed bytes: '+path)
}
export function validateReviewedDirectory(base,p){
  requireThat(fields(p,['id','version','category','githubId','githubLogin','files']),'invalid reviewed identity')
  requireThat(/^[a-z][a-z0-9-]{0,31}\.[a-z][a-z0-9-]{0,31}$/.test(p.id)&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(p.version),'invalid release name')
  requireThat(Number.isSafeInteger(p.githubId)&&p.githubId>0&&/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/.test(p.githubLogin)&&!p.githubLogin.includes('--'),'invalid publisher')
  requireThat(p.id.startsWith('idleproject.')===(p.githubId===93786073),'reserved namespace')
  requireThat(['analytics','dashboards','utilities','game-specific'].includes(p.category),'invalid category')
  requireThat(Array.isArray(p.files)&&p.files.length===2&&p.files.includes('extension.json')&&p.files.every(f=>['extension.json','panel.json','dashboard.json'].includes(f))&&new Set(p.files).size===2,'invalid file allowlist')
  const source=join(base,p.id);dir(base);dir(source)
  requireThat(isDeepStrictEqual(readdirSync(source).sort(),[...p.files].sort()),'unexpected package file')
  for(const f of p.files)regular(join(source,f),256*1024)
  const meta=JSON.parse(regular(join(source,'extension.json'),64*1024).toString('utf8'))
  requireThat(meta.id===p.id&&meta.version===p.version&&isDeepStrictEqual(meta.resources,p.files.filter(f=>f!=='extension.json')),'reviewed identity mismatch')
  if(p.id==='idleproject.pokeidle'){
    requireThat(p.githubId===93786073&&isDeepStrictEqual(meta.permissions,['panel.render','game.state.read'])&&isDeepStrictEqual(meta.scope,{kind:'game',origins:['https://pokeidle.io']})&&p.files.includes('dashboard.json'),'official provider boundary')
  }else{
    requireThat(isDeepStrictEqual(meta.permissions,['panel.render'])&&p.files.includes('panel.json'),'community capability denied')
  }
  return source
}
export function buildReviewed({sdkRoot,cli,out,sourceRoot=root}){
  const config=JSON.parse(regular(join(root,'scripts/reviewed-packages.json'),64*1024).toString('utf8'))
  requireThat(fields(config,['schemaVersion','sdkCommit','host','packages'])&&config.schemaVersion===1&&/^[a-f0-9]{40}$/.test(config.sdkCommit)&&Array.isArray(config.packages)&&config.packages.length>0&&config.packages.length<=500,'invalid reviewed list')
  requireThat(run('git',['rev-parse','HEAD'],sdkRoot)===config.sdkCommit,'SDK commit mismatch')
  requireThat(run('git',['status','--porcelain','--untracked-files=no'],sdkRoot)==='','modified SDK')
  const sourceCommit=run('git',['rev-parse','HEAD'],sourceRoot)
  requireThat(run('git',['status','--porcelain','--untracked-files=all'],sourceRoot)==='','source tree must be committed and clean')
  requireThat(/^[a-f0-9]{40}$/.test(sourceCommit),'invalid source commit')
  regular(cli,4*1024*1024)
  const base=join(sourceRoot,'packages');dir(base)
  const ids=config.packages.map(p=>p.id)
  requireThat(new Set(ids).size===ids.length&&isDeepStrictEqual(readdirSync(base).sort(),['README.md',...ids].sort()),'unreviewed package directory')
  const namespaces=new Map(),owners=new Map()
  for(const p of config.packages){
    const namespace=p.id.split('.')[0],previous=namespaces.get(namespace),owner=owners.get(p.githubId)
    requireThat((!previous||previous===p.githubId)&&(!owner||owner===namespace),'publisher conflict')
    namespaces.set(namespace,p.githubId);owners.set(p.githubId,namespace)
  }
  mkdirSync(out,{recursive:false})
  const results=[]
  for(const p of config.packages){
    const source=validateReviewedDirectory(base,p)
    for(const file of p.files)assertCommittedBytes(sourceRoot,'packages/'+p.id+'/'+file)
    const filename=p.id+'-'+p.version+'.idleext',path=join(out,filename)
    const pack=JSON.parse(run(process.execPath,[cli,'pack',source,path,config.host],sdkRoot))
    const verify=JSON.parse(run(process.execPath,[cli,'verify',path,config.host],sdkRoot))
    const bytes=regular(path,1_500_000)
    requireThat(isDeepStrictEqual(pack,verify)&&pack.id===p.id&&pack.version===p.version&&pack.digest===sha(bytes),'SDK output mismatch')
    const envelope=JSON.parse(bytes.toString('utf8')),entry=envelope.entries.find(e=>e.path==='manifest.json')
    const manifest=JSON.parse(Buffer.from(entry.base64,'base64').toString('utf8'))
    results.push({publisher:{namespace:p.id.split('.')[0],githubId:p.githubId,githubLogin:p.githubLogin},category:p.category,manifest,sha256:sha(bytes),size:bytes.length,sourceCommit,filename})
  }
  const inventory={schemaVersion:1,sdkCommit:config.sdkCommit,sourceCommit,packages:results}
  writeFileSync(join(out,'inventory.json'),JSON.stringify(inventory,null,2)+'\n',{flag:'wx'})
  console.log(JSON.stringify({sourceCommit,sdkCommit:config.sdkCommit,packages:results.map(p=>({id:p.manifest.id,version:p.manifest.version,size:p.size,sha256:p.sha256}))},null,2))
  return inventory
}
if(process.argv[1]&&realpathSync(process.argv[1])===fileURLToPath(import.meta.url)){
  const [sdkRoot,cli,out,sourceRoot]=process.argv.slice(2)
  requireThat(sdkRoot&&cli&&out&&basename(out)!=='.git','usage: build-reviewed.mjs <sdk-root> <trusted-sdk-cli> <new-output-directory> [source-root]')
  buildReviewed({sdkRoot:resolve(sdkRoot),cli:resolve(cli),out:resolve(out),sourceRoot:sourceRoot?resolve(sourceRoot):root})
}
