// Run in the desktop application's bundled Node runtime, without launching the GUI.
import {registerHooks,createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {join,dirname} from 'node:path';
const host=createRequire(join(process.resourcesPath ?? join(dirname(process.execPath),'../Resources'),'app.asar/dsh/package.json'));
registerHooks({resolve(specifier,ctx,next){
  if(!ctx.parentURL?.includes("app.asar") && specifier.startsWith('@deepseek-ai/')) {
    const file=host.resolve(specifier).replace(/schemastery\/lib\/index.cjs$/,'schemastery/lib/index.mjs');
    return {url:pathToFileURL(file).href,shortCircuit:true};
  }
  return next(specifier,ctx);
}});
