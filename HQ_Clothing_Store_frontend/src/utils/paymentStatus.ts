import axios from 'axios';

export interface PaymentStatusOrderShape {
  id: number;
  paymentMethod?: string;
  paymentStatus?: string;
  status?: string;
}

export interface PaymentStatusMeta {
  label: string;
  colorClass: string;
}

export const getPaymentStatusMeta = (paymentStatus?: string): PaymentStatusMeta => {
  const normalized = (paymentStatus || 'Unpaid').trim().toLowerCase();
  switch (normalized) {
    case 'paid':
      return {
        label: 'Đã thanh toán',
        colorClass: 'bg-green-50 text-green-700 border-green-200',
      };
    case 'needsreconciliation':
      return {
        label: 'Chờ đối soát',
        colorClass: 'bg-amber-50 text-amber-700 border-amber-200',
      };
    case 'unpaid':
    default:
      return {
        label: 'Chưa thanh toán',
        colorClass: 'bg-gray-100 text-gray-700 border-gray-300',
      };
  }
};

export const isCurrentUserAdmin = (
  storage: Pick<Storage, 'getItem'> | undefined = typeof sessionStorage !== 'undefined' ? sessionStorage : undefined
): boolean => {
  if (!storage) return false;
  const rawAuth = storage.getItem('auth');
  if (!rawAuth) return false;

  try {
    const parsed = JSON.parse(rawAuth) as { user?: { role?: string } } | null;
    return parsed?.user?.role?.trim().toLowerCase() === 'admin';
  } catch {
    return false;
  }
};

export const canConfirmCodPayment = (
  order: Pick<PaymentStatusOrderShape, 'paymentMethod' | 'paymentStatus' | 'status'> | null | undefined,
  isAdmin: boolean
): boolean => {
  if (!order || !isAdmin) return false;

  const method = (order.paymentMethod || '').trim().toUpperCase();
  const paymentStatus = (order.paymentStatus || '').trim().toLowerCase();
  const orderStatus = (order.status || '').trim().toLowerCase();

  return method === 'COD' && paymentStatus === 'unpaid' && orderStatus !== 'cancel';
};

export const canCustomerPayOrder = (
  order: Pick<PaymentStatusOrderShape, 'paymentMethod' | 'paymentStatus' | 'status'> | null | undefined
): boolean => {
  if (!order) return false;

  const orderStatus = (order.status || '').trim().toLowerCase();
  const paymentStatus = (order.paymentStatus || 'Unpaid').trim().toLowerCase();
  const method = (order.paymentMethod || '').trim().toUpperCase();

  if (orderStatus !== 'pending') return false;
  if (paymentStatus !== 'unpaid') return false;

  return method === 'QR' || method === 'BANK' || method === 'CASSO' || method === 'VNPAY';
};

export const extractApiErrorMessage = (error: unknown, fallback: string): string => {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    if (data?.message) return data.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
};

export interface ConfirmCodPaymentDeps<TOrder extends PaymentStatusOrderShape> {
  order: TOrder;
  isAdmin: boolean;
  inFlight: boolean;
  setInFlight: (loading: boolean) => void;
  confirmAction: (message: string) => boolean | Promise<boolean>;
  confirmCodApi: (orderId: number) => Promise<void>;
  reloadOrderApi: (orderId: number) => Promise<TOrder>;
  onSuccess: (reloadedOrder: TOrder) => void;
  onError: (message: string) => void;
}

export const executeConfirmCodPayment = async <TOrder extends PaymentStatusOrderShape>({
  order,
  isAdmin,
  inFlight,
  setInFlight,
  confirmAction,
  confirmCodApi,
  reloadOrderApi,
  onSuccess,
  onError,
}: ConfirmCodPaymentDeps<TOrder>): Promise<boolean> => {
  if (inFlight) return false;
  if (!canConfirmCodPayment(order, isAdmin)) return false;

  const confirmed = await confirmAction('Xác nhận đơn hàng này đã thu tiền COD?');
  if (!confirmed) return false;

  setInFlight(true);
  try {
    await confirmCodApi(order.id);
    const reloadedOrder = await reloadOrderApi(order.id);
    onSuccess(reloadedOrder);
    return true;
  } catch (error: unknown) {
    onError(extractApiErrorMessage(error, 'Không thể xác nhận thanh toán COD'));
    return false;
  } finally {
    setInFlight(false);
  }
};
