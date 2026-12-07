// 根路径入口：EdgeOne 把 cloud-functions/index.js 映射到 https://<domain>/
//
// 注意：这里必须是**本文件内声明**的 handler。之前用 `export { default } from './_adapter.js'`
// 做转出，EdgeOne 的入口识别没能把它当作函数入口，结果是整个项目零路由、全站 404。
// 所以这份适配代码在两个入口文件里各写一份，不做 re-export。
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
