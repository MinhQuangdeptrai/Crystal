'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const source = path.join(process.env.LOCALAPPDATA, 'Crystal/Arduino/downloads');
process.env.LOCALAPPDATA = path.resolve('.crystal-local/c13/clean');
const a = require('../.crystal-local/m7/package-c-13/resources/app/extensions/crystal-foundation/arduino.cjs');
for (const folder of ['libraries', 'packages']) {
  const dst = path.join(a.home, 'downloads', folder);
  fs.mkdirSync(dst, { recursive: true });
  for (const file of fs
    .readdirSync(path.join(source, folder))
    .filter((n) => /^(avr|arduinoOTA|Servo-1.3.0)/i.test(n)))
    fs.copyFileSync(path.join(source, folder, file), path.join(dst, file));
}
(async () => {
  await a.run(['core', 'install', 'arduino:avr@1.8.8', '--skip-post-install'], false);
  await a.run(['lib', 'install', 'Servo@1.3.0'], false);
  console.log((await a.run(['core', 'list'])).platforms.map((p) => p.id + '@' + p.installed_version));
  console.log(
    (await a.run(['lib', 'list'])).installed_libraries.map((p) => p.library.name + '@' + p.library.version),
  );
})();
