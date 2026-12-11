/** 把两个 DSH 运行时包映射到测试替身，让插件能在纯 Node 环境下加载。 */
const STUBS = new Map([
  ["@deepseek-ai/dsh-tools", "./dsh-tools.mjs"],
  ["@deepseek-ai/dsh-typert-protocol", "./typert-protocol.mjs"],
  ["@deepseek-ai/schemastery", "./schemastery.mjs"],
]);

export async function resolve(specifier, context, nextResolve) {
  const stub = STUBS.get(specifier);
  if (stub) return { url: new URL(stub, import.meta.url).href, shortCircuit: true };
  return nextResolve(specifier, context);
}
