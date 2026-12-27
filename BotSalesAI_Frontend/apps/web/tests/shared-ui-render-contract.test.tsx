import { createRef, useState } from 'react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button, CssBaseline, MenuItem, TextField, ThemeProvider } from '@mui/material';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { tokens } from '@botsales/tokens';
import { theme } from '../src/shared/ui/theme';
import { CompactFilterSelect } from '../src/shared/ui/compact-filter-select';
import { LocalDateTimeField } from '../src/shared/ui/local-date-time-field';
import { DraftConflict } from '../src/shared/ui/draft-conflict';
import { useVersionedDraft } from '../src/shared/model/versioned-draft';
import { ScopeContext } from '../src/shared/model/scope';
import type { Scope } from '../src/shared/model/scope';
import { UnknownResultError } from '../src/shared/api/errors';
import {
    Amount, CapabilityUnavailable, ConfirmDialog, CopyableCode, DataTable, DetailLine,
    EditDialog, Empty, ErrorNotice, LookupLoadMore, MutationButton, PageHeader,
    Pager, Panel, PartialDataNotice, PopupSelect, QueryState, RouteLink, Stat, Stats, Status, Toolbar,
} from '../src/shared/ui/components';
import type { Column } from '../src/shared/ui/components';
import {
    ActionGroup, FieldGroup, FormFields, PageSections, SectionGrid, SurfaceContent,
} from '../src/shared/ui/composition';

afterEach(cleanup);

function renderWithTheme(ui: ReactNode) {
    return render(<ThemeProvider theme={theme}><CssBaseline />{ui}</ThemeProvider>);
}

function renderWithScope(ui: ReactNode, online = true, permissions: string[] = ['products.write']) {
    const scope = { online, shop: { status: 'active' }, membership: { permissions } } as unknown as Scope;
    return renderWithTheme(<ScopeContext.Provider value={scope}>{ui}</ScopeContext.Provider>);
}

function LocationProbe() {
    return <output aria-label="Đường dẫn hiện tại">{useLocation().pathname}</output>;
}

describe('S10 shared component rendered-slot contract', () => {
    it('LocalDateTimeField preserves partial edits and names both fields with their shared help', () => {
        function Harness() {
            const [value, setValue] = useState('2026-12-11T18:12');
            return <>
                <LocalDateTimeField label="Thời hạn thử" value={value} onChange={setValue}
                    error helperText="Nhập đủ ngày và giờ." />
                <output aria-label="Giá trị ngày giờ">{value}</output>
            </>;
        }
        renderWithTheme(<Harness />);
        const group = within(screen.getByRole('group', { name: 'Thời hạn thử' }));
        const date = group.getByLabelText('Ngày', { exact: true });
        const time = group.getByLabelText('Giờ', { exact: true });
        expect(date).toHaveValue('2026-12-11');
        expect(time).toHaveValue('18:12');
        expect(date).toHaveAccessibleDescription('Nhập đủ ngày và giờ.');
        expect(time).toHaveAccessibleDescription('Nhập đủ ngày và giờ.');

        const value = screen.getByLabelText('Giá trị ngày giờ');
        fireEvent.change(date, { target: { value: '' } });
        expect(value).toHaveTextContent('T18:12');
        expect(time).toHaveValue('18:12');
        fireEvent.change(date, { target: { value: '2026-12-12' } });
        expect(value).toHaveTextContent('2026-12-12T18:12');
        fireEvent.change(time, { target: { value: '' } });
        expect(value).toHaveTextContent('2026-12-12T');
        expect(date).toHaveValue('2026-12-12');
        fireEvent.change(date, { target: { value: '' } });
        expect(value).toBeEmptyDOMElement();
    });
    it('DraftConflict requires a two-sided choice, excludes hidden data, and applies only to the draft', async () => {
        const user = userEvent.setup();
        function Harness() {
            const [draft, setDraft] = useState({ name: 'Base', secret: '' });
            const [version, setVersion] = useState(1);
            const editor = useVersionedDraft({ identity: 'synthetic', source: { version, values: { name: version === 1 ? 'Base' : 'Server', secret: '' }, hidden: ['secret'] }, draft, apply: setDraft, refresh: async () => undefined });
            return <><Button onClick={() => { setDraft({ name: 'Mine', secret: '' }); setVersion(2); }}>Concurrent edit</Button><DraftConflict editor={editor} labels={{ name: 'Tên', secret: 'Ẩn' }}/><output aria-label="Bản nháp">{draft.name}</output><output aria-label="Phiên bản">{editor.baseline?.version}</output></>;
        }
        renderWithTheme(<Harness/>);
        await user.click(screen.getByRole('button', { name: 'Concurrent edit' }));
        await user.click(screen.getByRole('button', { name: 'Đối chiếu', exact: true }));
        expect(screen.getByRole('dialog', { name: 'Đối chiếu thay đổi', exact: true })).toBeInTheDocument();
        expect(screen.queryByRole('combobox', { name: 'Chọn dữ liệu: Ẩn' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Áp dụng vào bản nháp' })).toBeDisabled();
        await user.click(screen.getByRole('combobox', { name: 'Chọn dữ liệu: Tên' }));
        await user.click(screen.getByRole('option', { name: 'Giữ bản nháp' }));
        await user.click(screen.getByRole('button', { name: 'Áp dụng vào bản nháp' }));
        expect(screen.getByLabelText('Bản nháp')).toHaveTextContent('Mine');
        expect(screen.getByLabelText('Phiên bản')).toHaveTextContent('2');
    });
    it('PageHeader renders its eyebrow, h1, description and action slots', () => {
        renderWithTheme(<PageHeader eyebrow="BÁO CÁO" title="Tổng quan bán hàng" subtitle="Dữ liệu trong ngày" actions={<Button>Mở báo cáo</Button>} />);
        expect(screen.getByText('BÁO CÁO')).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 1, name: 'Tổng quan bán hàng' })).toBeInTheDocument();
        expect(screen.getByText('Dữ liệu trong ngày')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Mở báo cáo' })).toBeInTheDocument();
    });

    it('Panel owns title, subtitle, action and inset body without hiding its child', () => {
        renderWithTheme(<Panel title="Thông tin" subtitle="Mô tả panel" action={<Button>Chỉnh sửa</Button>} bodyMode="inset"><span data-testid="panel-content">Nội dung panel</span></Panel>);
        const panel = screen.getByText('Thông tin').closest('.MuiPaper-root');
        const body = screen.getByTestId('panel-content').parentElement;
        expect(panel).not.toBeNull();
        expect(body).not.toBeNull();
        expect(body?.parentElement).toBe(panel);
        expect(screen.getByText('Mô tả panel')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Chỉnh sửa' })).toBeInTheDocument();
        expect(body!.className).toContain('css-');
    });

    it('Panel collection actions render only when the controls or notice have content', () => {
        const view = (controls: ReactNode, notice: ReactNode) => <ThemeProvider theme={theme}>
            <Panel title="Danh sách" collectionActions={{controls, notice}}><p>Dữ liệu</p></Panel>
        </ThemeProvider>;
        const { container, rerender } = render(view(false, false));
        const slot = () => container.querySelector('[data-ui-collection-actions]');
        expect(slot()).toBeNull();
        rerender(view(false, <p>Thông báo</p>));
        expect(slot()).toHaveAttribute('data-ui-collection-actions', 'default');
        expect(slot()).toHaveTextContent('Thông báo');
        rerender(view(<Button>Tạo</Button>, false));
        expect(slot()).toHaveAttribute('data-ui-collection-actions', 'compact');
        expect(slot()).toContainElement(screen.getByRole('button', { name: 'Tạo' }));
    });

    it('Stat keeps ReactNode values, icon and note in non-heading semantic slots', () => {
        renderWithTheme(<Stat title="Doanh thu" value={<Status value="active" />} note="So với hôm qua" icon={<span role="img" aria-label="Xu hướng">↑</span>} />);
        expect(screen.getByText('Doanh thu')).toBeInTheDocument();
        expect(screen.getByRole('img', { name: 'Xu hướng' })).toBeInTheDocument();
        expect(screen.getByText('Đang hoạt động')).toBeInTheDocument();
        expect(screen.getByText('So với hôm qua')).toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: 'Đang hoạt động' })).not.toBeInTheDocument();
    });

    it('Stats renders all children in its responsive grid owner', () => {
        renderWithTheme(<Stats><Stat title="Đơn hàng" value="12" /><Stat title="Doanh thu" value="20" /></Stats>);
        const grid = screen.getByText('Đơn hàng').closest('.MuiBox-root');
        expect(grid).toHaveStyle({ display: 'grid' });
        expect(screen.getByText('Doanh thu')).toBeInTheDocument();
    });

    it('Amount formats supported money and its null fallback through the shared owner', () => {
        renderWithTheme(<><Amount wrap value={{ amount: '12345.6700', currency: 'VND' }} /><Amount value={null} /></>);
        expect(screen.getByText('12.345,67 ₫')).toBeInTheDocument();
        expect(screen.getByText('12.345,67 ₫')).toHaveStyle({ whiteSpace: 'normal', overflowWrap: 'anywhere' });
        expect(screen.getByText('Chưa có dữ liệu')).toBeInTheDocument();
        expect(screen.getByText('Chưa có dữ liệu')).toHaveStyle({ whiteSpace: 'nowrap' });
    });

    it('CopyableCode announces clipboard failure without losing the code slot', async () => {
        const user = userEvent.setup();
        const writeText = vi.fn().mockRejectedValue(new Error('permission denied'));
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
        renderWithTheme(<CopyableCode value="SKU-ABC-123" label="mã SKU" />);
        await user.click(screen.getByRole('button', { name: 'Sao chép mã SKU' }));
        expect(await screen.findByRole('status')).toHaveTextContent('Không thể sao chép mã SKU');
        expect(screen.getByText('SKU-ABC-123')).toBeInTheDocument();
    });

    it('Status maps positive, warning and unknown values to readable text', () => {
        renderWithTheme(<><Status value="active" /><Status value="partial" /><Status value="unmapped_status" /></>);
        expect(screen.getByText('Đang hoạt động')).toBeInTheDocument();
        expect(screen.getByText('Hoàn thành một phần')).toBeInTheDocument();
        expect(screen.getByText('Chưa xác định')).toBeInTheDocument();
        expect(screen.getByText('Chưa xác định').closest('.MuiChip-root')).toHaveStyle({ height: 'fit-content', minHeight: '32px' });
    });

    it('DataTable renders a ReactNode column callback and its empty-state slot', () => {
        type Row = { id: string; name: string };
        const column: Column<Row> = { key: 'name', label: 'Tên', align: 'right', render: row => <strong data-testid="rendered-cell">{row.name}</strong> };
        const { rerender } = renderWithTheme(<DataTable mobile={{ layout: 'comparison' }} rows={[{ id: '1', name: 'Sản phẩm mẫu' }]} columns={[column]} rowKey={row => row.id} label="Sản phẩm" />);
        expect(screen.getByRole('table', { name: 'Sản phẩm' })).toBeInTheDocument();
        expect(screen.getByTestId('rendered-cell')).toHaveTextContent('Sản phẩm mẫu');
        expect(screen.getByRole('cell', { name: 'Sản phẩm mẫu' })).toHaveClass('MuiTableCell-alignRight');
        rerender(<ThemeProvider theme={theme}><CssBaseline /><DataTable mobile={{ layout: 'comparison' }} rows={[]} columns={[column]} rowKey={row => row.id} empty="Không tìm thấy sản phẩm" label="Sản phẩm" /></ThemeProvider>);
        expect(screen.getByRole('status')).toHaveTextContent('Không tìm thấy sản phẩm');
    });

    it('Empty renders an optional action slot with its live status message', () => {
        renderWithTheme(<Empty text="Chưa có sản phẩm" action={<Button>Thêm sản phẩm</Button>} />);
        expect(screen.getByRole('status')).toHaveTextContent('Chưa có sản phẩm');
        expect(screen.getByRole('button', { name: 'Thêm sản phẩm' })).toBeInTheDocument();
    });

    it('QueryState preserves stale children while exposing refresh feedback and retry', async () => {
        const refetch = vi.fn();
        renderWithTheme(<QueryState query={{ isPending: false, isError: true, error: new Error('Mất kết nối'), data: { id: 'cached' }, isFetching: false, refetch }}><span>Dữ liệu đã tải</span></QueryState>);
        expect(screen.getByText('Dữ liệu đã tải')).toBeInTheDocument();
        expect(screen.getByRole('status')).toHaveTextContent('có thể đã cũ');
        await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
        expect(refetch).toHaveBeenCalledOnce();
    });

    it('QueryState keeps loaded children visible during a background refresh', () => {
        renderWithTheme(<QueryState query={{ isPending: false, isError: false, error: null, data: { id: 'cached' }, isFetching: true, refetch: vi.fn() }}><span>Dữ liệu đang hiển thị</span></QueryState>);
        expect(screen.getByText('Dữ liệu đang hiển thị')).toBeInTheDocument();
        expect(screen.getByRole('status')).toHaveTextContent('Đang cập nhật dữ liệu');
    });

    it('ErrorNotice renders the unknown-result command slot', () => {
        renderWithTheme(<ErrorNotice error={new UnknownResultError('intent-1', 'command-42')} />);
        expect(screen.getByRole('alert')).toHaveTextContent('Kết quả chưa xác minh');
        expect(screen.getByText(/command-42/)).toBeInTheDocument();
    });

    it('Toolbar preserves extra and filters when search is unsupported and omits an empty form', () => {
        const { rerender } = renderWithTheme(<MemoryRouter><Toolbar operation="listPrepJobs" extra={<Button>Bộ lọc bổ sung</Button>} filters={<Button>Bộ lọc phụ</Button>} /></MemoryRouter>);
        expect(screen.getByRole('button', { name: 'Bộ lọc bổ sung' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Bộ lọc phụ' }).closest('form')).toBeNull();
        expect(screen.queryByRole('textbox', { name: 'Tìm kiếm' })).not.toBeInTheDocument();
        rerender(<ThemeProvider theme={theme}><CssBaseline /><MemoryRouter><Toolbar operation="listPrepJobs" /></MemoryRouter></ThemeProvider>);
        expect(screen.queryByRole('textbox', { name: 'Tìm kiếm' })).not.toBeInTheDocument();
    });

    it('Toolbar places independent filters outside the search form and retains inline extra', () => {
        renderWithTheme(<MemoryRouter><Toolbar operation="listProducts" extra={<Button>Trạng thái</Button>} filters={<TextField label="Lọc phụ" />} /></MemoryRouter>);
        const form = screen.getByRole('textbox', { name: 'Tìm kiếm' }).closest('form');
        expect(form).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Trạng thái' }).closest('form')).toBe(form);
        expect(screen.getByRole('textbox', { name: 'Lọc phụ' }).closest('form')).toBeNull();
    });

    it('Pager treats a missing page as absent and labels a page without total', () => {
        const { rerender } = renderWithTheme(<MemoryRouter><Pager page={undefined} /></MemoryRouter>);
        expect(screen.queryByRole('button', { name: 'Trang tiếp' })).not.toBeInTheDocument();
        rerender(<ThemeProvider theme={theme}><CssBaseline /><MemoryRouter><Pager page={{ limit: 25, hasMore: false, nextCursor: null }} /></MemoryRouter></ThemeProvider>);
        expect(screen.getByText('Tối đa 25 dòng / trang')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Trang tiếp' })).toBeDisabled();
    });

    it('LookupLoadMore distinguishes exhausted, complete and busy lookup states', () => {
        const onLoadMore = vi.fn();
        const { rerender } = renderWithTheme(<LookupLoadMore label="kho" loadedCount={0} hasMore={false} onLoadMore={onLoadMore} />);
        expect(screen.queryByRole('button', { name: 'Tải thêm kho' })).not.toBeInTheDocument();
        rerender(<ThemeProvider theme={theme}><CssBaseline /><LookupLoadMore label="kho" loadedCount={3} hasMore={false} onLoadMore={onLoadMore} /></ThemeProvider>);
        expect(screen.getByText('Đã tải 3 lựa chọn')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Tải thêm kho' })).not.toBeInTheDocument();
        rerender(<ThemeProvider theme={theme}><CssBaseline /><LookupLoadMore label="kho" loadedCount={3} hasMore onLoadMore={onLoadMore} busy /></ThemeProvider>);
        expect(screen.getByRole('button', { name: 'Tải thêm kho' })).toBeDisabled();
        expect(onLoadMore).not.toHaveBeenCalled();
    });

    it('RouteLink navigates with an accessible named link target', async () => {
        const user = userEvent.setup();
        renderWithTheme(<MemoryRouter initialEntries={['/start']}><RouteLink to="/s/shop/products">Danh sách sản phẩm</RouteLink><LocationProbe /></MemoryRouter>);
        await user.click(screen.getByRole('link', { name: 'Danh sách sản phẩm' }));
        expect(screen.getByLabelText('Đường dẫn hiện tại')).toHaveTextContent('/s/shop/products');
    });

    it('MutationButton respects permission, action allowlist, online and busy states', () => {
        const { rerender } = renderWithScope(<MutationButton permission="products.write">Lưu sản phẩm</MutationButton>, true, []);
        expect(screen.queryByRole('button', { name: 'Lưu sản phẩm' })).not.toBeInTheDocument();
        rerender(<ThemeProvider theme={theme}><CssBaseline /><ScopeContext.Provider value={{ online: true, shop: { status: 'active' }, membership: { permissions: ['products.write'] } } as unknown as Scope}><MutationButton permission="products.write" allowedActions={['edit']} action="publish">Lưu sản phẩm</MutationButton></ScopeContext.Provider></ThemeProvider>);
        expect(screen.queryByRole('button', { name: 'Lưu sản phẩm' })).not.toBeInTheDocument();
        rerender(<ThemeProvider theme={theme}><CssBaseline /><ScopeContext.Provider value={{ online: false, shop: { status: 'active' }, membership: { permissions: ['products.write'] } } as unknown as Scope}><MutationButton permission="products.write">Lưu sản phẩm</MutationButton></ScopeContext.Provider></ThemeProvider>);
        expect(screen.getByRole('button', { name: 'Lưu sản phẩm' })).toBeDisabled();
        rerender(<ThemeProvider theme={theme}><CssBaseline /><ScopeContext.Provider value={{ online: true, shop: { status: 'active' }, membership: { permissions: ['products.write'] } } as unknown as Scope}><MutationButton permission="products.write" busy>Lưu sản phẩm</MutationButton></ScopeContext.Provider></ThemeProvider>);
        const button = screen.getByRole('button', { name: /Lưu sản phẩm/ });
        expect(button).toBeDisabled();
        expect(button).toHaveTextContent('Lưu sản phẩm');
        expect(button.querySelector('.MuiCircularProgress-root')).toBeInTheDocument();
        rerender(<ThemeProvider theme={theme}><CssBaseline /><ScopeContext.Provider value={{ online: true, shop: { status: 'active' }, membership: { permissions: ['products.write'] } } as unknown as Scope}><MutationButton permission="products.write">Lưu sản phẩm</MutationButton></ScopeContext.Provider></ThemeProvider>);
        expect(screen.getByRole('button', { name: 'Lưu sản phẩm' })).toBeEnabled();
    });

    it('CompactFilterSelect keeps its accessible name and permits clearing a retained choice', async () => {
        const user = userEvent.setup();
        function Filter({ options }: { options: readonly { value: string; label: string }[] }) {
            const [value, setValue] = useState('');
            return <CompactFilterSelect label="Kênh" value={value} options={options}
                unavailableLabel="Đã chọn" onChange={setValue} />;
        }
        const options = [{ value: 'facebook', label: 'Facebook mẫu' }];
        const { rerender } = renderWithTheme(<Filter options={options} />);
        const select = screen.getByRole('combobox', { name: 'Kênh', exact: true });
        expect(select).toHaveTextContent(/^Kênh$/);
        await user.click(select);
        expect(screen.getByRole('listbox', { name: 'Kênh' })).toBeInTheDocument();
        await user.click(screen.getByRole('option', { name: 'Facebook mẫu' }));
        expect(select).toHaveTextContent('Kênh · Facebook mẫu');
        rerender(<ThemeProvider theme={theme}><CssBaseline /><Filter options={[]} /></ThemeProvider>);
        expect(select).toHaveTextContent('Kênh · Đã chọn');
        await user.click(select);
        expect(screen.getByRole('option', { name: 'Đã chọn', selected: true })).toBeInTheDocument();
        await user.click(screen.getByRole('option', { name: 'Tất cả' }));
        expect(select).toHaveTextContent(/^Kênh$/);
    });

    it('PopupSelect replaces empty lookup states and keeps a retained choice', () => {
        const field = (lookup: { isPending: boolean; isError: boolean }, choice?: string) =>
            <PopupSelect label="Kho nhận" value={choice ?? ''} lookup={lookup} emptyText="Chưa có kho phù hợp.">
                <MenuItem value="">Chọn kho</MenuItem>
                {choice && <MenuItem value={choice} disabled>Kho đã chọn</MenuItem>}
            </PopupSelect>;
        const { rerender } = render(field({ isPending: true, isError: false }));
        expect(screen.getByRole('status')).toHaveTextContent('Kho nhận · Đang tải lựa chọn…');
        expect(screen.queryByRole('combobox')).toBeNull();
        rerender(field({ isPending: false, isError: true }));
        expect(screen.getByRole('status')).toHaveTextContent('Không tải được danh sách.');
        rerender(field({ isPending: false, isError: false }));
        expect(screen.getByRole('status')).toHaveTextContent('Chưa có kho phù hợp.');
        rerender(field({ isPending: true, isError: false }, 'warehouse-1'));
        expect(screen.getByRole('combobox')).toHaveTextContent('Kho đã chọn');
    });

    it('EditDialog exposes its content and actions while busy blocks closing controls', () => {
        renderWithTheme(<EditDialog open title="Đang lưu" description="Chờ kết quả" onClose={vi.fn()} busy actions={<Button>Lưu</Button>}><TextField label="Tên" /></EditDialog>);
        const dialog = screen.getByRole('dialog', { name: 'Đang lưu' });
        expect(dialog).toHaveAccessibleDescription('Chờ kết quả');
        expect(screen.getByRole('textbox', { name: 'Tên' })).toBeInTheDocument();
        expect(screen.getByRole('progressbar', { name: 'Đang lưu' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Hủy' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Đóng' })).toBeDisabled();
    });

    it.each(['footer', 'icon', 'Escape', 'backdrop'] as const)('EditDialog guards custom actions and the %s close path for dirty and busy states', async path => {
        const user = userEvent.setup(), close = vi.fn();
        const dialog = (busy: boolean) => <EditDialog open title="Guarded editor" onClose={close} busy={busy} actions={({ requestClose, busy }) => <Button disabled={busy} onClick={requestClose}>Custom close</Button>}><TextField label="Draft value" defaultValue="Original"/></EditDialog>;
        const view = renderWithTheme(dialog(false));
        await user.type(screen.getByLabelText('Draft value'), ' changed');
        const requestClose = async () => {
            if (path === 'footer' || path === 'icon') {
                const button = screen.getByRole('button', { name: path === 'footer' ? 'Custom close' : 'Đóng', exact: true });
                if ((button as HTMLButtonElement).disabled) { expect(button).toBeDisabled(); fireEvent.click(button); }
                else await user.click(button);
            }
            if (path === 'Escape') await user.keyboard('{Escape}');
            if (path === 'backdrop') {
                const container = document.querySelector('.MuiDialog-container')!;
                fireEvent.mouseDown(container); fireEvent.click(container);
            }
        };
        await requestClose();
        expect(screen.getByRole('dialog', { name: 'Rời biểu mẫu chưa lưu?', exact: true })).toBeInTheDocument();
        expect(close).not.toHaveBeenCalled();
        await user.click(screen.getByRole('button', { name: 'Tiếp tục sửa', exact: true }));
        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Rời biểu mẫu chưa lưu?', exact: true })).not.toBeInTheDocument());
        view.rerender(<ThemeProvider theme={theme}><CssBaseline/>{dialog(true)}</ThemeProvider>);
        await requestClose();
        expect(close).not.toHaveBeenCalled();
        expect(screen.queryByRole('dialog', { name: 'Rời biểu mẫu chưa lưu?', exact: true })).not.toBeInTheDocument();
        expect(screen.getByLabelText('Draft value')).toHaveValue('Original changed');
    });

    it('EditDialog clears stale controls from its baseline after a successful save removes the form', async () => {
        const user = userEvent.setup(), close = vi.fn();
        function Harness() {
            const [saved, setSaved] = useState(false);
            return <EditDialog open title="Nhập dữ liệu" onClose={close} draftCommit={saved ? { scope: null, sequence: 1 } : undefined} actions={<Button onClick={() => setSaved(true)}>Lưu thành công</Button>}>
                {saved ? <div role="status">Đã lưu</div> : <TextField label="Mã đợt" defaultValue="BAN-01" />}
            </EditDialog>;
        }
        renderWithTheme(<Harness />);
        await user.type(screen.getByRole('textbox', { name: 'Mã đợt' }), '-MỚI');
        await user.click(screen.getByRole('button', { name: 'Lưu thành công' }));
        expect(await screen.findByRole('status')).toHaveTextContent('Đã lưu');
        await user.click(screen.getByRole('button', { name: 'Hủy', exact: true }));
        expect(close).toHaveBeenCalledOnce();
        expect(screen.queryByRole('dialog', { name: 'Rời biểu mẫu chưa lưu?' })).not.toBeInTheDocument();
    });

    it('EditDialog treats controls loaded by a read action as clean until edited', async () => {
        const user = userEvent.setup(), close = vi.fn();
        const load = vi.fn();
        function Harness({ loaded }: { loaded: boolean }) {
            return <EditDialog open title="Phiếu chuẩn bị" onClose={close} actions={null}>
                <input hidden type="file" aria-label="Ảnh chứng cứ" />
                <Button onClick={load}>Tải lại trạng thái</Button>
                {loaded && <TextField label="Số lượng đã lấy" defaultValue="2" />}
            </EditDialog>;
        }
        const view = renderWithTheme(<Harness loaded={false} />);
        await user.click(screen.getByRole('button', { name: 'Tải lại trạng thái' }));
        expect(load).toHaveBeenCalledOnce();
        view.rerender(<ThemeProvider theme={theme}><CssBaseline/><Harness loaded /></ThemeProvider>);
        expect(screen.getByRole('textbox', { name: 'Số lượng đã lấy' })).toHaveValue('2');
        await user.click(screen.getByRole('button', { name: 'Hủy', exact: true }));
        expect(close).toHaveBeenCalledOnce();
        expect(screen.queryByRole('dialog', { name: 'Rời biểu mẫu chưa lưu?' })).not.toBeInTheDocument();

        await user.type(screen.getByRole('textbox', { name: 'Số lượng đã lấy' }), '3');
        await user.click(screen.getByRole('button', { name: 'Hủy', exact: true }));
        expect(screen.getByRole('dialog', { name: 'Rời biểu mẫu chưa lưu?' })).toBeInTheDocument();
        expect(close).toHaveBeenCalledOnce();
    });

    it('EditDialog tracks buttons that explicitly add or remove draft fields', async () => {
        const user = userEvent.setup(), close = vi.fn();
        function Harness() {
            const [row, setRow] = useState(false);
            return <EditDialog open title="Bản nháp" onClose={close} actions={null}>
                <TextField label="Tên" />
                <Button data-draft-edit onClick={() => setRow(value => !value)}>Đổi dòng</Button>
                {row && <TextField label="Số lượng" />}
            </EditDialog>;
        }
        renderWithTheme(<Harness />);
        await user.click(screen.getByRole('button', { name: 'Đổi dòng' }));
        await user.keyboard('{Escape}');
        const confirmation = await screen.findByRole('dialog', { name: 'Rời biểu mẫu chưa lưu?' });
        await user.click(within(confirmation).getByRole('button', { name: 'Tiếp tục sửa' }));
        await waitFor(() => expect(confirmation).not.toBeInTheDocument());
        await user.click(screen.getByRole('button', { name: 'Đổi dòng' }));
        await user.keyboard('{Escape}');
        expect(close).toHaveBeenCalledOnce();
    });

    it('PartialDataNotice and CapabilityUnavailable render their declared message slots', () => {
        renderWithTheme(<><PartialDataNotice /><CapabilityUnavailable>Quyền đồng bộ chưa bật</CapabilityUnavailable><CapabilityUnavailable /></>);
        const notices = screen.getAllByRole('status');
        expect(notices[0]).toHaveTextContent('Một số phần của màn hình chưa có dữ liệu đầy đủ');
        expect(notices[1]).toHaveTextContent('Quyền đồng bộ chưa bật');
        expect(notices[2]).toHaveTextContent('Tính năng này chưa được API hoặc môi trường hiện tại hỗ trợ');
    });

    it('ConfirmDialog validates the reason and keeps a rejected action visible', async () => {
        const user = userEvent.setup();
        const onConfirm = vi.fn().mockRejectedValue(new Error('Không thể xác nhận'));
        function Harness() {
            const [open, setOpen] = useState(true);
            return <><ConfirmDialog open={open} title="Xác nhận thao tác" description="Xem lại lý do" onClose={() => setOpen(false)} onConfirm={onConfirm} requireReason /><output aria-label="Trạng thái dialog">{open ? 'đang mở' : 'đã đóng'}</output></>;
        }
        renderWithTheme(<Harness />);
        const confirm = screen.getByRole('button', { name: 'Xác nhận' });
        const reason = screen.getByRole('textbox', { name: /Lý do/ });
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(confirm).toBeDisabled();
        fireEvent.change(reason, { target: { value: '1234' } });
        expect(reason).toHaveValue('1234');
        expect(confirm).toBeDisabled();
        expect(onConfirm).not.toHaveBeenCalled();
        await user.click(reason);
        expect(reason).toHaveFocus();
        await user.keyboard('5');
        expect(reason).toHaveValue('12345');
        expect(confirm).toBeEnabled();
        await user.click(confirm);
        await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
        expect(onConfirm).toHaveBeenNthCalledWith(1, '12345');
        expect(await screen.findByRole('alert')).toHaveTextContent('Không thể xác nhận');
        expect(screen.getByRole('dialog', { name: 'Xác nhận thao tác' })).toBeInTheDocument();
        expect(screen.getByLabelText('Trạng thái dialog')).toHaveTextContent('đang mở');
        await user.clear(reason);
        expect(reason).toHaveValue('');
        expect(confirm).toBeDisabled();
        expect(reason).toHaveFocus();
        await user.paste('😀'.repeat(4));
        expect(reason).toHaveValue('😀'.repeat(4));
        expect(confirm).toBeDisabled();
        expect(onConfirm).toHaveBeenCalledTimes(1);
        expect(reason).toHaveFocus();
        await user.keyboard('😀');
        expect(reason).toHaveValue('😀'.repeat(5));
        expect(confirm).toBeEnabled();
        await user.click(confirm);
        await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(2));
        expect(onConfirm).toHaveBeenNthCalledWith(2, '😀'.repeat(5));
        expect(await screen.findByRole('alert')).toHaveTextContent('Không thể xác nhận');
        expect(screen.getByRole('dialog', { name: 'Xác nhận thao tác' })).toBeInTheDocument();
        expect(screen.getByLabelText('Trạng thái dialog')).toHaveTextContent('đang mở');
    });

    it('ConfirmDialog closes only after a successful confirmation', async () => {
        const user = userEvent.setup();
        const onConfirm = vi.fn().mockResolvedValue(undefined);
        function Harness() {
            const [open, setOpen] = useState(true);
            return <><ConfirmDialog open={open} title="Xóa nhãn" description="Xác nhận xóa nhãn" onClose={() => setOpen(false)} onConfirm={onConfirm} /><output aria-label="Trạng thái xác nhận">{open ? 'đang mở' : 'đã đóng'}</output></>;
        }
        renderWithTheme(<Harness />);
        await user.click(screen.getByRole('button', { name: 'Xác nhận' }));
        await waitFor(() => expect(screen.getByLabelText('Trạng thái xác nhận')).toHaveTextContent('đã đóng'));
        expect(onConfirm).toHaveBeenCalledWith('');
    });

    it('DetailLine renders its label, ReactNode value and row separator', () => {
        renderWithTheme(<DetailLine label="Mã đơn"><strong data-testid="detail-value">ORDER-1001</strong></DetailLine>);
        expect(screen.getByText('Mã đơn')).toBeInTheDocument();
        expect(screen.getByTestId('detail-value')).toHaveTextContent('ORDER-1001');
        expect(screen.getByRole('separator')).toBeInTheDocument();
    });
    it('W04 DetailLine occupies one logical child including its divider in flow and plain containers', () => {
        for (const grouped of [false, true]) {
            const rows = <><DetailLine label="Bản gốc"><strong>Giá trị A</strong></DetailLine><DetailLine label="Bản mới"><strong>Giá trị B</strong></DetailLine></>;
            const { container, unmount } = renderWithTheme(grouped ? <SurfaceContent data-testid="detail-slots">{rows}</SurfaceContent> : <div data-testid="detail-slots">{rows}</div>);
            const parent = container.querySelector('[data-testid="detail-slots"]')!;
            expect(parent.children).toHaveLength(2);
            for (const child of [...parent.children]) {
                expect(child.querySelectorAll('.MuiDivider-root')).toHaveLength(1);
                expect(child.querySelector('strong')).not.toBeNull();
            }
            unmount();
        }
    });
});

describe('S10 shared composition rendered variants', () => {
    it('FormFields retains the div ref and native metadata branch', () => {
        const ref = createRef<HTMLDivElement>();
        renderWithTheme(<FormFields ref={ref} data-testid="form-content" data-draft-clean="true"><span>Nội dung</span></FormFields>);
        expect(ref.current?.tagName).toBe('DIV');
        expect(screen.getByTestId('form-content')).toHaveAttribute('data-draft-clean', 'true');
        expect(screen.getByText('Nội dung')).toBeInTheDocument();
    });

    it.each(['flush', 'inset', 'outlined'] as const)('FormFields renders the finite %s body profile', mode => {
        renderWithTheme(<FormFields bodyMode={mode} data-testid="fields-profile"><span>Trường nhập</span></FormFields>);
        const fields = screen.getByTestId('fields-profile');
        expect(fields).toHaveAttribute('data-ui-composition', 'form-fields');
        expect(screen.getByText('Trường nhập')).toBeInTheDocument();
        if (mode === 'outlined')
            expect(getComputedStyle(fields).borderTopWidth).toBe('1px');
    });

    it('FieldGroup forwards its accessible group name and owns compact control spacing', () => {
        renderWithTheme(<FieldGroup role="group" aria-label="Bộ lọc đơn hàng" data-testid="field-group"><Button>Trạng thái</Button><Button>Khoảng ngày</Button></FieldGroup>);
        const group = screen.getByRole('group', { name: 'Bộ lọc đơn hàng' });
        expect(group).toHaveAttribute('data-ui-composition', 'field-group');
        expect(getComputedStyle(group).gap).toBe(tokens.space.sm + 'px');
    });

    it('FieldGroup applies its toolbar inset only to the toolbar profile', () => {
        renderWithTheme(<FieldGroup bodyMode="toolbar" data-testid="toolbar-fields"><TextField label="Mã đơn" /></FieldGroup>);
        expect(getComputedStyle(screen.getByTestId('toolbar-fields')).padding).toBe(tokens.space.md + 'px');
        expect(screen.getByRole('textbox', { name: 'Mã đơn' })).toBeInTheDocument();
    });

    it.each(['flush', 'inset', 'insetDivider', 'compactOutlined', 'compactControlOutlined'] as const)('SurfaceContent renders each finite body mode and children', mode => {
        renderWithTheme(<SurfaceContent bodyMode={mode} data-testid="surface-content"><span>Nội dung con</span></SurfaceContent>);
        const surface = screen.getByTestId('surface-content');
        expect(surface).toHaveAttribute('data-ui-composition', 'surface-content');
        expect(screen.getByText('Nội dung con')).toBeInTheDocument();
        if (mode === 'inset' || mode === 'insetDivider')
            expect(surface.className).toContain('css-');
        if (mode === 'insetDivider')
            expect(getComputedStyle(surface).borderBottomWidth).toBe('1px');
        if (mode === 'compactOutlined' || mode === 'compactControlOutlined')
            expect(getComputedStyle(surface).borderTopWidth).toBe('1px');
    });

    it.each([['compact', tokens.space.sm], ['comfortable', tokens.space.md]] as const)('ActionGroup applies its finite semantic density', (density, gap) => {
        renderWithTheme(<ActionGroup density={density} data-testid="action-group"><Button>Chỉnh sửa</Button><Button>Xem</Button></ActionGroup>);
        const group = screen.getByTestId('action-group');
        expect(group).toHaveAttribute('data-ui-rhythm', density);
        expect(getComputedStyle(group).gap).toBe(gap + 'px');
        expect(screen.getAllByRole('button')).toHaveLength(2);
    });

    it('ActionGroup header mode owns its header boundary and keeps action order', () => {
        renderWithTheme(<ActionGroup bodyMode="header" data-testid="header-actions"><Button>Hủy</Button><Button>Lưu</Button></ActionGroup>);
        const group = screen.getByTestId('header-actions');
        expect(getComputedStyle(group).borderBottomWidth).toBe('1px');
        expect(screen.getAllByRole('button').map(button => button.textContent)).toEqual(['Hủy', 'Lưu']);
    });

    it('PageSections owns the boundary for conditional peer sections', () => {
        renderWithTheme(<PageSections data-testid="page-sections"><><section>Phần A</section><section>Phần B</section></></PageSections>);
        const sections = screen.getByTestId('page-sections');
        expect(sections).toHaveAttribute('data-ui-composition', 'page-sections');
        expect(getComputedStyle(sections).gap).toBe(tokens.space.lg + 'px');
        expect(screen.getByText('Phần B')).toBeInTheDocument();
    });

    it('SectionGrid retains responsive columns and named content rhythm', () => {
        renderWithTheme(<SectionGrid columns={{ xs: '1fr', md: '1fr 2fr' }} rhythm="content" data-testid="section-grid"><span>Danh sách</span><span>Chi tiết</span></SectionGrid>);
        const grid = screen.getByTestId('section-grid');
        expect(grid).toHaveAttribute('data-ui-composition', 'section-grid');
        expect(grid).toHaveAttribute('data-ui-rhythm', 'content');
        expect(getComputedStyle(grid).display).toBe('grid');
        expect(getComputedStyle(grid).gap).toBe(tokens.space.md + 'px');
        expect(screen.getByText('Chi tiết')).toBeInTheDocument();
    });
});


describe('EditDialog pending content ownership', () => {
    it.each([false, true])('locks content unless the editor explicitly retains late edits: %s', allow => {
        renderWithTheme(<EditDialog open title="Kiểm tra chờ lưu" busy allowEditsWhileBusy={allow} onClose={() => undefined} actions={<Button disabled>Lưu</Button>}><TextField label="Bản nháp" /></EditDialog>);
        const content = screen.getByLabelText('Bản nháp').closest('.MuiDialogContent-root');
        if (allow) expect(content).not.toHaveAttribute('inert'); else expect(content).toHaveAttribute('inert');
    });
});

describe('Operational density finite profiles', () => {
    it.each([['compact', 12], ['comfortable', 16]] as const)('FormFields preserves its %s profile', (density, gap) => {
        renderWithTheme(<FormFields density={density} data-testid="density-fields"><span>Nhập liệu</span></FormFields>);
        expect(getComputedStyle(screen.getByTestId('density-fields')).gap).toBe(gap + 'px');
    });
    it.each([['content', 12], ['dividedRows', 0]] as const)('SurfaceContent preserves its %s rhythm', (rhythm, gap) => {
        renderWithTheme(<SurfaceContent rhythm={rhythm} data-testid="density-surface"><DetailLine label="Tên">Giá trị</DetailLine></SurfaceContent>);
        expect(getComputedStyle(screen.getByTestId('density-surface')).gap).toBe(gap + 'px');
    });
    it.each([['section', 16], ['major', 24]] as const)('PageSections preserves its %s rhythm', (rhythm, gap) => {
        renderWithTheme(<PageSections rhythm={rhythm} data-testid="density-sections"><span>Nội dung</span></PageSections>);
        expect(getComputedStyle(screen.getByTestId('density-sections')).gap).toBe(gap + 'px');
    });
});
