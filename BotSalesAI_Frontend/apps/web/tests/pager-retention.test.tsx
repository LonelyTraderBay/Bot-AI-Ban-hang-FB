import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { BrowserRouter, MemoryRouter, useSearchParams } from 'react-router-dom';
import { ThemeProvider } from '@mui/material';
import { theme } from '../src/shared/ui/theme';
import { Pager } from '../src/shared/ui/components';

function LongCursorList() {
    const [params] = useSearchParams();
    const current = Number(params.get('cursor')?.slice(1) || 0);
    return <><Pager page={{ limit: 20, hasMore: true, nextCursor: `c${current + 1}` }}/><output aria-label="Cursor hiện tại">{params.toString()}</output></>;
}

it('bounds one long list to 100 recent cursors and keeps an honest first-page fallback with its filters', () => {
    render(<ThemeProvider theme={theme}><MemoryRouter initialEntries={['/s/pager-retention?status=active&q=kept']}><LongCursorList/></MemoryRouter></ThemeProvider>);
    for (let index = 0; index < 125; index++) fireEvent.click(screen.getByRole('button', { name: 'Trang tiếp' }));
    expect(screen.getByLabelText('Cursor hiện tại')).toHaveTextContent('cursor=c125');
    for (let index = 0; index < 99; index++) fireEvent.click(screen.getByRole('button', { name: 'Trang trước' }));
    expect(screen.getByLabelText('Cursor hiện tại')).toHaveTextContent('cursor=c26');
    expect(screen.getByRole('button', { name: 'Trang trước' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Đầu danh sách' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Đầu danh sách' }));
    expect(screen.getByLabelText('Cursor hiện tại').textContent).toBe('status=active&q=kept');
}, 15_000);

function IndependentCursorLists() {
    const [params, setParams] = useSearchParams();
    const setParam = (name: string, value: string) => {
        const next = new URLSearchParams(params);
        next.set(name, value);
        setParams(next);
    };
    const page = { limit: 20, hasMore: true, nextCursor: 'shared-token' };
    return <>
        <section aria-label="Nhà cung cấp">
            <Pager page={page} cursorParam="supplierCursor" siblingCursorParams={['offerCursor']} />
        </section>
        <section aria-label="Báo giá">
            <Pager page={page} cursorParam="offerCursor" siblingCursorParams={['supplierCursor']} />
        </section>
        <button onClick={() => setParam('offerCursor', page.nextCursor)}>Mở liên kết sâu của báo giá</button>
        <button onClick={() => setParam('status', 'archived')}>Chỉ xem bản đã lưu trữ</button>
        <output aria-label="Tham số hiện tại">{params.toString()}</output>
    </>;
}

it('isolates sibling lists and their identical cursor tokens while keeping filter-specific history', () => {
    render(<ThemeProvider theme={theme}><MemoryRouter initialEntries={['/s/pager-siblings?status=active']}><IndependentCursorLists/></MemoryRouter></ThemeProvider>);
    const suppliers = within(screen.getByRole('region', { name: 'Nhà cung cấp' }));
    const offers = within(screen.getByRole('region', { name: 'Báo giá' }));
    const supplierPrevious = suppliers.getByRole('button', { name: 'Trang trước' });
    const offerPrevious = offers.getByRole('button', { name: 'Trang trước' });
    const params = screen.getByLabelText('Tham số hiện tại');

    fireEvent.click(suppliers.getByRole('button', { name: 'Trang tiếp' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mở liên kết sâu của báo giá' }));
    expect(supplierPrevious).toBeEnabled();
    expect(offerPrevious).toBeDisabled();
    expect(offers.getByRole('button', { name: 'Đầu danh sách' })).toBeEnabled();

    fireEvent.click(offers.getByRole('button', { name: 'Đầu danh sách' }));
    fireEvent.click(offers.getByRole('button', { name: 'Trang tiếp' }));
    expect(supplierPrevious).toBeEnabled();
    expect(offerPrevious).toBeEnabled();
    expect(params.textContent).toBe('status=active&supplierCursor=shared-token&offerCursor=shared-token');

    fireEvent.click(screen.getByRole('button', { name: 'Chỉ xem bản đã lưu trữ' }));
    expect(supplierPrevious).toBeDisabled();
    expect(offerPrevious).toBeDisabled();
    expect(params.textContent).toBe('status=archived&supplierCursor=shared-token&offerCursor=shared-token');
});

it('keeps sibling changes made before Router rerenders and ignores stale pagination after a filter change', () => {
    const originalUrl = window.location.href;
    const originalState = window.history.state;
    const updateUrl = (search: string) => window.history.replaceState(window.history.state, '', `/s/pager-live?${search}`);
    updateUrl('status=active');
    const view = render(<ThemeProvider theme={theme}><BrowserRouter><IndependentCursorLists/></BrowserRouter></ThemeProvider>);
    try {
        const suppliers = within(within(view.container).getByRole('region', { name: 'Nhà cung cấp' }));
        const next = suppliers.getByRole('button', { name: 'Trang tiếp' });
        const previous = suppliers.getByRole('button', { name: 'Trang trước' });
        const first = suppliers.getByRole('button', { name: 'Đầu danh sách' });

        updateUrl('status=active&offerCursor=offer-next');
        fireEvent.click(next);
        expect(window.location.search).toBe('?status=active&offerCursor=offer-next&supplierCursor=shared-token');

        updateUrl('status=archived&offerCursor=offer-next&supplierCursor=shared-token');
        fireEvent.click(previous);
        expect(window.location.search).toBe('?status=archived&offerCursor=offer-next&supplierCursor=shared-token');

        updateUrl('status=active&offerCursor=offer-previous&supplierCursor=shared-token');
        fireEvent.click(previous);
        expect(window.location.search).toBe('?status=active&offerCursor=offer-previous');

        fireEvent.click(next);
        updateUrl('status=active&offerCursor=offer-first&supplierCursor=shared-token');
        fireEvent.click(first);
        expect(window.location.search).toBe('?status=active&offerCursor=offer-first');
    } finally {
        view.unmount();
        window.history.replaceState(originalState, '', originalUrl);
    }
});
