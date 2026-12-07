// 共享适配层：EdgeOne EventContext -> Cloudflare Worker 的 (request, env, ctx)
//
// 原始代码是 Cloudflare Worker（cloud-functions/_worker.js 导出 { fetch(request, env, ctx) }）。
// EdgeOne 的 Node 云函数只认 onRequest / onRequestGet 这类导出，所以这里做一层转换，
// 并补齐两处 Cloudflare 专有信息：
//   - cf-connecting-ip 请求头（EdgeOne 用 context.clientIp）
//   - request.cf 的 country / city / asOrganization（EdgeOne 用 context.geo）
// worker 内部对这两项都有降级默认值，取不到只会显示 "XX" / "Unknown City"。
//
// 入口文件（两个，指向同一份实现）：
//   - cloud-functions/index.js        -> 处理根路径 /
//   - cloud-functions/[[default]].js  -> 处理 /xxx、/xxx/yyy 等多级路径
// [[default]] 只匹配“一段或多段”路径，不匹配空路径，所以根路径需要单独的 index.js。
import worker from './_worker.js';

export default async function onRequest(context) {
  const req = context.request;
  const headers = new Headers(req.headers);

  if (!headers.has('cf-connecting-ip')) {
    const ip =
      context.clientIp ||
      (headers.get('eo-connecting-ip') || '').trim() ||
      (headers.get('x-forwarded-for') || '').split(',')[0].trim();
    if (ip) headers.set('cf-connecting-ip', ip);
  }

  const method = req.method.toUpperCase();
  const adapted = new Request(req.url, {
    method,
    headers,
    body: method === 'GET' || method === 'HEAD' ? undefined : req.body,
    redirect: 'manual',
  });

  const geo = context.geo || {};
  Object.defineProperty(adapted, 'cf', {
    value: {
      country: geo.countryCodeAlpha2 || geo.country || undefined,
      city: geo.city || undefined,
      asOrganization: geo.asnOrganization || geo.organization || undefined,
    },
    configurable: true,
  });

  return worker.fetch(adapted, context.env || {}, {
    waitUntil() {},
    passThroughOnException() {},
  });
}
