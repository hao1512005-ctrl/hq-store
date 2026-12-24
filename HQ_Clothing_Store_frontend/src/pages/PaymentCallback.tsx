import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, CheckCircle, Clock, RefreshCw, XCircle } from "lucide-react";
import axios from "axios";
import { API_BASE } from "../services/api";
import {
  verifyVnPayCallbackWithPolling,
  type CallbackVerificationResult,
  type VerifiedOrderSnapshot,
} from "../utils/paymentCallback";

const PaymentCallback = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [retryCount, setRetryCount] = useState(0);
  const [result, setResult] = useState<CallbackVerificationResult>({
    state: "verifying",
    order: null,
    message: "Đang xác minh thanh toán từ hệ thống...",
  });

  const vnp_ResponseCode = searchParams.get("vnp_ResponseCode");
  const vnp_Amount = searchParams.get("vnp_Amount");
  const vnp_TxnRef = searchParams.get("vnp_TxnRef");

  const runVerification = useCallback(
    (isCancelled: () => boolean) => {
      verifyVnPayCallbackWithPolling({
        vnpTxnRef: vnp_TxnRef,
        vnpResponseCode: vnp_ResponseCode,
        isCancelled,
        fetchOrder: async (orderId) => {
          const response = await axios.get<VerifiedOrderSnapshot>(`${API_BASE}/orders/${orderId}`);
          return response.data;
        },
        onUpdate: (nextResult) => {
          if (nextResult.state === "paid") {
            sessionStorage.removeItem("selectedPromo");
            window.dispatchEvent(new Event("cartUpdated"));
          }
          setResult(nextResult);
        },
      });
    },
    [vnp_TxnRef, vnp_ResponseCode]
  );

  useEffect(() => {
    let cancelled = false;
    runVerification(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [runVerification, retryCount]);

  const handleRetry = () => {
    setResult((prev) => ({
      state: "verifying",
      order: prev.order,
      message: "Đang kiểm tra lại trạng thái thanh toán...",
    }));
    setRetryCount((c) => c + 1);
  };

  if (result.state === "verifying") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F5F5F5] px-4 text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-black mb-4" />
        <h2 className="text-lg font-bold uppercase tracking-wide mb-2">Đang xác minh thanh toán</h2>
        <p className="text-sm text-gray-500 max-w-md">{result.message}</p>
      </div>
    );
  }

  const displayAmount = result.order?.totalAmount ?? (vnp_Amount ? Number(vnp_Amount) / 100 : null);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F5F5] px-4">
      <div className="bg-white p-10 rounded-xl shadow-sm max-w-md w-full text-center">
        {result.state === "paid" ? (
          <>
            <CheckCircle className="w-20 h-20 text-green-500 mx-auto mb-6" />
            <h1 className="text-2xl font-black uppercase mb-2">Thanh toán thành công</h1>
            <p className="text-gray-500 mb-4">{result.message}</p>
            {result.order?.orderCode && (
              <p className="text-sm text-gray-700 mb-2">
                Mã đơn hàng: <span className="font-bold">{result.order.orderCode}</span>
              </p>
            )}
            {displayAmount !== null && displayAmount > 0 && (
              <p className="font-bold text-lg mb-6">Số tiền: {displayAmount.toLocaleString("vi-VN")}đ</p>
            )}
          </>
        ) : result.state === "needs_reconciliation" ? (
          <>
            <AlertTriangle className="w-20 h-20 text-amber-500 mx-auto mb-6" />
            <h1 className="text-2xl font-black uppercase mb-2">Chờ đối soát thanh toán</h1>
            <p className="text-gray-500 mb-6">{result.message}</p>
          </>
        ) : result.state === "unpaid_timeout" || result.state === "network_error" ? (
          <>
            <Clock className="w-20 h-20 text-amber-500 mx-auto mb-6" />
            <h1 className="text-2xl font-black uppercase mb-2">
              {result.state === "unpaid_timeout" ? "Chờ xác nhận thanh toán" : "Lỗi kết nối"}
            </h1>
            <p className="text-gray-500 mb-6">{result.message}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="w-full mb-3 flex items-center justify-center gap-2 bg-teal-600 text-white font-bold uppercase tracking-[0.15em] py-3.5 rounded-xl hover:bg-teal-700 transition-colors"
            >
              <RefreshCw size={16} />
              Kiểm tra lại
            </button>
          </>
        ) : (
          <>
            <XCircle className="w-20 h-20 text-red-500 mx-auto mb-6" />
            <h1 className="text-2xl font-black uppercase mb-2">
              {result.state === "unauthorized" ? "Yêu cầu đăng nhập" : "Thanh toán chưa hoàn tất"}
            </h1>
            <p className="text-gray-500 mb-6">{result.message}</p>
            {result.state === "unauthorized" && (
              <button
                type="button"
                onClick={() => navigate("/auth")}
                className="w-full mb-3 bg-teal-600 text-white font-bold uppercase tracking-[0.15em] py-3.5 rounded-xl hover:bg-teal-700 transition-colors"
              >
                Đăng nhập ngay
              </button>
            )}
          </>
        )}

        <div className="space-y-3">
          <button
            type="button"
            onClick={() => navigate("/orders-history")}
            className="w-full bg-gray-100 text-gray-900 font-bold uppercase tracking-[0.15em] py-3.5 rounded-xl hover:bg-gray-200 transition-colors"
          >
            Xem lịch sử đơn hàng
          </button>
          <button
            type="button"
            onClick={() => navigate("/home")}
            className="w-full bg-black text-white uppercase tracking-[0.2em] py-4 rounded-xl hover:bg-gray-900 transition-colors"
          >
            Quay về Trang chủ
          </button>
        </div>
      </div>
    </div>
  );
};

export default PaymentCallback;
