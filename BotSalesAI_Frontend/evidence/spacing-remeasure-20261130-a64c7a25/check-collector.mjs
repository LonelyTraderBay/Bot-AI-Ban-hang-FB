import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { collectGeometry } from './collect-geometry.mjs';

test('spacing collector distinguishes valid boundaries, double padding and missing targets', async () => {
    const browser = await chromium.launch({ channel: 'chrome' });
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
        const measure = () => page.evaluate(collectGeometry, { routeId: 'R04', width: 390, shopScoped: true });
        await page.setContent('<p>Wrong route with no audit root</p>');
        assert.deepEqual((await measure()).measured, []);

        await page.setContent(`<main id="main-content" style="padding:8px">
          <section data-ui-density="compact"><div style="display:flex;gap:16px;padding:12px"><div><h2 style="margin:0">Heading</h2></div></div>
          <div class="MuiBox-root" style="padding:0 12px 12px"><div style="height:40px">First body box</div></div></section>
          <div data-ui-detail-line><div style="display:grid;gap:12px;padding:8px 0"><span>Label</span><span>Value</span></div><hr></div>
          <div data-ui-composition="form-fields" data-ui-rhythm="compact" style="display:flex;gap:12px"><span>First</span><span>Second</span></div>
          <div data-ui-toolbar="full" style="display:flex;gap:8px;padding:12px"><button>Search</button></div>
          <div data-ui-toolbar="afterHeader" style="display:flex;gap:8px;padding:0 12px 12px"><button>Search after heading</button></div>
          <div role="dialog" style="position:fixed;inset:0;background:#fff"><button>Dialog button</button></div>
        </main><footer style="padding:8px 16px">Footer</footer>`);
        const initial = await measure();
        assert.equal(initial.measured.length > 10, true);
        assert.equal(initial.measured.every(row => row.verdict === 'PASS'), true);
        for (const [spacingRole, top] of [['toolbar.inset', 12], ['toolbar.insetAfterHeader', 0]]) {
            const measurements = initial.measured.filter(row => row.spacingRole === spacingRole);
            assert.equal(measurements.length, 4);
            assert.equal(measurements.find(row => row.property === 'paddingTop').actual, top);
        }
        assert.equal(initial.portalCount, 1);
        const hit = await page.evaluate(() => document.elementFromPoint(15, 15).closest('[role=dialog]') !== null);
        assert.equal(hit, true);
        await page.locator('section .MuiBox-root').evaluate(node => { node.style.paddingTop = '12px'; });
        const changed = await measure();
        const failing = changed.measured.filter(row => row.verdict === 'FAIL');
        assert.deepEqual(failing.map(row => [row.property, row.expected, row.actual]), [['paddingTop', 0, 12], ['edgeY', 12, 24]]);
        await page.locator('[data-ui-toolbar="afterHeader"]').evaluate(node => { node.style.paddingTop = '12px'; });
        const wrongToolbar = (await measure()).measured.filter(row => row.spacingRole === 'toolbar.insetAfterHeader' && row.verdict === 'FAIL');
        assert.deepEqual(wrongToolbar.map(row => [row.property, row.expected, row.actual]), [['paddingTop', 0, 12]]);
        await page.locator('section .MuiBox-root').evaluate(node => node.remove());
        assert.equal((await measure()).measured.some(row => row.spacingRole === 'surface.headerToBody'), false);
    } finally { await browser.close(); }
});
