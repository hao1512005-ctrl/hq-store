import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";

const REDIRECT_SECONDS = 3;

const Logout = () => {
  const navigate = useNavigate();
  const [secondsLeft, setSecondsLeft] = useState(REDIRECT_SECONDS);

  useEffect(() => {
    sessionStorage.clear();
    for (const key of ["auth", "token", "user", "userId"]) {
      localStorage.removeItem(key);
    }

    const countdownInterval = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    const redirectTimer = window.setTimeout(() => {
      navigate("/home", { replace: true });
      window.location.reload();
    }, REDIRECT_SECONDS * 1000);

    return () => {
      window.clearInterval(countdownInterval);
      window.clearTimeout(redirectTimer);
    };
  }, [navigate]);

  const handleGoHome = () => {
    navigate("/home", { replace: true });
    window.location.reload();
  };

  const handleLoginAgain = () => {
    navigate("/auth", { replace: true });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6] px-4 py-10 text-[#141414]">
      <div className="w-full max-w-[400px] overflow-hidden rounded-2xl border border-[#EAE8E3] bg-[#FFFFFF] shadow-[0_12px_36px_-14px_rgba(20,20,20,0.08)]">
        {/* Top Brand Bar */}
        <div className="border-b border-[#EAE8E3] px-8 py-4 text-center">
          <span className="text-lg font-extrabold tracking-[0.06em] text-[#141414]">
            H&amp;Q
          </span>
        </div>

        {/* Main Content */}
        <div className="px-8 py-9 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F5F2EC] text-[#141414]">
            <LogOut className="h-6 w-6 stroke-[1.75]" />
          </div>

          <h1 className="mt-5 text-[22px] font-bold tracking-tight text-[#141414]">
            Đăng xuất thành công
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-neutral-500">
            Cảm ơn bạn đã mua sắm. Hẹn gặp lại bạn tại{" "}
            <span className="font-medium text-neutral-700">H&amp;Q Store.</span>
          </p>

          {/* Progress Bar + Countdown */}
          <div className="mt-6 space-y-2">
            <div className="h-[2px] w-full overflow-hidden rounded-full bg-[#EAE8E3]">
              <div className="animate-logout-progress h-full bg-[#141414]" />
            </div>
            <p className="text-xs text-neutral-500">
              Đang chuyển hướng về trang chủ trong{" "}
              <span className="font-semibold text-[#141414]">
                {secondsLeft}s
              </span>
              ...
            </p>
          </div>

          {/* Action Buttons */}
          <div className="mt-7 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={handleGoHome}
              className="w-full cursor-pointer rounded-full bg-[#141414] px-6 py-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-white transition hover:bg-black sm:w-auto"
            >
              VỀ TRANG CHỦ
            </button>
            <button
              type="button"
              onClick={handleLoginAgain}
              className="w-full cursor-pointer rounded-full border border-[#EAE8E3] bg-[#FFFFFF] px-6 py-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#141414] transition hover:border-[#141414] sm:w-auto"
            >
              ĐĂNG NHẬP LẠI
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Logout;
