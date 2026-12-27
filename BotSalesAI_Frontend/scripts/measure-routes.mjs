// Run from BotSalesAI_Frontend after build:demo. Uses only synthetic MSW data.
import { chromium, firefox } from '@playwright/test';
import { preview } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';

const [output, build = 'apps/web/dist-demo', passes = '3'] = process.argv.slice(2);
if (!output || !/^[1-9]$/.test(passes)) throw new Error('Usage: node scripts/measure-routes.mjs results.json [demo-directory] [passes]');
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const { routes } = read('../botsales-kit/contracts/route-manifest.json');
const operations = read('packages/contracts/src/operations.json');
const ids = { shopId: 'shop-demo', conversationId: 'cv1', customerId: 'c1', productId: 'p1', orderId: 'DH-1001', knowledgeId: 'k1', jobId: 'missing-job' };
const viewport = { width: 1440, height: 900 };
const server = await preview({ configFile: false, root: resolve('apps/web'), mode: 'demo', logLevel: 'error',
    build: { outDir: resolve(build) }, preview: { host: '127.0.0.1', port: 0 } });
const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
const measures = [];
try {
    for (const engine of [chromium, firefox]) {
        const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
        try {
            const page = await browser.newPage({ viewport });
            page.setDefaultTimeout(15000);
            for (let pass = 1; pass <= Number(passes); pass++) {
                for (const route of routes) {
                    const path = route.path.replace(/:([A-Za-z]+)/g, (_, k) => ids[k] ?? 'missing');
                    const primary = route.path.startsWith('/s/') && operations[route.readOperations[0]];
                    const endpoint = primary && new RegExp(primary.path.replace(/\{[^}]+\}/g, '[^/]+') + '$');
                    const row = { engine: engine.name(), version: browser.version(), pass, route: route.id, apiReads: 0 };
                    const count = r => { if (r.method() === 'GET' && new URL(r.url()).pathname.startsWith('/api/v2/')) row.apiReads++; };
                    page.on('request', count);
                    try {
                        const start = performance.now();
                        const [response] = await Promise.all([
                            endpoint && page.waitForResponse(r => r.request().method() === 'GET' && endpoint.test(new URL(r.url()).pathname)),
                            page.goto(origin + path, { waitUntil: 'domcontentloaded' }),
                        ]);
                        if (response) {
                            row.status = response.status();
                            if (row.status !== (['R14', 'R36'].includes(route.id) ? 404 : 200)) throw new Error('Unexpected primary status ' + row.status);
                            const error = await response.finished();
                            if (error) throw error;
                        }
                        await page.locator('main#main-content').getByRole('heading').first().waitFor();
                        await page.waitForFunction(expected => {
                            const main = document.querySelector('main#main-content');
                            return location.pathname === expected && main && !main.querySelector('[role="progressbar"]')
                                && !/^(Đang tải|Không thể mở màn hình|Không tìm thấy trang)/m.test(main.innerText);
                        }, path);
                        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
                        row.readyMs = Math.round(performance.now() - start);
                    } catch (error) {
                        row.error = error.message.split('\n')[0];
                        console.error(route.id, row.error);
                    } finally {
                        page.off('request', count);
                        measures.push(row);
                    }
                }
                console.log(engine.name(), pass, measures.length);
                writeFileSync(output, JSON.stringify({viewport, measures}));
            }
        } finally { await browser.close(); }
    }
} finally { await server.close(); }
if (measures.some(r => r.error)) process.exitCode = 1;
