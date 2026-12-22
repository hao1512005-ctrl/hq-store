import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canConfirmCodPayment,
  executeConfirmCodPayment,
  getPaymentStatusMeta,
  type PaymentStatusOrderShape,
} from '../src/utils/paymentStatus.ts';

test('1. Hiển thị đúng ba trạng thái thanh toán (không suy ra từ Order.Status)', () => {
  const unpaid = getPaymentStatusMeta('Unpaid');
  assert.equal(unpaid.label, 'Chưa thanh toán');

  const paid = getPaymentStatusMeta('Paid');
  assert.equal(paid.label, 'Đã thanh toán');

  const recon = getPaymentStatusMeta('NeedsReconciliation');
  assert.equal(recon.label, 'Chờ đối soát');
});

test('2. COD Unpaid (không Cancel) hiển thị nút xác nhận cho Admin và ẩn với non-Admin', () => {
  const order = { paymentMethod: 'COD', paymentStatus: 'Unpaid', status: 'Pending' };
  assert.equal(canConfirmCodPayment(order, true), true);
  assert.equal(canConfirmCodPayment({ ...order, status: 'Success' }, true), true);
  assert.equal(canConfirmCodPayment(order, false), false);
});

test('3. QR và VNPay không hiển thị nút xác nhận COD', () => {
  assert.equal(
    canConfirmCodPayment({ paymentMethod: 'QR', paymentStatus: 'Unpaid', status: 'Pending' }, true),
    false
  );
  assert.equal(
    canConfirmCodPayment({ paymentMethod: 'VNPay', paymentStatus: 'Unpaid', status: 'Pending' }, true),
    false
  );
});

test('4. NeedsReconciliation không hiển thị nút xác nhận COD', () => {
  assert.equal(
    canConfirmCodPayment(
      { paymentMethod: 'COD', paymentStatus: 'NeedsReconciliation', status: 'Pending' },
      true
    ),
    false
  );
});

test('5. Đơn Cancel không hiển thị nút xác nhận COD', () => {
  assert.equal(
    canConfirmCodPayment({ paymentMethod: 'COD', paymentStatus: 'Unpaid', status: 'Cancel' }, true),
    false
  );
});

test('6. API thành công thì tải lại và cập nhật dữ liệu thành Paid', async () => {
  const initialOrder: PaymentStatusOrderShape = {
    id: 101,
    paymentMethod: 'COD',
    paymentStatus: 'Unpaid',
    status: 'Success',
  };

  let currentOrder = initialOrder;
  let inFlight = false;
  let apiCalls = 0;
  let reloadCalls = 0;
  let errorMsg = '';

  const ok = await executeConfirmCodPayment({
    order: initialOrder,
    isAdmin: true,
    inFlight,
    setInFlight: (v) => {
      inFlight = v;
    },
    confirmAction: () => true,
    confirmCodApi: async () => {
      apiCalls += 1;
    },
    reloadOrderApi: async (id) => {
      reloadCalls += 1;
      return { id, paymentMethod: 'COD', paymentStatus: 'Paid', status: 'Success' };
    },
    onSuccess: (reloaded) => {
      currentOrder = reloaded;
    },
    onError: (msg) => {
      errorMsg = msg;
    },
  });

  assert.equal(ok, true);
  assert.equal(apiCalls, 1);
  assert.equal(reloadCalls, 1);
  assert.equal(currentOrder.paymentStatus, 'Paid');
  assert.equal(errorMsg, '');
  assert.equal(inFlight, false);
});

test('7. API thất bại (409) thì không hiển thị Paid giả và hiển thị lỗi backend', async () => {
  const initialOrder: PaymentStatusOrderShape = {
    id: 102,
    paymentMethod: 'COD',
    paymentStatus: 'Unpaid',
    status: 'Success',
  };

  let currentOrder = initialOrder;
  let inFlight = false;
  let errorMsg = '';

  const ok = await executeConfirmCodPayment({
    order: initialOrder,
    isAdmin: true,
    inFlight,
    setInFlight: (v) => {
      inFlight = v;
    },
    confirmAction: () => true,
    confirmCodApi: async () => {
      const err = Object.assign(new Error('Request failed'), {
        isAxiosError: true,
        response: { status: 409, data: { message: 'Đơn hàng đang cần đối soát (NeedsReconciliation).' } },
      });
      throw err;
    },
    reloadOrderApi: async () => {
      throw new Error('Should not reload on failure');
    },
    onSuccess: (reloaded) => {
      currentOrder = reloaded;
    },
    onError: (msg) => {
      errorMsg = msg;
    },
  });

  assert.equal(ok, false);
  assert.equal(currentOrder.paymentStatus, 'Unpaid');
  assert.equal(errorMsg, 'Đơn hàng đang cần đối soát (NeedsReconciliation).');
  assert.equal(inFlight, false);
});

test('8. Chặn gửi nhiều request khi đang loading (inFlight = true)', async () => {
  const initialOrder: PaymentStatusOrderShape = {
    id: 103,
    paymentMethod: 'COD',
    paymentStatus: 'Unpaid',
    status: 'Pending',
  };

  let apiCalls = 0;

  const ok = await executeConfirmCodPayment({
    order: initialOrder,
    isAdmin: true,
    inFlight: true,
    setInFlight: () => {},
    confirmAction: () => true,
    confirmCodApi: async () => {
      apiCalls += 1;
    },
    reloadOrderApi: async () => initialOrder,
    onSuccess: () => {},
    onError: () => {},
  });

  assert.equal(ok, false);
  assert.equal(apiCalls, 0);
});
