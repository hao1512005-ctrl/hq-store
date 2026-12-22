import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useAuth, useProducts } from '../services/hooks';
import { GoogleLogin, type CredentialResponse } from '@react-oauth/google';
import { FaEye, FaEyeSlash } from "react-icons/fa6";
import axios from 'axios';
import { API_BASE } from '../services/api';

const getErrorMessage = (err: unknown, fallback: string): string => {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string } | undefined;
    return data?.message || err.message || fallback;
  }
  if (err instanceof Error) {
    return err.message || fallback;
  }
  return fallback;
};

const AuthForm = () => {
  const [isRightPanelActive, setIsRightPanelActive] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [failedImageIds, setFailedImageIds] = useState<number[]>([]);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  const [forgotStep, setForgotStep] = useState<0 | 1 | 2 | 3>(0);
  const [forgotEmail, setForgotEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [isSendingOtp, setIsSendingOtp] = useState(false);


  const [registerStep, setRegisterStep] = useState<0 | 1>(0);
  const [registerData, setRegisterData] = useState<{ fullName: string; email: string; password: string } | null>(null);
  const [registerOtp, setRegisterOtp] = useState('');
  const [registerCooldown, setRegisterCooldown] = useState(0);

  const { login, loginWithGoogle, loading } = useAuth();
  const { products } = useProducts();
  const navigate = useNavigate();
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  const showcaseProducts = useMemo(
    () =>
      products.filter(
        (product) =>
          Boolean(product.imageUrl?.trim()) && !failedImageIds.includes(product.id)
      ),
    [products, failedImageIds]
  );

  const currentSlideIndex =
    showcaseProducts.length > 0 ? activeSlideIndex % showcaseProducts.length : 0;
  const activeShowcaseProduct = showcaseProducts[currentSlideIndex];

  useEffect(() => {
    if (showcaseProducts.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveSlideIndex((prev) => (prev + 1) % showcaseProducts.length);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [showcaseProducts.length]);

  const handleShowcaseImageError = (productId: number) => {
    setFailedImageIds((prev) => (prev.includes(productId) ? prev : [...prev, productId]));
  };

  useEffect(() => {
    const savedAuth = sessionStorage.getItem("auth");
    if (savedAuth) {
      try {
        const parsed = JSON.parse(savedAuth);
        if (parsed.user?.role?.toLowerCase() === 'admin') {
          navigate("/admin");
        } else {
          navigate("/home");
        }
      } catch {
        navigate("/home");
      }
    }
  }, [navigate]);

  useEffect(() => {
    if (cooldown > 0) {
      const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [cooldown]);

  useEffect(() => {
    if (registerCooldown > 0) {
      const timer = setTimeout(() => setRegisterCooldown(registerCooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [registerCooldown]);

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!forgotEmail) return toast.error("Vui lòng nhập email!");
    if (isSendingOtp) return;
    setIsSendingOtp(true);
    try {
      await axios.post(`${API_BASE}/auth/forgot-password`, { email: forgotEmail });
      toast.success("Mã OTP đã được gửi đến email của bạn!");
      setForgotStep(2);
      setCooldown(60);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Lỗi gửi OTP hoặc email không tồn tại!"));
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await axios.post(`${API_BASE}/auth/verify-otp`, { email: forgotEmail, otp });
      toast.success("Xác thực OTP thành công!");
      setForgotStep(3);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "OTP không hợp lệ hoặc đã hết hạn!"));
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) return toast.error("Mật khẩu phải có ít nhất 6 ký tự!");
    try {
      await axios.post(`${API_BASE}/auth/reset-password`, { email: forgotEmail, otp, newPassword });
      toast.success("Cập nhật mật khẩu thành công! Vui lòng đăng nhập lại.");
      setForgotStep(0);
      setForgotEmail("");
      setOtp("");
      setNewPassword("");
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Lỗi cập nhật mật khẩu!"));
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const email = formData.get("email") as string;
    const password = formData.get("password") as string;
    try {
      const data = await login(email, password);
      const userRole = data.user?.role || "Customer";
      sessionStorage.setItem("auth", JSON.stringify(data));
      sessionStorage.setItem("userId", String(data.user?.id || data.user?.Id));

      if (userRole.toLowerCase() === 'admin') {
        toast.success("Chào mừng Admin trở lại!");
        navigate("/admin");
      } else {
        toast.success("Chào mừng bạn trở lại!");
        navigate("/home");
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Đăng nhập thất bại"));
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const password = formData.get("password") as string;
    const confirmPassword = formData.get("confirmPassword") as string;

    if (password !== confirmPassword) {
      return toast.error("Mật khẩu không khớp!");
    }

    const data = {
      fullName: `${formData.get("name")} ${formData.get("lastname")}`,
      email: formData.get("email") as string,
      password: password,
    };

    if (isSendingOtp) return;
    setIsSendingOtp(true);
    try {
      await axios.post(`${API_BASE}/auth/send-register-otp`, data);
      setRegisterData(data);
      setRegisterStep(1);
      setRegisterCooldown(60);
      toast.success("Mã OTP đã được gửi đến email của bạn!");
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Lỗi gửi OTP!"));
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerifyRegisterOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registerData) return;
    try {
      await axios.post(`${API_BASE}/auth/verify-register-otp`, { email: registerData.email, otp: registerOtp });
      toast.success("Đăng ký thành công! Hãy đăng nhập nhé.");
      setIsRightPanelActive(false);
      setRegisterStep(0);
      setRegisterData(null);
      setRegisterOtp('');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "OTP không hợp lệ hoặc đã hết hạn!"));
    }
  };

  const handleResendRegisterOtp = async () => {
    if (!registerData || isSendingOtp) return;
    setIsSendingOtp(true);
    try {
      await axios.post(`${API_BASE}/auth/send-register-otp`, registerData);
      setRegisterCooldown(60);
      toast.success("Mã OTP đã được gửi lại!");
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Lỗi gửi OTP!"));
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleGoogleSuccess = async (credentialResponse: CredentialResponse) => {
    try {
      const idToken = credentialResponse.credential;
      if (!idToken) {
        toast.error("Google không trả về thông tin xác thực.");
        return;
      }

      const data = await loginWithGoogle(idToken);
      sessionStorage.setItem("auth", JSON.stringify(data));
      sessionStorage.setItem("userId", String(data.user?.id || data.user?.Id));
      try {
        const userId = data.user?.id || data.user?.Id;
        if (userId) {
          const res = await axios.get(`${API_BASE}/wishlist/${userId}`);
          sessionStorage.setItem("wishlistVariantIds", JSON.stringify(res.data));
        }
      } catch (err) {
        console.error("Lỗi lấy danh sách yêu thích:", err);
      }
      toast.success(`Chào mừng ${data.user.full_name} trở lại!`);
      const userRole = data.user?.role || "Customer";
      if (userRole.toLowerCase() === 'admin') {
        navigate("/admin");
      } else {
        navigate("/home");
      }
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Lỗi xác thực Google"));
    }
  };

  return (
        <div className="relative min-h-screen w-full flex justify-center items-center overflow-x-hidden font-sans bg-linear-to-br from-[#F4F5F7] via-[#F8F9FA] to-[#ECEEF2] px-4 py-6 sm:px-6">
          <div className="relative overflow-hidden w-full max-w-[960px] min-h-[600px] md:min-h-[640px] bg-white shadow-[0_24px_60px_rgba(15,23,42,0.12)] rounded-[24px] z-10 transition-all duration-600 ease-in-out border border-gray-100">

            {/* --- FORM ĐĂNG KÝ --- */}
              <div
                className={`absolute top-0 h-full transition-all duration-600 ease-in-out left-0 w-full md:w-1/2 z-1 overflow-y-auto scrollbar-hide
          ${isRightPanelActive ? 'translate-x-0 md:translate-x-full opacity-100 z-5 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
              >
                {registerStep === 0 ? (
                        <form onSubmit={handleRegisterSubmit} className="bg-white flex flex-col justify-center min-h-full px-6 sm:px-10 md:px-12 py-8">
                          <div className="text-center mb-5">
                            <h1 className="text-2xl sm:text-[28px] font-bold text-[#111827] tracking-tight">Tạo tài khoản mới</h1>
                            <p className="text-gray-500 mt-1 text-sm">Vui lòng điền thông tin bên dưới</p>
                          </div>

                          <div className="grid grid-cols-2 gap-3 w-full mb-3.5">
                            <div>
                              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Họ</label>
                              <input
                                name="lastname"
                                type="text"
                                placeholder="Họ của bạn"
                                required
                                className="border border-gray-200 bg-white px-3.5 py-2.5 w-full rounded-xl text-sm text-gray-900 placeholder:text-gray-400 outline-none focus:border-black focus:ring-1 focus:ring-black transition-all"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Tên</label>
                              <input
                                name="name"
                                type="text"
                                placeholder="Tên của bạn"
                                required
                                className="border border-gray-200 bg-white px-3.5 py-2.5 w-full rounded-xl text-sm text-gray-900 placeholder:text-gray-400 outline-none focus:border-black focus:ring-1 focus:ring-black transition-all"
                              />
                            </div>
                          </div>

                          <div className="w-full mb-3.5">
                            <label className="block text-xs font-semibold text-gray-700 mb-1.5">Email</label>
                            <input
                              name="email"
                              type="email"
                              placeholder="Địa chỉ email của bạn"
                              required
                              className="border border-gray-200 bg-white px-3.5 py-2.5 w-full rounded-xl text-sm text-gray-900 placeholder:text-gray-400 outline-none focus:border-black focus:ring-1 focus:ring-black transition-all"
                            />
                          </div>

                          <div className="w-full mb-3.5">
                            <label className="block text-xs font-semibold text-gray-700 mb-1.5">Mật khẩu</label>
                            <div className="relative">
                              <input
                                name="password"
                                type={showPassword ? "text" : "password"}
                                placeholder="Nhập mật khẩu"
                                required
                                className="border border-gray-200 bg-white px-3.5 py-2.5 pr-10 w-full rounded-xl text-sm text-gray-900 placeholder:text-gray-400 outline-none focus:border-black focus:ring-1 focus:ring-black transition-all"
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                              >
                                {showPassword ? <FaEyeSlash size={16} /> : <FaEye size={16} />}
                              </button>
                            </div>
                          </div>

                          <div className="w-full mb-4">
                            <label className="block text-xs font-semibold text-gray-700 mb-1.5">Xác nhận mật khẩu</label>
                            <div className="relative">
                              <input
                                name="confirmPassword"
                                type={showConfirmPassword ? "text" : "password"}
                                placeholder="Xác nhận lại mật khẩu"
                                required
                                className="border border-gray-200 bg-white px-3.5 py-2.5 pr-10 w-full rounded-xl text-sm text-gray-900 placeholder:text-gray-400 outline-none focus:border-black focus:ring-1 focus:ring-black transition-all"
                              />
                              <button
                                type="button"
                                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                aria-label={showConfirmPassword ? "Ẩn mật khẩu xác nhận" : "Hiện mật khẩu xác nhận"}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                              >
                                {showConfirmPassword ? <FaEyeSlash size={16} /> : <FaEye size={16} />}
                              </button>
                            </div>
                          </div>

                          <label className="flex items-center gap-2.5 text-xs text-gray-600 mb-5 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              defaultChecked
                              className="w-4 h-4 rounded border-gray-300 accent-black cursor-pointer shrink-0"
                            />
                            <span>Tôi đồng ý với Điều khoản dịch vụ &amp; Chính sách bảo mật</span>
                          </label>

                          <button
                            type="submit"
                            disabled={loading || isSendingOtp}
                            className="w-full rounded-xl bg-[#141414] hover:bg-black text-white text-xs font-bold py-3.5 uppercase tracking-widest active:scale-[0.99] transition-all disabled:bg-gray-400 cursor-pointer shadow-xs"
                          >
                            {loading || isSendingOtp ? "Đang xử lý..." : "Đăng ký ngay"}
                          </button>

                      <div className="flex items-center gap-3 my-4">
                        <span className="flex-1 h-px bg-gray-200"></span>
                        <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Hoặc</span>
                        <span className="flex-1 h-px bg-gray-200"></span>
                      </div>

                      <div className="w-full flex justify-center">
                        {googleClientId ? (
                          <GoogleLogin onSuccess={handleGoogleSuccess} onError={() => toast.error("Google Auth Fail")} theme="outline" text="signup_with" useOneTap={false} type="standard" />
                        ) : (
                          <p className="text-sm text-gray-500">Đăng nhập Google hiện chưa được cấu hình.</p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setIsRightPanelActive(false)}
                        className="mt-4 text-sm font-semibold text-gray-600 hover:text-black hover:underline md:hidden cursor-pointer"
                      >
                        Đã có tài khoản? Đăng nhập
                      </button>
                  </form>
                ) : (
            <form onSubmit={handleVerifyRegisterOtp} className="bg-white flex items-center justify-center flex-col min-h-full px-6 sm:px-10 md:px-12 text-center py-10">
              <div className="bg-[#141414] w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold mx-auto mb-4 italic tracking-tight shadow-sm">
                H&amp;Q
              </div>
              <h1 className="text-2xl sm:text-[28px] font-bold text-[#111827] mb-2">Xác thực Email</h1>
              <p className="text-gray-500 mb-6 text-sm">Nhập mã OTP đã được gửi đến {registerData?.email}</p>

              <input
                type="text"
                placeholder="Nhập mã OTP (6 số)"
                value={registerOtp}
                onChange={e => setRegisterOtp(e.target.value)}
                required
                className="border border-gray-200 p-3.5 mb-6 w-full rounded-xl outline-none focus:border-black focus:ring-1 focus:ring-black text-center text-xl tracking-widest font-bold"
                maxLength={6}
              />

              <button
                type="submit"
                className="w-full rounded-xl bg-[#141414] hover:bg-black text-white text-xs font-bold py-3.5 uppercase tracking-widest active:scale-[0.99] transition-all mb-3 cursor-pointer"
              >
                Xác nhận OTP
              </button>
              <button
                type="button"
                onClick={handleResendRegisterOtp}
                disabled={registerCooldown > 0 || isSendingOtp}
                className="w-full text-sm font-semibold text-gray-500 hover:text-black transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isSendingOtp ? "Đang gửi..." : (registerCooldown > 0 ? `Gửi lại mã (${registerCooldown}s)` : "Gửi lại mã OTP")}
              </button>
              <button
                type="button"
                onClick={() => setRegisterStep(0)}
                className="mt-4 text-sm font-semibold text-gray-500 hover:text-black hover:underline cursor-pointer"
              >
                Quay lại
              </button>
            </form>
                )}
              </div>

              {/* --- FORM ĐĂNG NHẬP --- */}
                      <div
                        className={`absolute top-0 h-full transition-all duration-600 ease-in-out left-0 w-full md:w-1/2 z-2 overflow-y-auto scrollbar-hide
          ${isRightPanelActive ? 'opacity-0 md:opacity-100 -translate-x-full md:translate-x-full pointer-events-none md:pointer-events-auto' : 'opacity-100 translate-x-0 pointer-events-auto z-5'}`}
                      >
                        {forgotStep === 0 ? (
            <form onSubmit={handleLoginSubmit} className="bg-white flex flex-col justify-center min-h-full px-6 sm:px-10 md:px-12 py-8">
              <div className="mb-6 text-center w-full">
                <div className="bg-[#141414] w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold mx-auto mb-4 italic tracking-tight shadow-sm text-base">
                  H&amp;Q
                </div>
                <h1 className="text-2xl sm:text-[28px] font-bold text-[#111827] tracking-tight">Chào mừng trở lại!</h1>
                <p className="text-gray-500 text-sm mt-1">Vui lòng nhập thông tin chi tiết của bạn</p>
              </div>

              <div className="w-full mb-4">
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Email</label>
                <input
                  name="email"
                  type="email"
                  placeholder="Địa chỉ email của bạn"
                  required
                  className="border border-gray-200 bg-white px-3.5 py-2.5 w-full rounded-xl text-sm text-gray-900 placeholder:text-gray-400 outline-none focus:border-black focus:ring-1 focus:ring-black transition-all"
                />
              </div>

              <div className="w-full mb-4">
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Mật khẩu</label>
                <div className="relative">
                  <input
                    name="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Nhập mật khẩu"
                    required
                    className="border border-gray-200 bg-white px-3.5 py-2.5 pr-10 w-full rounded-xl text-sm text-gray-900 placeholder:text-gray-400 outline-none focus:border-black focus:ring-1 focus:ring-black transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                  >
                    {showPassword ? <FaEyeSlash size={16} /> : <FaEye size={16} />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between w-full mb-6 text-xs sm:text-sm">
                <label className="flex items-center gap-2 text-gray-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="w-4 h-4 rounded border-gray-300 accent-black cursor-pointer"
                  />
                  <span>Ghi nhớ đăng nhập</span>
                </label>
                <button
                  type="button"
                  onClick={() => setForgotStep(1)}
                  className="font-semibold text-gray-800 hover:text-black hover:underline cursor-pointer"
                >
                  Quên mật khẩu?
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#141414] hover:bg-black text-white text-xs font-bold py-3.5 uppercase tracking-widest active:scale-[0.99] transition-all disabled:bg-gray-400 cursor-pointer shadow-xs"
              >
                {loading ? "Đang xác thực..." : "Đăng Nhập"}
              </button>

                          <div className="flex items-center gap-3 my-4">
                            <span className="flex-1 h-px bg-gray-200"></span>
                            <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Hoặc</span>
                            <span className="flex-1 h-px bg-gray-200"></span>
                          </div>

                          <div className="w-full flex justify-center">
                            {googleClientId ? (
                              <GoogleLogin onSuccess={handleGoogleSuccess} onError={() => toast.error("Google Auth Fail")} theme="outline" text="signup_with" useOneTap={false} type="standard" />
                            ) : (
                              <p className="text-sm text-gray-500">Đăng nhập Google hiện chưa được cấu hình.</p>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => setIsRightPanelActive(true)}
                            className="mt-4 text-sm font-semibold text-gray-600 hover:text-black hover:underline md:hidden cursor-pointer"
                          >
                            Chưa có tài khoản? Đăng ký
                          </button>
                        </form>
                        ) : (
                        <div className="bg-white flex items-center justify-center flex-col min-h-full px-6 sm:px-10 md:px-12 py-10">
                          <div className="mb-6 text-center w-full">
                            <div className="bg-[#141414] w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold mx-auto mb-4 italic tracking-tight shadow-sm text-base">
                              H&amp;Q
                            </div>
                            <h1 className="text-2xl sm:text-[26px] font-bold text-[#111827]">Quên Mật Khẩu</h1>
                            <p className="text-gray-500 text-sm mt-1">
                              {forgotStep === 1 && "Nhập email để nhận mã OTP"}
                              {forgotStep === 2 && "Nhập mã OTP đã được gửi đến email"}
                              {forgotStep === 3 && "Nhập mật khẩu mới của bạn"}
                            </p>
                        </div>

                            {forgotStep === 1 && (
                              <form onSubmit={handleSendOtp} className="w-full">
                                <div className="w-full mb-4">
                                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">Email</label>
                                  <input
                                    type="email"
                                    placeholder="Địa chỉ email của bạn"
                                    value={forgotEmail}
                                    onChange={e => setForgotEmail(e.target.value)}
                                    required
                                    className="border border-gray-200 px-3.5 py-2.5 w-full rounded-xl text-sm outline-none focus:border-black focus:ring-1 focus:ring-black transition-all"
                                  />
                                </div>
                                  <button
                                    type="submit"
                                    disabled={isSendingOtp}
                                    className="w-full rounded-xl bg-[#141414] hover:bg-black text-white text-xs font-bold py-3.5 uppercase tracking-widest active:scale-[0.99] transition-all mb-3 disabled:bg-gray-400 cursor-pointer"
                                  >
                                    {isSendingOtp ? "Đang gửi..." : "Gửi mã OTP"}
                                  </button>
                          </form>
                        )}

                            {forgotStep === 2 && (
                              <form onSubmit={handleVerifyOtp} className="w-full">
                                <div className="w-full mb-4">
                                  <input
                                    type="text"
                                    placeholder="Nhập mã OTP (6 số)"
                                    value={otp}
                                    onChange={e => setOtp(e.target.value)}
                                    required
                                    className="border border-gray-200 p-3.5 w-full rounded-xl outline-none focus:border-black focus:ring-1 focus:ring-black text-center text-xl tracking-widest font-bold"
                                    maxLength={6}
                                  />
                                </div>
                                  <button
                                    type="submit"
                                    className="w-full rounded-xl bg-[#141414] hover:bg-black text-white text-xs font-bold py-3.5 uppercase tracking-widest active:scale-[0.99] transition-all mb-3 cursor-pointer"
                                  >
                                    Xác nhận OTP
                                  </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSendOtp()}
                                      disabled={cooldown > 0 || isSendingOtp}
                                      className="w-full text-sm font-semibold text-gray-500 hover:text-black transition-colors disabled:opacity-50 cursor-pointer"
                                    >
                                      {isSendingOtp ? "Đang gửi..." : (cooldown > 0 ? `Gửi lại mã (${cooldown}s)` : "Gửi lại mã OTP")}
                                    </button>
                              </form>
                            )}

                                {forgotStep === 3 && (
                                  <form onSubmit={handleResetPassword} className="w-full">
                                    <div className="w-full mb-4 relative">
                                      <input
                                        type={showPassword ? "text" : "password"}
                                        placeholder="Mật khẩu mới (ít nhất 6 ký tự)"
                                        value={newPassword}
                                        onChange={e => setNewPassword(e.target.value)}
                                        required
                                        className="border border-gray-200 px-3.5 py-2.5 pr-10 w-full rounded-xl text-sm outline-none focus:border-black focus:ring-1 focus:ring-black"
                                        minLength={6}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        aria-label={showPassword ? "Ẩn mật khẩu mới" : "Hiện mật khẩu mới"}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                                      >
                                        {showPassword ? <FaEyeSlash size={16} /> : <FaEye size={16} />}
                                      </button>
                                    </div>
                                      <button
                                        type="submit"
                                        className="w-full rounded-xl bg-[#141414] hover:bg-black text-white text-xs font-bold py-3.5 uppercase tracking-widest active:scale-[0.99] transition-all mb-3 cursor-pointer"
                                      >
                                        Cập nhật mật khẩu
                                      </button>
                              </form>
                            )}

                              <button
                                type="button"
                                onClick={() => { setForgotStep(0); setForgotEmail(''); setOtp(''); setNewPassword(''); setCooldown(0); }}
                                className="mt-4 text-sm font-semibold text-gray-500 hover:text-black hover:underline cursor-pointer"
                              >
                                Quay lại đăng nhập
                          </button>
            </div>
          )}
                    </div>

                          {/* --- OVERLAY TRÌNH CHIẾU ẢNH SẢN PHẨM CHUYỂN ĐỘNG LIÊN TỤC --- */}
                          <div
                            className={`hidden md:block absolute top-0 left-1/2 w-1/2 h-full overflow-hidden transition-transform duration-600 ease-in-out z-100 ${isRightPanelActive ? '-translate-x-full' : ''}`}
                          >
                            <div className="relative h-full w-full bg-linear-to-br from-neutral-800 via-neutral-900 to-black">
                              {/* Nền ảnh sản phẩm chính của shop xoay vòng + chuyển động Ken Burns liên tục */}
                              <div className="absolute inset-0 overflow-hidden pointer-events-none">
                                {showcaseProducts.map((product, index) => (
                                  <img
                                    key={product.id}
                                    src={product.imageUrl}
                                    alt={product.name}
                                    onError={() => handleShowcaseImageError(product.id)}
                                    className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-1000 ease-in-out animate-auth-kenburns ${index === currentSlideIndex ? 'opacity-100' : 'opacity-0'
                                      }`}
                                  />
                                ))}

                                {/* Lớp phủ tối giúp chữ trắng và nút glassmorphism luôn nổi bật */}
                                <div className="absolute inset-0 bg-linear-to-b from-black/30 via-black/45 to-black/70" />
                              </div>

                                {/* Thanh chỉ báo sản phẩm đang trình chiếu tinh tế ở góc dưới */}
                                {activeShowcaseProduct && (
                                  <div className="absolute bottom-5 left-6 right-6 flex items-center justify-between gap-3 text-white/80 z-20 pointer-events-none">
                                    <span className="text-[11px] font-medium tracking-wide truncate drop-shadow">
                                      {activeShowcaseProduct.name}
                                    </span>
                                    {showcaseProducts.length > 1 && (
                                      <div className="flex items-center gap-1 shrink-0">
                                        {showcaseProducts.slice(0, 6).map((item, idx) => (
                                          <span
                                            key={item.id}
                                            className={`h-1 rounded-full transition-all duration-500 ${idx === currentSlideIndex % Math.min(showcaseProducts.length, 6)
                                                ? 'w-4 bg-white'
                                                : 'w-1.5 bg-white/40'
                                              }`}
                                          />
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}

                                {/* Lớp nội dung trượt đồng bộ giữa Đăng ký & Đăng nhập */}
                                <div
                                  className={`text-white relative z-10 -left-full h-full w-[200%] transition-transform duration-600 ease-in-out ${isRightPanelActive ? 'translate-x-1/2' : 'translate-x-0'
                                    }`}
                                >
                                  {/* Mặt trái (hiện khi đang ở form Đăng ký) */}
                                  <div
                                    className={`absolute flex flex-col items-center justify-center px-10 text-center top-0 h-full w-1/2 transition-transform duration-600 ${isRightPanelActive ? 'translate-x-0' : 'translate-x-[-20%]'
                                      }`}
                                  >
                                    <div className="absolute top-6 left-6 w-11 h-11 rounded-xl border border-white/60 bg-black/25 backdrop-blur-xs flex items-center justify-center text-white font-bold italic text-sm tracking-tight">
                                      H&amp;Q
                                    </div>
                                    <h1 className="text-3xl font-bold tracking-tight drop-shadow-sm">Chào bạn mới!</h1>
                                    <p className="text-sm text-white/85 my-4 max-w-[280px] leading-relaxed drop-shadow-sm">
                                      Gia nhập H&amp;Q Store để khám phá phong cách thời trang mới nhất.
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => { setIsRightPanelActive(false); setRegisterStep(0); }}
                                      className="bg-white/10 backdrop-blur-md border border-white/55 rounded-full text-white text-xs font-bold py-3 px-11 uppercase tracking-widest cursor-pointer hover:bg-white hover:text-black transition-all duration-300 shadow-lg"
                                    >
                                      Đăng nhập
                                    </button>
                                  </div>

                                  {/* Mặt phải (hiện khi đang ở form Đăng nhập) */}
                                  <div
                                    className={`absolute flex flex-col items-center justify-center px-10 text-center top-0 right-0 h-full w-1/2 transition-transform duration-600 ${isRightPanelActive ? 'translate-x-[20%]' : 'translate-x-0'
                                      }`}
                                  >
                                    <h1 className="text-3xl font-bold tracking-tight drop-shadow-sm">Khám phá ngay!</h1>
                                    <p className="text-sm text-white/85 my-4 max-w-[280px] leading-relaxed drop-shadow-sm">
                                      Tạo tài khoản và bắt đầu hành trình mua sắm tuyệt vời cùng chúng tôi.
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => setIsRightPanelActive(true)}
                                      className="bg-white/10 backdrop-blur-md border border-white/55 rounded-full text-white text-xs font-bold py-3 px-11 uppercase tracking-widest cursor-pointer hover:bg-white hover:text-black transition-all duration-300 shadow-lg"
                                    >
                                      Đăng ký
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                        );
};

                        export default AuthForm;