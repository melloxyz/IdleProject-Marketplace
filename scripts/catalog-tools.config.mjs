import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const sdk=process.env.IDLEPROJECT_SDK_ROOT
if(!sdk)throw Error('Set IDLEPROJECT_SDK_ROOT to reviewed IdleProject checkout')
const here=fileURLToPath(new URL('.',import.meta.url))
export default {resolve:{alias:{'@idle':resolve(sdk,'src'),'@shared':resolve(sdk,'src/shared')}},build:{target:'node24',outDir:resolve(here,'../out/catalog-tools'),emptyOutDir:true,lib:{entry:resolve(here,'catalog-tools.ts'),formats:['es'],fileName:()=> 'catalog-tools.mjs'},rollupOptions:{external:id=>id.startsWith('node:')}}}
