// Drives a throwaway headless Chrome profile over the DevTools protocol.
// Usage: node tools/browser-check.mjs steps.json
// Steps: {"viewport":[w,h]} {"goto":url} {"eval":js} {"wait":ms} {"shot":"name.png"}
//        {"click":selector} {"key":"Tab"} {"downloads":dir} {"expect":js}
// Clicks and keys are browser-generated input events (isTrusted true).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
].find((p) => fs.existsSync(p));
const steps = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const outDir = path.resolve('cache/screenshots');
fs.mkdirSync(outDir, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'kutun-check-'));
const port = 9300 + Math.floor(Math.random() * 500);
const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--user-data-dir=' + profile, '--remote-debugging-port=' + port, 'about:blank'], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function target() {
    for (let i = 0; i < 50; i++) {
        try {
            const list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
            const page = list.find((t) => t.type === 'page');
            if (page) return page.webSocketDebuggerUrl;
        } catch (e) { /* not up yet */ }
        await sleep(200);
    }
    throw new Error('Chrome did not start');
}

const ws = new WebSocket(await target());
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0;
const pending = new Map();
const logs = [];
ws.addEventListener('message', (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION ' + JSON.stringify(msg.params.exceptionDetails.exception && msg.params.exceptionDetails.exception.description || msg.params.exceptionDetails.text));
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') logs.push('console.error ' + msg.params.args.map((a) => a.value || a.description).join(' '));
});
function send(method, params = {}) {
    const id = ++seq;
    ws.send(JSON.stringify({ id, method, params }));
    return new Promise((r) => pending.set(id, r));
}
async function evaluate(expression) {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.result && res.result.exceptionDetails) return 'ERROR ' + JSON.stringify(res.result.exceptionDetails.exception && res.result.exceptionDetails.exception.description);
    return res.result && res.result.result ? res.result.result.value : res;
}
await send('Runtime.enable');
await send('Page.enable');
let downloadDir = '';
let failures = 0;
for (const step of steps) {
    if (step.viewport) await send('Emulation.setDeviceMetricsOverride', { width: step.viewport[0], height: step.viewport[1], deviceScaleFactor: 1, mobile: false });
    if (step.goto) { await send('Page.navigate', { url: step.goto }); await sleep(step.settle || 2500); }
    if (step.downloads) {
        downloadDir = path.resolve(step.downloads);
        fs.rmSync(downloadDir, { recursive: true, force: true });
        fs.mkdirSync(downloadDir, { recursive: true });
        await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir });
    }
    if (step.eval) { const v = await evaluate(step.eval); console.log('eval:', typeof v === 'string' ? v : JSON.stringify(v)); }
    if (step.expect) {
        const v = await evaluate(step.expect);
        const ok = v === true;
        if (!ok) failures++;
        console.log((ok ? 'PASS ' : 'FAIL ') + (step.label || step.expect) + (ok ? '' : ' -> ' + JSON.stringify(v)));
    }
    if (step.clickxy) {
        const [x, y] = step.clickxy;
        for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
        console.log('clicked ' + x + ',' + y);
    }
    if (step.click) {
        const box = await evaluate('(function(){var e=document.querySelector(' + JSON.stringify(step.click) + ');if(!e)return null;e.scrollIntoView({block:"center"});var r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2];})()');
        if (!Array.isArray(box)) { failures++; console.log('FAIL click target missing ' + step.click); }
        else {
            for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: box[0], y: box[1], button: 'left', clickCount: 1 });
            console.log('clicked ' + step.click);
        }
    }
    if (step.key) {
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key: step.key, code: step.code || step.key, windowsVirtualKeyCode: step.vk || 0 });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: step.key, code: step.code || step.key, windowsVirtualKeyCode: step.vk || 0 });
    }
    if (step.wait) await sleep(step.wait);
    if (step.shot) {
        const res = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(outDir, step.shot), Buffer.from(res.result.data, 'base64'));
        console.log('shot ' + step.shot);
    }
    if (step.countDownloads) {
        await sleep(1500);
        const files = fs.readdirSync(downloadDir).filter((f) => !f.endsWith('.crdownload'));
        const ok = files.length === step.countDownloads;
        if (!ok) failures++;
        console.log((ok ? 'PASS ' : 'FAIL ') + 'downloads ' + files.length + ' ' + JSON.stringify(files));
    }
}
logs.forEach((l) => console.log(l));
ws.close();
proc.kill();
await sleep(500);
try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* Chrome may still hold files */ }
console.log(failures ? failures + ' check(s) failed' : 'all checks passed');
process.exit(failures ? 1 : 0);
