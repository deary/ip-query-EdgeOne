// 兜底入口：匹配 /xxx、/xxx/yyy 等多级路径（[[default]] 不匹配空路径 /，根路径由 index.js 承接）
//
// 与 index.js 一样，handler 必须在本文件内声明，不能 re-export，否则平台识别不到入口。
import worker from './_worker.js';

export default async function onRequest(context) {
  const req = context.request;
  const url = new URL(req.url);

  if (url.searchParams.get('__diag') === '1') {
    return new Response(
      JSON.stringify({ clientIp: context.clientIp, geo: context.geo, keys: Object.keys(context) }, null, 2),
      { headers: { 'content-type': 'application/json; charset=utf-8' } },
    );
  }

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
      country: geo.countryCodeAlpha2 || geo.countryCode || geo.country || undefined,
      city: geo.city || undefined,
      asOrganization:
        geo.asnOrganization || geo.organization || geo.isp || geo.asnName || geo.asnOrg || undefined,
    },
    configurable: true,
  });

  return worker.fetch(adapted, context.env || {}, {
    waitUntil() {},
    passThroughOnException() {},
  });
}
