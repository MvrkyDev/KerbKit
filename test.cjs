const fs = require('node:fs');
const {
  join,
  dirname
} = require('node:path');
const {
  chromium
} = require('playwright');
const assert = require('node:assert/strict');
const {
  pathToFileURL
} = require('node:url');
async function test() {
  const dir = fs.mkdtempSync(join(require('node:os').tmpdir(), 'ui-test-'));
  function write(name, text) {
    const p = join(dir, name);
    fs.mkdirSync(dirname(p), {
      recursive: true
    });
    fs.writeFileSync(p, text);
    return p;
  }
  const browser = await chromium.launch({
    executablePath: chromium.executablePath(),
    args: ['--disable-background-networking']
  });
  let child;
  try {
    child = require('node:child_process').spawn(process.env.TEST_EXE || process.execPath, process.env.TEST_EXE ? ['--quiet'] : ['server.mjs','--quiet'], {
      cwd: process.env.TEST_EXE ? dir : __dirname,
      env: { SystemRoot: process.env.SystemRoot, LOCALAPPDATA: process.env.LOCALAPPDATA,
        ProgramFiles: process.env.ProgramFiles, TEMP: dir, TMP: dir,
        PATH: process.env.SystemRoot + '\\System32' },
      stdio: ['ignore', 'pipe', 'inherit']
    });
    const [text] = await require('node:events').once(child.stdout, 'data');
    const url = text.toString().split(' ')[1].split('\n')[0];
    assert.equal((await fetch(url + 'run', {
      method: 'POST'
    })).status, 403);
    const page = await browser.newPage({
      viewport: {
        width: 1140,
        height: 850
      }
    });
    page.setDefaultTimeout(6500);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url);
    assert.equal(await (await fetch(url+'license')).text(),fs.readFileSync(join(__dirname,'LICENSE'),'utf8'));
    const licence = await fetch(url+'licences');
    assert.equal(await licence.text(),fs.readFileSync(join(__dirname,'RUNTIME-LICENSE.txt'),'utf8'));
    if (process.argv[2]) await page.screenshot({
      path: process.argv[2],
      fullPage: true
    });
    const choose = (id, path) => page.setInputFiles('#' + id, path);
    const result = () => page.innerText('#result');
    async function run() {
      await page.click('#run');
      await page.waitForFunction(() => !document.querySelector('#run').disabled);
      assert.equal(await page.innerText('#status'), 'Done');
    }
    async function download() {
      const event = page.waitForEvent('download');
      await page.locator('#result a').first().click();
      return fs.readFileSync(await (await event).path());
    }
    await run();
    const glb = await download();
    assert.equal(glb.toString('ascii', 0, 4), 'glTF');
    assert.equal(glb.readUInt32LE(8), glb.length);
    const model = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
    assert.ok(model.meshes.length >= 2);
    for (const mesh of model.meshes) {
      const p = mesh.primitives[0];
      const a = model.accessors[p.indices],
        v = model.bufferViews[a.bufferView];
      const offset = 28 + glb.readUInt32LE(12) + v.byteOffset;
      assert.equal(a.count % 3, 0);
      for (let j = 0; j < a.count; j++) assert.ok(glb.readUInt16LE(offset + j * 2) < model.accessors[p.attributes.POSITION].count);
    }
    await page.fill('#points', '0,0\n0,0');
    await page.click('#run');
    await page.getByText(/Move neighbouring/).waitFor();
    await page.setViewportSize({
      width: 380,
      height: 800
    });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    const stopped = require('node:events').once(child, 'exit');
    await page.click('#quit');
    await page.getByText('Closed. You can close this tab now.').waitFor();
    assert.equal((await stopped)[0],0);
    console.log('Passed');
  } finally {
    child?.kill();
    await browser.close();
    fs.rmSync(dir, {
      recursive: true,
      force: true
    });
  }
}
test().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
