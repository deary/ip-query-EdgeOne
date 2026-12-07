// 兜底入口：匹配 /xxx、/xxx/yyy 等多级路径（[[default]] 不匹配空路径 /，根路径由 index.js 承接）
// handler 必须在本文件内声明，不能 re-export，否则平台识别不到入口。
import worker from './_worker.js';

export default async function onRequest(context) {
  const req = context.request;
  const headers = new Headers(req.headers);

  const eo = req.eo || {};
  const geo = context.geo || eo.geo || {};
  const clientIp = context.clientIp || eo.clientIp;

  if (!headers.has('cf-connecting-ip')) {
    const ip =
      clientIp ||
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

  Object.defineProperty(adapted, 'cf', {
    value: {
      country: geo.countryCodeAlpha2 || geo.countryCode || geo.country || undefined,
      city: geo.cityName || geo.city || undefined,
      asOrganization:
        geo.cisp || geo.asOrganization || geo.organization || geo.isp || undefined,
      region: geo.regionName || undefined,
      asn: geo.asn || undefined,
      latitude: geo.latitude || undefined,
      longitude: geo.longitude || undefined,
    },
    configurable: true,
  });

  return worker.fetch(adapted, context.env || {}, {
    waitUntil() {},
    passThroughOnException() {},
  });
}
