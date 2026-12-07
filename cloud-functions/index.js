// 根路径入口：EdgeOne 把 cloud-functions/index.js 映射到 https://<domain>/
//
// 注意：handler 必须在本文件内声明。用 `export { default } from './_adapter.js'` 这类转出，
// EdgeOne 的入口识别不认，实测会导致整个项目零路由、全站 404。
//
// 字段映射依据 2026-12-07 线上 `?__diag=1` 实测的 context.geo：
//   { asn, countryName, countryCodeAlpha2, countryCodeNumeric, regionName,
//     regionCode, cityName, latitude, longitude, cisp }
// 即：城市是 cityName（不是 city），ISP 线索在 cisp（公司 ISP 域名），没有 asOrganization。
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
      country: geo.countryCodeAlpha2 || geo.countryCode || geo.country || undefined,
      city: geo.cityName || geo.city || undefined,
      // cisp 是 EdgeOne 给出的 ISP/公司域名，比 worker 的 "Unknown ISP" 兜底更有信息量
      asOrganization: geo.cisp || geo.asnOrganization || geo.organization || geo.isp || undefined,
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
