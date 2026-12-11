/**
 * 测试用 schemastery 替身：只实现本插件用到的链式方法，并按真实语义
 * 递归补默认值、做类型与 min/max 校验。生产环境使用 @deepseek-ai/schemastery。
 */
export function resolveSchema(schema, value, path = "$") {
  if (schema.meta.volatile) {
    const plain = { ...schema, meta: { ...schema.meta, volatile: false } };
    let current = resolveSchema(plain, value, path);
    // 对齐真实宿主：get + 共享 Symbol 写协议，不提供 watch 或 set。
    return Object.freeze({ get: () => current, [Symbol.for("cosmokit.volatile.write")]: (next) => { current = next; } });
  }
  if (value === undefined || value === null) {
    if (schema.meta.defaultValue !== undefined) {
      return typeof schema.meta.defaultValue === "object"
        ? JSON.parse(JSON.stringify(schema.meta.defaultValue))
        : schema.meta.defaultValue;
    }
    // 与真实 schemastery 一致：对象节点由各子字段的默认值补齐
    if (schema.type === "object") value = {};
    else throw new Error(`${path} 缺少必填值`);
  }
  switch (schema.type) {
    case "number": {
      const parsed = Number(value);
      if (!Number.isFinite(parsed)) throw new Error(`${path} 必须是数字`);
      if (schema.meta.min !== undefined && parsed < schema.meta.min) throw new Error(`${path} 不能小于 ${schema.meta.min}`);
      if (schema.meta.max !== undefined && parsed > schema.meta.max) throw new Error(`${path} 不能大于 ${schema.meta.max}`);
      return parsed;
    }
    case "string":
      if (typeof value !== "string") throw new Error(`${path} 必须是字符串`);
      return value;
    case "boolean":
      if (typeof value !== "boolean") throw new Error(`${path} 必须是布尔值`);
      return value;
    case "object": {
      if (typeof value !== "object" || Array.isArray(value)) throw new Error(`${path} 必须是对象`);
      const out = {};
      for (const [key, sub] of Object.entries(schema.meta.dict)) out[key] = resolveSchema(sub, value[key], `${path}.${key}`);
      return out;
    }
    default:
      throw new Error(`${path} 类型 ${schema.type} 未在测试替身中实现`);
  }
}

function makeSchema(type, meta = {}) {
  const schema = (value) => resolveSchema(schema, value, "$");
  schema.type = type;
  schema.meta = meta;
  schema.default = (next) => { meta.defaultValue = next; return schema; };
  schema.volatile = () => { meta.volatile = true; return schema; };
  schema.description = (text) => { meta.description = text; return schema; };
  schema.min = (next) => { meta.min = next; return schema; };
  schema.max = (next) => { meta.max = next; return schema; };
  return schema;
}

const Schema = {
  string: () => makeSchema("string"),
  number: () => makeSchema("number"),
  boolean: () => makeSchema("boolean"),
  object: (dict) => makeSchema("object", { dict }),
  array: (inner) => makeSchema("array", { inner }),
};

export default Schema;