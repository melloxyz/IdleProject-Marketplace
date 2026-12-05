import {createPublicKey} from 'node:crypto'
import {readFileSync,writeFileSync,lstatSync} from 'node:fs'
import {authenticateMarketplaceBundle,marketplaceTrustLimits} from '@idle/main/marketplace/trust'
import {parseMarketplaceCatalog,marketplaceLimits} from '@idle/shared/marketplace/catalog'
import {advanceMarketplaceHistory,emptyMarketplaceHistory} from '@idle/main/marketplace/history'

const read=(path:string,max:number)=>{const s=lstatSync(path);if(!s.isFile()||s.isSymbolicLink()||s.size<1||s.size>max)throw Error('Invalid input file');return readFileSync(path)}
const write=(path:string,data:Buffer|string)=>writeFileSync(path,data,{flag:'wx',mode:0o600})
const publicRoot=(path:string)=>createPublicKey({key:read(path,44),type:'spki',format:'der'})
const preimage=(role:'delegation'|'catalog',bytes:Buffer)=>Buffer.concat([Buffer.from('IdleProject-Marketplace/v1/'+role+'\0'),bytes])
function now(){return Math.floor(Date.now()/1000)}
function verify(bundle:Buffer,root:ReturnType<typeof publicRoot>,previous:Buffer[]=[]){
  const current=authenticateMarketplaceBundle(bundle,root,now())
  let history=emptyMarketplaceHistory()
  // The previous bundle may be expired today; verify at its signed issuance time.
  // This check is supplementary to the app's persistent historical ledger.
  let lastRevision=0
  for(const prior of previous){
    const raw=JSON.parse(prior.toString('utf8'))
    const oldCatalog=parseMarketplaceCatalog(Buffer.from(raw.catalog,'base64'))
    const old=authenticateMarketplaceBundle(prior,root,oldCatalog.issuedAt)
    if(old.catalog.revision<=lastRevision)throw Error('History revision order')
    lastRevision=old.catalog.revision
    history=advanceMarketplaceHistory(history,old)
  }
  if(current.catalog.revision<=lastRevision)throw Error('Catalog revision must increase')
  const revocations=new Set(current.catalog.revocations.map(r=>JSON.stringify(r)))
  if(history.revocations.some(r=>!revocations.has(JSON.stringify(r))))throw Error('Cumulative revocation omitted')
  advanceMarketplaceHistory(history,current)
  console.log(JSON.stringify({revision:current.catalog.revision,sha256:current.catalogDigest,epoch:current.delegation.epoch,expiresAt:current.catalog.expiresAt,entries:current.catalog.entries.length,revocations:current.catalog.revocations.length}))
}
const [command,...args]=process.argv.slice(2)
try{
  if(command==='delegation-payload'&&args.length===2){
    write(args[1],preimage('delegation',read(args[0],marketplaceTrustLimits.delegationBytes)))
  }else if(command==='catalog-payload'&&args.length===2){
    const bytes=read(args[0],marketplaceLimits.catalogBytes);parseMarketplaceCatalog(bytes);write(args[1],preimage('catalog',bytes))
  }else if(command==='assemble'&&args.length>=6){
    const [root,delegation,delegationSig,catalog,catalogSig,out,...previous]=args
    const bundle=Buffer.from(JSON.stringify({schemaVersion:1,delegation:read(delegation,marketplaceTrustLimits.delegationBytes).toString('base64'),delegationSignature:read(delegationSig,64).toString('base64'),catalog:read(catalog,marketplaceLimits.catalogBytes).toString('base64'),catalogSignature:read(catalogSig,64).toString('base64')})+'\n')
    verify(bundle,publicRoot(root),previous.map(path=>read(path,marketplaceTrustLimits.bundleBytes)))
    write(out,bundle)
  }else if(command==='verify'&&args.length>=2){
    verify(read(args[1],marketplaceTrustLimits.bundleBytes),publicRoot(args[0]),args.slice(2).map(path=>read(path,marketplaceTrustLimits.bundleBytes)))
  }else throw Error('Use delegation-payload <json> <out>, catalog-payload <json> <out>, assemble <root.der> <delegation.json> <delegation.sig> <catalog.json> <catalog.sig> <out> [prior-bundles-in-order...], or verify <root.der> <bundle> [prior-bundles-in-order...]')
}catch(error){console.error(error instanceof Error?error.message:'Catalog operation failed');process.exitCode=1}
