// EdgeOne 构建预检：只做本地检查，不打包、不部署、不推送。
//
// 起点是仓库自带的同名脚本（来自 ip-query-worker-edgeone-local 版本），改成适配当前布局：
//   cloud-functions/index.js        -> /
//   cloud-functions/api/ipapi.js    -> /api/ipapi
//   cloud-functions/[[default]].js  -> 其余路径
//
// 检查两件事：
//   1) 三个路由模块都存在，且都在文件内声明 onRequest（用 re-export 时平台识别不到入口，
//      实测会导致整个项目零路由、全站 404，所以这里直接拦住）
//   2) 所有源码能被 node --check 解析
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = process.cwd();
const routeFiles = [
  'cloud-functions/index.js',
  'cloud-functions/api/ipapi.js',
  'cloud-functions/[[default]].js',
];
const sourceFiles = [...routeFiles, 'cloud-functions/_worker.js'];

for (const relativePath of routeFiles) {
  let source;
  try {
    source = await readFile(resolve(root, relativePath), 'utf8');
  } catch {
    console.error(`EdgeOne build check failed: missing ${relativePath}`);
    process.exit(1);
  }

  if (!/export\s+default\s+(async\s+)?function\s+onRequest\s*\(/.test(source)) {
    console.error(
      `EdgeOne build check failed: ${relativePath} must declare "export default [async] function onRequest(context)" locally (a re-export is not detected by the platform).`,
    );
    process.exit(1);
  }

  if (/\baddEventListener\s*\(/.test(source)) {
    console.error(`EdgeOne build check failed: ${relativePath} must use an onRequest handler.`);
    process.exit(1);
  }
}

for (const relativePath of sourceFiles) {
  const source = await readFile(resolve(root, relativePath), 'utf8');
  const check = spawnSync(process.execPath, ['--check', '--input-type=module'], {
    cwd: root,
    input: source,
    encoding: 'utf8',
  });
  if (check.status !== 0) {
    console.error(`EdgeOne build check failed: invalid JavaScript in ${relativePath}`);
    if (check.stderr) console.error(check.stderr.trim());
    process.exit(check.status || 1);
  }
}

console.log(`EdgeOne build check passed: ${routeFiles.length} route modules present and valid.`);
