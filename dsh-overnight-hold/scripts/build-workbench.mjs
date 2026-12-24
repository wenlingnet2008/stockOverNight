/** Bundle shared UI into the host loader; design tokens have one source: root tailwind.config.js. */
import {readFileSync,writeFileSync} from 'node:fs';
import { riskFields } from '../lib/risk.js';
import { DEFAULT_PARAMS } from '../lib/engine.js';
import { factorDefinitions } from '../lib/factors.js';
import config from '../../tailwind.config.js';
const root=new URL('../',import.meta.url),theme=config.theme.extend;
const vars={};
for(const [k,v]of Object.entries(theme.colors))vars[k]=v;
for(const [k,v]of Object.entries(theme.spacing))vars[k]=v;
for(const [k,v]of Object.entries(theme.borderRadius))vars['radius-'+k.toLowerCase()]=v;
for(const [k,v]of Object.entries(theme.fontFamily))vars['font-'+k]=v.join(',');
for(const [k,[size,meta]]of Object.entries(theme.fontSize)){vars[k+'-size']=size;vars[k+'-line']=meta.lineHeight;vars[k+'-tracking']=meta.letterSpacing;}
for(const [k,v]of Object.entries(theme.transitionDuration))vars['duration-'+k]=v;
for(const [k,v]of Object.entries(theme.transitionTimingFunction))vars['easing-'+k]=v;
const css=readFileSync(new URL('components/workbench.css',root),'utf8');
const [fontImport,...rest]=css.split('\n');
const stylesheet=fontImport+'\n.oh-page{'+Object.entries(vars).map(([k,v])=>'--'+k+':'+v+';').join('')+'}\n'+rest.join('\n');
const component=readFileSync(new URL('components/workbench.js',root),'utf8').replace('export function createWorkbench','function createWorkbench');
const reportExport=readFileSync(new URL('lib/study-export.js',root),'utf8').replace(/^export /gm,'');
const sizing=readFileSync(new URL('lib/sizing.js',root),'utf8').replace(/^export /gm,'');
const settings=readFileSync(new URL('components/strategy-settings.js',root),'utf8');
const shared='    const Sizing = (() => {\n'+sizing+'\nreturn { budgetLimits, sizeLots, pressureCents, gapForTier, tierForCount }; })();\n';
const blocks={
 FACTORS:'    const DEFAULT_CONFIG = '+JSON.stringify({...DEFAULT_PARAMS,capital:100000,topN:3,maxPositionPct:35,cashBufferPct:20})+';\n    const RISK_FIELDS = '+JSON.stringify(riskFields)+';\n    const FACTORS = '+JSON.stringify(factorDefinitions,null,2)+';\n',
 STYLES:'    const CSS = '+JSON.stringify(stylesheet)+';\n',
 COMPONENTS:shared+'    const formatStudy = (() => {\n'+reportExport+'\nreturn formatStudy; })();\n'+settings+'\n'+component+'\n    const WorkbenchUI = createWorkbench(React, {useSnapshot,pickForm,configService,ConfigEditor,StyleTag,PanelIcon,entrySummary,Sizing,formatStudy});\n    const StrategyPage = WorkbenchUI.StrategyPage;\n',
};
const file=new URL('client.js',root);let client=readFileSync(file,'utf8');
for(const [name,body]of Object.entries(blocks)){
 const start='    // BEGIN STITCH '+name,end='    // END STITCH '+name;
 const a=client.indexOf(start),b=client.indexOf(end);
 if(a<0||b<a)throw Error('Missing bundle markers: '+name);
 client=client.slice(0,a)+start+'\n'+body+end+client.slice(b+end.length);
}
if(readFileSync(file,'utf8')!==client)writeFileSync(file,client);
