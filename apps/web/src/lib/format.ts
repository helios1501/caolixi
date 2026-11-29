export function formatVnd(value: number): string {
  return new Intl.NumberFormat('vi-VN').format(value) + ' đ';
}

export function roomStatusLabel(status: string): string {
  switch (status) {
    case 'DRAFT':
      return 'Nháp';
    case 'ACTIVE':
      return 'Đang mở';
    case 'COMPLETED':
      return 'Đã hoàn tất';
    case 'CLOSED':
      return 'Đã đóng';
    case 'EXPIRED':
      return 'Đã hết hạn';
    default:
      return status;
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const el = document.createElement('textarea');
      el.value = text;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(el);
      return ok;
    } catch {
      return false;
    }
  }
}
