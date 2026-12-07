// 根路径入口：EdgeOne 把 cloud-functions/index.js 映射到 https://<domain>/
//
// 注意：handler 必须在本文件内声明。用 `export { default } from './_adapter.js'` 这类转出，
// EdgeOne 的入口识别不认，实测会导致整个项目零路由、全站 404。
import worker from './_worker.js';

export default async function onRequest(context) {
  const req = context.request;
  const url = new URL(req.url);

  // 只读诊断：确认真实下发字段（部署后 `curl 'https://<domain>/?__diag=1'` 即可看到）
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
      // EdgeOne 的 geo 不一定带 ASN 组织字段，这里把常见的几种命名都兜住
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
