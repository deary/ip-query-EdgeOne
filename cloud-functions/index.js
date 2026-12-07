// 根路径入口：EdgeOne 把 cloud-functions/index.js 映射到 https://<domain>/
//
// 三个入口（index / [[default]] / api/ipapi）的 handler 必须**各自在本文件内声明**：
// 用 `export { default } from './x.js'` 这类转出，EdgeOne 的入口识别不认，实测会让全站 404。
//
// 兼容两种运行时：
//   - Node 云函数：context.clientIp / context.geo（实测字段见下）
//   - 边缘函数：request.eo.clientIp / request.eo.geo
// 依据线上实测，context.geo = { asn, countryName, countryCodeAlpha2, countryCodeNumeric,
// regionName, regionCode, cityName, latitude, longitude, cisp }：城市是 cityName，ISP 线索在 cisp。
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
