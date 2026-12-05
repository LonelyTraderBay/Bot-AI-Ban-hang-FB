import { expect, test } from '@playwright/test';
import { startDemoServer } from './session/demo-server.mjs';

let demoUrl = '';
let closeDemo: (() => Promise<void>) | undefined;

test.beforeAll(async () => {
    const server = await startDemoServer();
    demoUrl = server.url;
    closeDemo = server.close;
});

test.afterAll(async () => closeDemo?.());

const periods = [
    { fromDate: '2026-09-25', toDate: '2026-10-01', bucket: 'day', start: '25/9/26', end: '1/10/26', rows: 7 },
    { fromDate: '2026-09-01', toDate: '2026-10-01', bucket: 'day', start: '1/9/26', end: '1/10/26', rows: 31 },
    { fromDate: '2026-09-01', toDate: '2026-10-01', bucket: 'week', start: '1/9/26', end: '28/9/26', rows: 5 },
];

for (const width of [320, 390, 1440]) {
    test(`R53 date labels fit at ${width} CSS px without losing chart endpoints or table rows`, async ({ page }, info) => {
        await page.setViewportSize({ width, height: 880 });
        const measurements = [];
        for (const { fromDate, toDate, bucket, start, end, rows } of periods) {
            const query = new URLSearchParams({ fromDate, toDate, bucket });
            await page.goto(new URL('/s/shop-demo/reports/marketing?' + query.toString(), demoUrl).toString());

            const chart = page.getByTestId('marketing-trend-chart');
            await expect(chart).toBeVisible();
            await chart.scrollIntoViewIfNeeded();
            const ticks = chart.locator('.recharts-xAxis text');
            await expect(ticks.first()).toHaveText(start);
            await expect(ticks.last()).toHaveText(end);
            await expect(page.getByRole('table', { name: 'Tổng hợp marketing theo kỳ' }).getByRole('row')).toHaveCount(rows + 1);

            await page.evaluate(async () => {
                await document.fonts.ready;
                await new Promise(requestAnimationFrame);
            });
            const labels = await ticks.evaluateAll(elements => elements.map(element => {
                const { left, right, top, bottom } = element.getBoundingClientRect();
                return { text: element.textContent, left, right, top, bottom };
            }));
            const gaps = labels.slice(1).map((label, index) => label.left - labels[index].right);
            measurements.push({ width, fromDate, toDate, bucket, labels, gaps });
        }

        await info.attach('marketing-date-tick-geometry', {
            body: JSON.stringify(measurements, null, 2),
            contentType: 'application/json',
        });

        for (const { fromDate, toDate, bucket, labels, gaps } of measurements) {
            const period = `${width}px ${bucket} ${fromDate}–${toDate}`;
            expect(labels.length, period).toBeGreaterThanOrEqual(2);
            for (const label of labels) {
                expect(label.right - label.left, `${period}: ${label.text}`).toBeGreaterThan(0);
                expect(label.bottom - label.top, `${period}: ${label.text}`).toBeGreaterThan(0);
            }
            for (const [index, gap] of gaps.entries()) {
                expect(gap, `${period}: ${labels[index].text} / ${labels[index + 1].text}`).toBeGreaterThanOrEqual(0);
            }
        }
    });
}
