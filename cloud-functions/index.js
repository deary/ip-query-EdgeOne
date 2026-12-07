// 根路径入口：EdgeOne 把 cloud-functions/index.js 映射到 https://<domain>/
// [[default]] 只匹配“一段或多段”路径，不匹配空路径，所以 / 必须由这个文件承接。
export { default } from './_adapter.js';
