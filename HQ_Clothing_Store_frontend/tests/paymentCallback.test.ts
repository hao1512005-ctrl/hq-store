import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  verifyVnPayCallbackWithPolling,
  type CallbackVerificationResult,
} from '../src/utils/paymentCallback.ts';
import { canCustomerPayOrder } from '../src/utils/paymentStatus.ts';

test('1. VNPay redirect nhưng IPN chưa xử lý -> đang xác minh, rồi thành công khi IPN cập nhật Paid', async () => {
  const states: string[] = [];
  let calls = 0;

  const finalResult = await verifyVnPayCallbackWithPolling({
    vnpTxnRef: '42',
    vnpResponseCode: '00',
    maxAttempts: 3,
    pollIntervalMs: 1,
    waitMs: async () => {},
    fetchOrder: async (id) => {
      calls += 1;
      return calls === 1
        ? { id, orderCode: 'HQ42', paymentMethod: 'VNPay', paymentStatus: 'Unpaid', status: 'Pending' }
        : { id, orderCode: 'HQ42', paymentMethod: 'VNPay', paymentStatus: 'Paid', status: 'Success' };
    },
    onUpdate: (res: CallbackVerificationResult) => {
      states.push(res.state);
    },
  });

  assert.equal(calls, 2);
  assert.deepEqual(states, ['verifying', 'paid']);
  assert.equal(finalResult.state, 'paid');
});

test('2. Backend trả Paid -> hiển thị thành công (dựa vào backend, không dựa vào URL)', async () => {
  const updates: CallbackVerificationResult[] = [];
  const res = await verifyVnPayCallbackWithPolling({
    vnpTxnRef: '10',
    vnpResponseCode: '00',
    waitMs: async () => {},
    fetchOrder: async (id) => ({
      id,
      orderCode: 'HQ10',
      totalAmount: 250000,
      paymentMethod: 'VNPay',
      paymentStatus: 'Paid',
      status: 'Success',
    }),
    onUpdate: (r) => updates.push(r),
  });

  assert.equal(res.state, 'paid');
  assert.equal(updates.at(-1)?.state, 'paid');
});

test('3 & 10. Backend luôn trả Unpaid -> không báo thành công và polling dừng đúng sau maxAttempts', async () => {
  const states: string[] = [];
  let calls = 0;

  const res = await verifyVnPayCallbackWithPolling({
    vnpTxnRef: '15',
    vnpResponseCode: '00',
    maxAttempts: 4,
    pollIntervalMs: 10,
    waitMs: async () => {},
    fetchOrder: async (id) => {
      calls += 1;
      return { id, orderCode: 'HQ15', paymentMethod: 'VNPay', paymentStatus: 'Unpaid', status: 'Pending' };
    },
    onUpdate: (r) => states.push(r.state),
  });

  assert.equal(calls, 4);
  assert.equal(res.state, 'unpaid_timeout');
  assert.ok(!states.includes('paid'));
  assert.equal(states.at(-1), 'unpaid_timeout');
});

test('4. Backend trả NeedsReconciliation -> hiển thị chờ đối soát', async () => {
  const res = await verifyVnPayCallbackWithPolling({
    vnpTxnRef: '22',
    vnpResponseCode: '00',
    waitMs: async () => {},
    fetchOrder: async (id) => ({
      id,
      orderCode: 'HQ22',
      paymentMethod: 'VNPay',
      paymentStatus: 'NeedsReconciliation',
      status: 'Pending',
    }),
    onUpdate: () => {},
  });

  assert.equal(res.state, 'needs_reconciliation');
});

test('5. API GET trả 401 / 403 / 404 -> xử lý đúng trạng thái lỗi tương ứng', async () => {
  for (const [status, expected] of [
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'not_found'],
  ] as const) {
    const res = await verifyVnPayCallbackWithPolling({
      vnpTxnRef: '99',
      vnpResponseCode: '00',
      waitMs: async () => {},
      fetchOrder: async () => {
        throw { response: { status } };
      },
      onUpdate: () => {},
    });
    assert.equal(res.state, expected);
  }
});

test('6. PaymentCallback.tsx không còn gọi PUT Admin status hoặc sửa trạng thái đơn', () => {
  const source = readFileSync(resolve(import.meta.dirname, '../src/pages/PaymentCallback.tsx'), 'utf8');
  assert.equal(source.includes('axios.put'), false);
  assert.equal(/\/orders\/.*\/status/.test(source), false);
});

test('7, 8, 9. Điều kiện hiển thị nút thanh toán cho khách trên OrderHistory/OrderDetail', () => {
  // 7. COD không hiện nút thanh toán QR/VNPay
  assert.equal(
    canCustomerPayOrder({ paymentMethod: 'COD', paymentStatus: 'Unpaid', status: 'Pending' }),
    false
  );

  // 8. Đơn Paid không hiện nút thanh toán
  assert.equal(
    canCustomerPayOrder({ paymentMethod: 'QR', paymentStatus: 'Paid', status: 'Pending' }),
    false
  );
  assert.equal(
    canCustomerPayOrder({ paymentMethod: 'VNPay', paymentStatus: 'Paid', status: 'Success' }),
    false
  );

  // 9. Đơn NeedsReconciliation không hiện nút thanh toán
  assert.equal(
    canCustomerPayOrder({ paymentMethod: 'QR', paymentStatus: 'NeedsReconciliation', status: 'Pending' }),
    false
  );
  assert.equal(
    canCustomerPayOrder({ paymentMethod: 'VNPay', paymentStatus: 'NeedsReconciliation', status: 'Pending' }),
    false
  );

  // Đơn trực tuyến Pending + Unpaid -> hiển thị nút thanh toán
  assert.equal(
    canCustomerPayOrder({ paymentMethod: 'QR', paymentStatus: 'Unpaid', status: 'Pending' }),
    true
  );
  assert.equal(
    canCustomerPayOrder({ paymentMethod: 'VNPay', paymentStatus: 'Unpaid', status: 'Pending' }),
    true
  );
});
