/** 仅替代宿主的Service构造，保持Remote公开初始化协议与元数据形态。 */
export class TypertRemoteService {
  constructor(ctx,name) { this.ctx=ctx; this.name=name; ctx.onRemoteServiceMount?.(this,name); this.typertRemote={service:this,serviceKey:name,namespace:name}; }
}
export function Remote(exportName) {
  return (_method,context) => context.addInitializer(function(){
    const prototype=Object.getPrototypeOf(this),key='@deepseek-ai/dsh-typert-protocol/remote-methods';
    const existing=prototype[key]?.methods??[];
    if(existing.some((m)=>m.method===context.name))return;
    Object.defineProperty(prototype,key,{configurable:true,value:{version:1,methods:[...existing,{method:context.name,exportName,invocation:{kind:'direct'}}]}});
  });
}
