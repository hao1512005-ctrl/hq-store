import { useState, type FormEvent } from "react";
import { ArrowRight, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import {
  FaFacebook,
  FaInstagram,
  FaTiktok,
  FaYoutube,
} from "react-icons/fa6";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";

const PAYMENT_BADGES = ["VNPAY", "VIETQR", "VISA", "MASTERCARD", "NAPAS 247"];

const Footer = () => {
  const [newsletterEmail, setNewsletterEmail] = useState("");

  const handleSubscribe = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = newsletterEmail.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      toast.error("Vui lòng nhập email hợp lệ để đăng ký.");
      return;
    }
    toast.success("Đăng ký nhận bản tin H&Q Store thành công!");
    setNewsletterEmail("");
  };

  return (
    <footer className="border-t border-neutral-800 bg-[#0D0E11] px-6 pb-8 pt-12 text-neutral-400 md:px-10 md:pt-14 lg:px-16">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
        {/* Column 1: Brand & Flagship Address */}
        <div className="space-y-4">
          <h3 className="text-base font-extrabold uppercase tracking-[0.2em] text-white">
            H&amp;Q STORE
          </h3>
          <p className="text-xs leading-relaxed text-neutral-400">
            Minimalist &amp; Contemporary Fashion. Thiết kế tối giản, tinh tế
            cho phong cách hiện đại.
          </p>

          <ul className="space-y-2.5 pt-1 text-xs text-neutral-400">
            <li className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neutral-500" />
              <span>120 Phố Huế, Hai Bà Trưng, Hà Nội</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Phone className="h-3.5 w-3.5 shrink-0 text-neutral-500" />
              <span>Hotline: 1900 6088 (08:30 – 21:30)</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Mail className="h-3.5 w-3.5 shrink-0 text-neutral-500" />
              <a
                href="mailto:support@hqstore.vn"
                className="transition hover:text-white"
              >
                Email: support@hqstore.vn
              </a>
            </li>
          </ul>
        </div>

        {/* Column 2: Social Channels */}
        <div className="space-y-4">
          <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-white">
            KẾT NỐI VỚI H&amp;Q
          </h3>
          <ul className="space-y-3 text-xs">
            <li>
              <a
                href="https://www.facebook.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex items-center gap-2.5 transition hover:text-white"
              >
                <FaFacebook className="h-4 w-4 transition-transform group-hover:scale-110" />
                <span>Facebook</span>
              </a>
            </li>
            <li>
              <a
                href="https://www.instagram.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex items-center gap-2.5 transition hover:text-white"
              >
                <FaInstagram className="h-4 w-4 transition-transform group-hover:scale-110" />
                <span>Instagram</span>
              </a>
            </li>
            <li>
              <a
                href="https://www.youtube.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex items-center gap-2.5 transition hover:text-white"
              >
                <FaYoutube className="h-4 w-4 transition-transform group-hover:scale-110" />
                <span>YouTube</span>
              </a>
            </li>
            <li>
              <a
                href="https://www.tiktok.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex items-center gap-2.5 transition hover:text-white"
              >
                <FaTiktok className="h-4 w-4 transition-transform group-hover:scale-110" />
                <span>TikTok</span>
              </a>
            </li>
          </ul>
        </div>

        {/* Column 3: Policies & FAQ */}
        <div className="space-y-4">
          <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-white">
            CHÍNH SÁCH
          </h3>
          <ul className="space-y-2.5 text-xs">
            <li>
              <Link to="/privacy-policy" className="transition hover:text-white">
                Chính sách bảo mật
              </Link>
            </li>
            <li>
              <Link to="/refund-policy" className="transition hover:text-white">
                Đổi trả &amp; Bảo hành
              </Link>
            </li>
            <li>
              <Link
                to="/shipping-policy"
                className="transition hover:text-white"
              >
                Giao hàng tận nơi
              </Link>
            </li>
            <li>
              <Link to="/promotions" className="transition hover:text-white">
                Ưu đãi &amp; Khuyến mãi
              </Link>
            </li>
            <li>
              <Link to="/faq" className="transition hover:text-white">
                Câu hỏi thường gặp (FAQ)
              </Link>
            </li>
          </ul>
        </div>

        {/* Column 4: Newsletter */}
        <div className="space-y-4">
          <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-white">
            ĐĂNG KÝ NHẬN TIN
          </h3>
          <p className="text-xs leading-relaxed text-neutral-400">
            Nhận thông tin về bộ sưu tập mới nhất và ưu đãi đặc biệt từ H&amp;Q.
          </p>

          <form
            onSubmit={handleSubscribe}
            className="flex items-center border-b border-neutral-700 pb-2 focus-within:border-white"
          >
            <input
              type="email"
              value={newsletterEmail}
              onChange={(event) => setNewsletterEmail(event.target.value)}
              placeholder="Email của bạn..."
              className="w-full bg-transparent text-xs text-white outline-none placeholder:text-neutral-500"
            />
            <button
              type="submit"
              className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-white transition hover:text-neutral-300"
            >
              <span>ĐĂNG KÝ</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>

          <p className="text-[11px] italic text-neutral-500">
            *H&amp;Q Store — Fashion for your style.
          </p>
        </div>
      </div>

      {/* Bottom Legal, Payment & Verification Strip */}
      <div className="mx-auto mt-10 flex max-w-7xl flex-col items-center justify-between gap-4 border-t border-neutral-800/80 pt-6 sm:flex-row">
        <p className="text-xs tracking-wide text-neutral-500">
          © 2026 H&amp;Q Store. All rights reserved.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2">
          {PAYMENT_BADGES.map((badge) => (
            <span
              key={badge}
              className="rounded border border-neutral-800 bg-[#15171C] px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider text-neutral-300"
            >
              {badge}
            </span>
          ))}
        </div>

        <div className="inline-flex items-center gap-2 rounded-full border border-red-900/60 bg-red-950/30 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-red-400">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Đã thông báo Bộ Công Thương</span>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
