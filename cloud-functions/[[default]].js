// 兜底入口：匹配 /xxx、/xxx/yyy 等多级路径（[[default]] 不匹配空路径 /，根路径由 index.js 承接）
//
// 与 index.js 同样必须在本文件内声明 handler，不能用 re-export —— 否则平台识别不到入口，
// 整个项目会没有任何路由（实测全站 404，页面标题 "Tencent Edgeone"）。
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
