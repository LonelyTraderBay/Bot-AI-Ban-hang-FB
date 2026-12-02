import { ApiError } from './errors';

export function referenceLabel(resource: string, query: { isPending: boolean; error: Error | null }, value?: string) {
    if (query.error instanceof ApiError) {
        if (query.error.status === 403) return 'Không có quyền xem ' + resource;
        if (query.error.status === 404) return 'Không tìm thấy ' + resource;
    }
    if (value) return value;
    if (query.isPending) return 'Đang tải thông tin ' + resource + '…';
    return 'Không tải được thông tin ' + resource;
}
