import axios from 'axios';

export type CallbackVerificationState =
  | 'verifying'
  | 'paid'
  | 'unpaid_timeout'
  | 'failed'
  | 'needs_reconciliation'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'invalid_params'
  | 'network_error';

export interface VerifiedOrderSnapshot {
  id: number;
  orderCode?: string;
  totalAmount?: number;
  status?: string;
  paymentMethod?: string;
  paymentStatus?: string;
}

export interface CallbackVerificationResult {
  state: CallbackVerificationState;
  order: VerifiedOrderSnapshot | null;
  message: string;
}

export const DEFAULT_MAX_POLL_ATTEMPTS = 5;
export const DEFAULT_POLL_INTERVAL_MS = 2000;

export const parseVnPayOrderId = (vnpTxnRef: string | null): number | null => {
  if (!vnpTxnRef || !/^\d+$/.test(vnpTxnRef.trim())) {
    return null;
  }
  const parsed = Number(vnpTxnRef.trim());
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
};

export const mapHttpStatusToErrorState = (statusCode?: number): CallbackVerificationState => {
  switch (statusCode) {
    case 401:
      return 'unauthorized';
    case 403:
      return 'forbidden';
    case 404:
      return 'not_found';
    default:
      return 'network_error';
  }
};

export const extractHttpStatus = (error: unknown): number | undefined => {
  if (axios.isAxiosError(error)) {
    return error.response?.status;
  }
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = (error as { response?: { status?: number } }).response;
    return response?.status;
  }
  return undefined;
};

export const evaluateOrderPaymentSnapshot = (
  order: VerifiedOrderSnapshot,
  vnpResponseCode: string | null
): CallbackVerificationResult => {
  const paymentStatus = (order.paymentStatus || 'Unpaid').trim().toLowerCase();

  if (paymentStatus === 'paid') {
    return {
      state: 'paid',
      order,
      message: 'Thanh toán đã được hệ thống xác nhận thành công.',
    };
  }

  if (paymentStatus === 'needsreconciliation') {
    return {
      state: 'needs_reconciliation',
      order,
      message: 'Giao dịch đang chờ đối soát thanh toán. Vui lòng liên hệ bộ phận hỗ trợ.',
    };
  }

  if (vnpResponseCode && vnpResponseCode !== '00') {
    return {
      state: 'failed',
      order,
      message: 'Giao dịch chưa hoàn tất hoặc đã bị hủy tại cổng thanh toán VNPay.',
    };
  }

  return {
    state: 'verifying',
    order,
    message: 'Đang xác minh thanh toán từ hệ thống...',
  };
};

export interface VerifyVnPayCallbackOptions {
  vnpTxnRef: string | null;
  vnpResponseCode: string | null;
  fetchOrder: (orderId: number) => Promise<VerifiedOrderSnapshot>;
  onUpdate: (result: CallbackVerificationResult) => void;
  isCancelled?: () => boolean;
  waitMs?: (ms: number) => Promise<void>;
  maxAttempts?: number;
  pollIntervalMs?: number;
}

const defaultWait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export const verifyVnPayCallbackWithPolling = async ({
  vnpTxnRef,
  vnpResponseCode,
  fetchOrder,
  onUpdate,
  isCancelled = () => false,
  waitMs = defaultWait,
  maxAttempts = DEFAULT_MAX_POLL_ATTEMPTS,
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
}: VerifyVnPayCallbackOptions): Promise<CallbackVerificationResult> => {
  const orderId = parseVnPayOrderId(vnpTxnRef);
  if (!orderId) {
    const invalidResult: CallbackVerificationResult = {
      state: 'invalid_params',
      order: null,
      message: 'Thông tin mã đơn hàng trả về từ VNPay không hợp lệ.',
    };
    if (!isCancelled()) onUpdate(invalidResult);
    return invalidResult;
  }

  const totalAttempts = Math.max(1, maxAttempts);
  let lastOrder: VerifiedOrderSnapshot | null = null;

  for (let attempt = 1; attempt <= totalAttempts; attempt += 1) {
    if (isCancelled()) {
      return { state: 'verifying', order: lastOrder, message: 'Đã hủy kiểm tra.' };
    }

    try {
      const order = await fetchOrder(orderId);
      lastOrder = order;
      const evaluated = evaluateOrderPaymentSnapshot(order, vnpResponseCode);

      if (evaluated.state !== 'verifying') {
        if (!isCancelled()) onUpdate(evaluated);
        return evaluated;
      }

      if (!isCancelled()) {
        onUpdate(evaluated);
      }

      if (attempt < totalAttempts) {
        await waitMs(pollIntervalMs);
      }
    } catch (error: unknown) {
      const statusCode = extractHttpStatus(error);
      const errorState = mapHttpStatusToErrorState(statusCode);
      const errorMessages: Record<CallbackVerificationState, string> = {
        unauthorized: 'Vui lòng đăng nhập để kiểm tra kết quả thanh toán đơn hàng.',
        forbidden: 'Bạn không có quyền truy cập thông tin đơn hàng này.',
        not_found: 'Không tìm thấy đơn hàng trong hệ thống.',
        network_error: 'Không thể kết nối máy chủ để xác minh thanh toán. Vui lòng thử lại.',
        verifying: '',
        paid: '',
        unpaid_timeout: '',
        failed: '',
        needs_reconciliation: '',
        invalid_params: '',
      };

      const errResult: CallbackVerificationResult = {
        state: errorState,
        order: lastOrder,
        message: errorMessages[errorState],
      };
      if (!isCancelled()) onUpdate(errResult);
      return errResult;
    }
  }

  const timeoutResult: CallbackVerificationResult = {
    state: 'unpaid_timeout',
    order: lastOrder,
    message:
      'Đơn hàng đang chờ xác nhận thanh toán từ VNPay (IPN chưa hoàn tất). Vui lòng thử kiểm tra lại hoặc xem trong Lịch sử đơn hàng.',
  };
  if (!isCancelled()) onUpdate(timeoutResult);
  return timeoutResult;
};
