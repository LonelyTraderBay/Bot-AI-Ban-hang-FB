// Runs inside the measured page. Selectors and box geometry are retained without page text.
export function collectGeometry({ routeId, width, shopScoped, state }) {
    const main = document.querySelector('main#main-content');
    if (!main) return { measured: [], diagnostics: [], viewport: null };
    const visible = node => node && node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible' && !node.closest('[hidden]');
    const children = node => Array.from(node?.children ?? []).filter(visible);
    const pixels = value => /^-?[\d.]+px$/.test(value) ? Number.parseFloat(value) : null;
    const rounded = value => Math.round(value * 1000) / 1000;
    const box = node => {
        const r = node.getBoundingClientRect();
        return [r.x, r.y, r.width, r.height].map(rounded);
    };
    const selectors = new WeakMap();
    const selector = node => {
        if (selectors.has(node)) return selectors.get(node);
        const parts = [];
        for (let current = node; current && current !== document.body; current = current.parentElement) {
            if (current === main) { parts.unshift('main#main-content'); break; }
            const siblings = Array.from(current.parentElement.children).filter(item => item.tagName === current.tagName);
            parts.unshift(`${current.tagName.toLowerCase()}:nth-of-type(${siblings.indexOf(current) + 1})`);
        }
        const value = (parts[0] === 'main#main-content' ? '' : 'body > ') + parts.join(' > ');
        selectors.set(node, value);
        return value;
    };
    const mid = width >= 768;
    const measured = [];
    const diagnostics = [];
    const checked = new WeakMap();
    const note = (node, spacingRole, owner, spc, property, expected, from, to, valid = true) => {
        if (!visible(node)) return;
        const actual = property === 'edgeY'
            ? rounded(to.getBoundingClientRect().top - from.getBoundingClientRect().bottom)
            : pixels(getComputedStyle(node)[property]);
        const delta = actual === null || expected === null ? null : rounded(actual - expected);
        const meetsExpected = delta !== null && (property === 'minHeight' ? delta >= -0.5 : Math.abs(delta) <= 0.5);
        const verdict = !valid || delta === null ? 'UNKNOWN' : meetsExpected ? 'PASS' : 'FAIL';
        const properties = checked.get(node) ?? new Set();
        properties.add(property);
        checked.set(node, properties);
        measured.push({ spacingRole, owner, spc, selector: selector(node), property, expected, actual, delta, verdict,
            ...(from ? { from: selector(from), fromRect: box(from), to: selector(to), toRect: box(to) } : {}) });
    };
    const inset = (node, role, owner, spc, block, inline = block) => {
        for (const [p, value] of [['paddingTop', block], ['paddingBottom', block], ['paddingLeft', inline], ['paddingRight', inline]]) {
            if (value !== null) note(node, role, owner, spc, p, value);
        }
    };
    const gap = (node, role, owner, spc, expected) => {
        for (const property of ['columnGap', 'rowGap']) note(node, role, owner, spc, property, expected);
    };
    const all = (query, scope = main) => Array.from(scope.querySelectorAll(query)).filter(visible);
    const shared = 'shared/ui/components.tsx';
    const shell = 'app/Shell.tsx';
    const composition = 'shared/ui/composition.tsx';
    if (shopScoped) {
        inset(main, 'page.gutter', shell, 'SPC-011', null, 8);
        inset(main, 'page.contentInsetBlock', shell, 'SPC-011', 8, null);
        inset(document.querySelector('footer'), 'footer.insetInline', shell, 'SPC-012', null, mid ? 24 : 16);
        inset(document.querySelector('footer'), 'footer.insetBlock', shell, 'SPC-012', 8, null);
    }
    const heading = main.querySelector('[data-ui-page-title]');
    if (heading && heading.parentElement.classList.contains('MuiStack-root') && heading.parentElement.firstElementChild === heading) {
        const titleRow = heading.parentElement;
        const column = titleRow.parentElement;
        const header = column.parentElement;
        if (header.classList.contains('MuiStack-root')) {
            gap(header, 'pageHeader.columnsGap', shared, 'SPC-005', 16);
            const parentComposition = header.parentElement.closest('[data-ui-composition]');
            note(header, 'pageHeader.afterGap', shared, 'SPC-005', 'marginBottom', header.parentElement === parentComposition ? 0 : 12);
        }
        if (titleRow.nextElementSibling?.matches('p')) note(titleRow.nextElementSibling, 'pageHeader.titleDescriptionGap', shared, 'SPC-005', 'marginTop', 4);
        if (routeId === 'R04') for (const target of all('a', header)) {
            inset(target, 'dashboard.actionTarget', 'modules/dashboard/index.tsx', 'SPC-005', 8, 12);
            note(target, 'dashboard.actionTarget', 'modules/dashboard/index.tsx', 'SPC-027', 'minHeight', 44);
        }
    }
    if (['R01', 'R03'].includes(routeId)) {
        const auth = main.firstElementChild;
        inset(auth, 'auth.surfaceInset', 'modules/workspace/index.tsx', 'SPC-011', mid ? 32 : 24);
        gap(auth?.firstElementChild, 'auth.brandMarkGap', 'modules/workspace/index.tsx', 'SPC-005', 12);
        note(auth?.querySelector('h1'), 'auth.brandTitleGap', 'modules/workspace/index.tsx', 'SPC-005', 'marginTop', 32);
    }
    if (routeId === 'R02') {
        for (const paper of all('.MuiPaper-root')) {
            const entry = children(paper).find(node => node.matches('a') && ['Mở cửa hàng', 'Xem cửa hàng'].includes(node.textContent.trim()));
            if (!entry) continue;
            note(entry, 'page.sectionBefore', 'modules/workspace/index.tsx', 'SPC-005', 'marginTop', 16);
            const info = children(paper).find(node => node.matches('[data-ui-composition="surface-content"]'));
            note(info, 'surface.sectionBefore', 'shared/ui/composition.tsx', 'SPC-005', 'marginTop', 16);
        }
    }
    if (routeId === 'R04') {
        const summary = all('[data-ui-density]').filter(node => ['Đơn chờ', 'Đơn đã hoàn tất'].includes(node.querySelector('h2')?.textContent.trim()));
        for (const panel of summary) for (const row of all('[data-ui-rhythm="dividedRows"] > *', panel)) {
            inset(row, 'dashboard.summaryRowInset', 'modules/dashboard/index.tsx', 'SPC-005', null, 12);
        }
        const footer = main.querySelector('[data-ui-composition="page-sections"]')?.lastElementChild;
        if (footer?.matches('.MuiStack-root:not([data-ui-composition])') && !footer.querySelector('h1, h2')) {
            gap(footer, 'dashboard.footerFlow', 'modules/dashboard/index.tsx', 'SPC-005', 16);
            note(footer, 'dashboard.footerFlow', 'modules/dashboard/index.tsx', 'SPC-005', 'marginTop', 0);
        }
    }
    for (const panel of all('[data-ui-density]')) {
        const comfortable = panel.dataset.uiDensity === 'comfortable';
        const [head, body] = children(panel);
        if (!head?.querySelector(':scope > * > h2')) continue;
        const headerBottom = comfortable ? 16 : 12;
        const headerInline = comfortable ? (mid ? 24 : 16) : 12;
        const headerRole = comfortable ? 'surface.comfortableHeaderInset' : 'surface.headerInset';
        note(head, headerRole, shared, 'SPC-014', 'paddingBottom', headerBottom);
        for (const p of ['paddingLeft', 'paddingRight', 'paddingTop']) note(head, headerRole, shared, 'SPC-014', p, headerInline);
        gap(head, 'surface.headerFlowGap', shared, 'SPC-014', 16);
        const description = head.querySelector(':scope > * > h2 + p');
        note(description, 'surface.titleDescriptionGap', shared, 'SPC-014', 'marginTop', 4);
        if (!body) continue;
        // The inset Box is an anonymous direct child with no component marker/role.
        // Flush bodies can contain similar anonymous wrappers, so only use verified named ancestry for edge verdicts.
        const computed = getComputedStyle(body);
        const anonymous = body.classList.contains('MuiBox-root') && !body.hasAttribute('role') && !body.hasAttribute('data-ui-composition');
        const insetBody = anonymous && [computed.paddingBottom, computed.paddingLeft, computed.paddingRight].some(value => pixels(value) === headerInline);
        const firstBody = insetBody ? children(body)[0] : body;
        if (insetBody) {
            const bodyRole = comfortable ? 'surface.comfortableBodyInsetAfterHeader' : 'surface.bodyInsetAfterHeader';
            note(body, bodyRole, shared, 'SPC-014', 'paddingTop', 0);
            for (const p of ['paddingLeft', 'paddingRight', 'paddingBottom']) note(body, bodyRole, shared, 'SPC-014', p, headerInline);
        }
        const headChildren = children(head);
        const headerEnd = headChildren.reduce((last, child) => child.getBoundingClientRect().bottom > last.getBoundingClientRect().bottom ? child : last, headChildren[0]);
        // Do not compare disjoint flex/grid tracks, or a hidden first child, to a shared vertical boundary.
        if (headerEnd && firstBody) note(panel, 'surface.headerToBody', shared, 'SPC-014', 'edgeY', headerBottom, headerEnd, firstBody,
            firstBody.getBoundingClientRect().top >= head.getBoundingClientRect().top);
    }
    const flowRoles = {
        'form-fields': ['form.fieldGap', node => node.dataset.uiRhythm === 'compact' ? 12 : 16],
        'field-group': ['form.inlineGap', () => 8],
        'surface-content': ['surface.contentGap', node => node.dataset.uiRhythm === 'dividedRows' ? 0 : 12],
        'action-group': ['actions.inlineGap', node => node.dataset.uiRhythm === 'comfortable' ? 12 : 8],
        'page-sections': ['page.sectionGap', node => node.dataset.uiRhythm === 'major' ? 24 : 16],
        'section-grid': ['grid.gutter', node => node.dataset.uiRhythm === 'section' ? 16 : 12],
    };
    for (const node of all('[data-ui-composition]', document)) {
        const [, readExpected] = flowRoles[node.dataset.uiComposition] ?? [];
        if (!readExpected) continue;
        let [role] = flowRoles[node.dataset.uiComposition];
        const expected = readExpected(node);
        if (node.dataset.uiComposition === 'form-fields' && expected === 12) role = 'form.compactFieldGap';
        if (node.dataset.uiComposition === 'action-group' && expected === 12) role = 'actions.relatedLinksGap';
        if (node.dataset.uiComposition === 'page-sections' && expected === 24) role = 'page.majorSectionGap';
        if (node.dataset.uiComposition === 'surface-content' && expected === 0) role = 'detail.dividedListGap';
        if (node.dataset.uiComposition === 'section-grid' && expected === 12) role = 'surface.contentGap';
        gap(node, role, composition, 'SPC-005/007', expected);
        const flowChildren = children(node);
        for (const child of flowChildren) {
            note(child, 'composition.childBoundaries', composition, 'SPC-005', 'marginTop', 0);
            note(child, 'composition.childBoundaries', composition, 'SPC-005', 'marginBottom', 0);
        }
    }
    for (const node of all('[data-ui-detail-line] > :first-child')) {
        inset(node, 'detail.rowInsetBlock', shared, 'SPC-005', 8, null);
        gap(node, 'detail.valueGap', shared, 'SPC-005', 12);
    }
    for (const node of all('[data-ui-stat]')) {
        const strip = node.parentElement.hasAttribute('data-ui-stats-appearance');
        inset(node, strip ? 'stats.strip' : 'surface.inset', shared, 'SPC-005', strip ? 4 : mid ? 16 : 12, strip ? 8 : mid ? 16 : 12);
        if (!strip) note(node.querySelector('[data-ui-stat-value]'), 'stats.valueGap', shared, 'SPC-005', 'marginTop', 8);
        note(node.querySelector('[data-ui-stat-note]'), 'stats.noteGap', shared, 'SPC-005', 'marginTop', 4);
    }
    for (const node of all('[data-ui-stats]:not([data-ui-stats-appearance])')) {
        gap(node, node.dataset.uiStats === 'compact' ? 'stats.compactGutter' : 'stats.gutter', shared, 'SPC-005', node.dataset.uiStats === 'compact' && !mid ? 12 : 16);
        if (['R58', 'R59', 'R60'].includes(routeId)) {
            const parentOwnsGap = node.parentElement.matches('[data-ui-composition]');
            note(node, 'stats.afterGap', shared, 'SPC-005', 'marginBottom', parentOwnsGap || !mid ? 0 : 16);
        }
    }
    if (routeId === 'R58') {
        const accountGroup = main.querySelector('[aria-labelledby="ledger-account-label"]')?.closest('[data-ui-composition="form-fields"]');
        if (accountGroup) note(accountGroup, 'page.sectionAfter', composition, 'SPC-005', 'marginBottom', accountGroup.parentElement.matches('[data-ui-composition]') ? 0 : 16);
    }
    for (const label of all('.MuiFormControl-root > label', document)) {
        if (label.classList.contains('MuiInputLabel-outlined')) note(label, 'form.labelAfterGap', 'shared/ui/theme.ts', 'SPC-025', 'marginBottom', 4);
    }
    for (const node of all('[role="status"][aria-live="polite"].MuiStack-root')) {
        if (!node.firstElementChild?.matches('.MuiBox-root[aria-hidden="true"]')) continue;
        inset(node, 'empty.insetBlock', shared, 'SPC-005', mid ? 32 : 24, null);
        inset(node, 'empty.insetInline', shared, 'SPC-005', null, 16);
        gap(node, 'empty.contentGap', shared, 'SPC-005', 16);
    }
    for (const node of all('form.MuiStack-root')) {
        if (!node.querySelector('input') || !Array.from(node.querySelectorAll('button[type="submit"]')).some(button => button.textContent.trim() === 'Tìm kiếm')) continue;
        gap(node, 'toolbar.controlGap', shared, 'SPC-005', 8);
        // Compact filter groups have their own outer frame and separate filter slots.
        if (!node.closest('[role="search"], [data-ui-toolbar]') && node.parentElement.classList.contains('MuiStack-root')) {
            const frame = node.parentElement;
            if (frame.firstElementChild === node && !frame.closest('form') && !frame.querySelector('[aria-expanded]')) {
                inset(frame, 'toolbar.inset', shared, 'SPC-005', 12);
            }
        }
    }
    for (const frame of all('[data-ui-toolbar]')) {
        const afterHeader = frame.dataset.uiToolbar === 'afterHeader';
        const role = afterHeader ? 'toolbar.insetAfterHeader' : 'toolbar.inset';
        inset(frame, role, shared, 'SPC-005', afterHeader ? null : 12, 12);
        if (afterHeader) {
            note(frame, role, shared, 'SPC-014', 'paddingTop', 0);
            note(frame, role, shared, 'SPC-005', 'paddingBottom', 12);
        }
        gap(frame, 'toolbar.controlGap', shared, 'SPC-005', 8);
    }
    for (const button of all('button.MuiIconButton-root[aria-label^="Sao chép "]', document)) {
        if (button.parentElement.classList.contains('MuiStack-root')) gap(button.parentElement, 'code.inlineGap', shared, 'SPC-005', 4);
    }
    for (const caption of all('.MuiTypography-caption', document)) {
        if (/^Đã tải \d+ lựa chọn$/.test(caption.textContent.trim()) && caption.parentElement.classList.contains('MuiStack-root')) {
            const row = caption.parentElement;
            gap(row, 'lookup.loadMoreRow', shared, 'SPC-005', 8);
            inset(row, 'lookup.loadMoreRow', shared, 'SPC-005', null, 8);
            const parentOwnsBoundary = row.parentElement.matches('[data-ui-composition]');
            note(row, 'lookup.loadMoreRow', shared, 'SPC-005', 'marginTop', parentOwnsBoundary ? 0 : 4);
        }
        if (caption.textContent.trim() === 'Cuộn ngang để xem đủ cột.' && caption.nextElementSibling?.matches('[data-ui-table-layout="table"]')) {
            inset(caption, 'table.mobileHintInset', shared, 'SPC-005', null, 8);
            note(caption, 'table.mobileHintInset', shared, 'SPC-005', 'paddingTop', 4);
        }
    }
    for (const button of all('button')) {
        if (button.textContent.trim() !== 'Đầu danh sách' || !button.parentElement.classList.contains('MuiStack-root')) continue;
        gap(button.parentElement, 'pager.actionsGap', shared, 'SPC-005', 8);
        inset(button.parentElement.parentElement, 'pager.inset', shared, 'SPC-005', 12);
    }
    for (const node of all('[data-ui-table-layout="table"] :is(td,th)')) {
        const grid = node.closest('table').querySelector('colgroup');
        // Action and compact-row variants are retained as raw observations unless the DOM identifies their profile.
        if (grid && node.tagName === 'TH') {
            inset(node, 'table.reconciliationCell', shared, 'SPC-005', 4, null);
            note(node, 'table.reconciliationCell', shared, 'SPC-005', 'paddingLeft', 4);
            note(node, 'table.reconciliationCell', shared, 'SPC-005', 'paddingRight', 8);
        } else if (!grid && node.tagName === 'TH') inset(node, 'table.cellInset', 'shared/ui/theme.ts', 'SPC-005', 8, 12);
    }
    for (const query of ['[data-testid="inbox-message-list"]', '[data-testid="inbox-message-bubble"]']) {
        for (const node of all(query)) inset(node, query.includes('list') ? 'inbox.paneInset' : 'inbox.bubbleInset', 'modules/inbox', 'SPC-005', 12);
    }
    for (const [id, role, expected] of [
        ['inbox-message-groups', 'inbox.messageGroupGap', 12], ['inbox-message-meta-flow', 'inbox.messageMetaGap', 8],
        ['inbox-message-content-flow', 'inbox.messageContentGap', 4], ['inbox-composer-body', 'inbox.messageContentGap', 4],
        ['marketing-as-of', 'report.contextGap', 12], ['marketing-top-questions', 'report.listItemGap', 12],
    ]) for (const node of all(`[data-testid="${id}"]`)) gap(node, role, id.startsWith('inbox') ? 'modules/inbox' : 'modules/reports', 'SPC-005', expected);
    for (const node of all('[data-testid="inbox-unread-count"]')) inset(node, 'inbox.unreadCountInset', 'modules/inbox/index.tsx', 'SPC-005', null, 8);
    for (const node of all('[data-testid="inbox-list-pane"] .MuiListItemButton-root')) {
        inset(node, 'inbox.listInset', 'modules/inbox/index.tsx', 'SPC-005', 12);
        gap(node, 'inbox.listContentGap', 'modules/inbox/index.tsx', 'SPC-005', 12);
        const summary = node.children[1];
        if (summary?.children.length === 3) {
            gap(summary.children[0], 'surface.compactContentGap', 'modules/inbox/index.tsx', 'SPC-005', 8);
            note(summary.children[2], 'inbox.listStatusBeforeGap', 'modules/inbox/index.tsx', 'SPC-005', 'marginTop', 8);
        }
    }
    for (const node of all('[data-testid="inbox-composer-body"]')) {
        inset(node.closest('form'), 'inbox.composerInset', 'modules/inbox/conversation-components.tsx', 'SPC-005', 12);
        note(node.nextElementSibling, 'inbox.composerControlsBeforeGap', 'modules/inbox/conversation-components.tsx', 'SPC-005', 'marginTop', 8);
        gap(node.nextElementSibling, 'inbox.composerActionGap', 'modules/inbox/conversation-components.tsx', 'SPC-005', 8);
    }
    for (const node of all('[data-testid="inbox-context-content"]', document)) {
        inset(node, 'inbox.contextInset', 'modules/inbox/conversation-components.tsx', 'SPC-005', null, mid ? 16 : 12);
        note(node, 'inbox.contextInset', 'modules/inbox/conversation-components.tsx', 'SPC-005', 'paddingBottom', mid ? 16 : 12);
    }
    for (const node of all('[data-testid="marketing-question-surface"], [data-testid="marketing-trend-chart"], [data-testid="marketing-loss-chart"]')) {
        inset(node, node.dataset.testid.includes('surface') ? 'report.listSurfaceInset' : 'report.chartViewportInset', 'modules/reports/index.tsx', 'SPC-005', 16);
    }
    for (const node of all('[data-testid="marketing-top-questions"]')) note(node, 'report.listMarkerInset', 'modules/reports/index.tsx', 'SPC-005', 'paddingLeft', 16);
    if (routeId === 'R53') for (const node of all('p')) {
        if (['API chưa có bucket dữ liệu trong kỳ đã chọn.', 'Chưa có lý do mất đơn trong kỳ này.'].includes(node.textContent.trim())) {
            inset(node, 'report.emptyStateInset', 'modules/reports/index.tsx', 'SPC-005', 16);
        }
    }
    if (routeId === 'R22') for (const node of all('.MuiTypography-subtitle2')) {
        if (node.textContent.trim() === 'Dữ liệu nguồn trong snapshot') note(node, 'report.subheadingAfterGap', 'modules/finance/index.tsx', 'SPC-005', 'marginBottom', 8);
    }
    for (const dialog of all('[role="dialog"], [role="alertdialog"]', document)) {
        for (const foot of all('.MuiDialogActions-root', dialog)) {
            inset(foot, 'dialog.formActionsInset', shared, 'SPC-020', 8, 16);
            gap(foot, 'dialog.actionsGap', shared, 'SPC-020', 8);
        }
        if (state?.endsWith('dialog') && ['R07', 'R12', 'R14', 'R54', 'R62', 'R64', 'R65', 'R66', 'R67'].includes(routeId)) {
            for (const body of all('.MuiDialogContent-root', dialog)) inset(body, 'dialog.compactInset', shared, 'SPC-020', 16);
        }
    }
    const areas = [main, ...all('footer, header, nav[aria-label], [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]', document)];
    const nodes = new Set(areas.flatMap(area => [area, ...all('*:not(svg, svg *, script, style)', area)]));
    const props = ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'rowGap', 'columnGap'];
    for (const node of nodes) {
        const style = getComputedStyle(node);
        const unchecked = Object.fromEntries(props.map(prop => [prop, pixels(style[prop])]).filter(([prop, actual]) => actual && !checked.get(node)?.has(prop)));
        if (Object.keys(unchecked).length) diagnostics.push({ selector: selector(node), values: unchecked, rect: box(node),
            profile: node.getAttribute('data-ui-composition') ?? node.getAttribute('data-ui-density') ?? node.getAttribute('data-testid') ?? node.getAttribute('role') ?? node.tagName.toLowerCase(),
            spacingRole: null, verdict: 'UNKNOWN' });
    }
    const output = { measured, diagnostics, viewport: { width: innerWidth, height: innerHeight, documentWidth: document.documentElement.clientWidth,
        horizontalOverflow: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth) },
        portalCount: all('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]', document).length };
    return output;
}
