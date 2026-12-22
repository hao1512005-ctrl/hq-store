import { FaFacebook, FaInstagram, FaYoutube, FaEnvelope } from "react-icons/fa6";
import { Link } from 'react-router-dom';

const Footer = () => {
  return (
      <footer className="bg-[#07080c] text-gray-400 pt-10 md:pt-12 pb-6 px-6 md:px-10 lg:px-16 border-t border-gray-800">
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 md:gap-10">


          {/* Cột 1: Thương hiệu */}
          <div className="space-y-4">
            <h3 className="text-white text-xl font-bold tracking-widest">H&amp;Q STORE</h3>
            <p className="text-sm leading-relaxed text-gray-400">
              Minimalist &amp; Contemporary Fashion. Thiết kế tối giản, tinh tế cho phong cách hiện đại.
            </p>
          </div>

          {/* Cột 2: Mạng xã hội */}
          <div className="space-y-4">
            <h3 className="text-white font-bold uppercase tracking-wider text-left">Kết nối với H&amp;Q</h3>
            <ul className="space-y-3 text-sm">

              <li>
              <a
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 hover:text-white transition-all cursor-pointer group"
                >
                  <FaFacebook size={16} className="group-hover:scale-110 transition-transform" />
                  <span>Facebook</span>
                </a>
              </li>

              <li>
              <a
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 hover:text-white transition-all cursor-pointer group"
                >
                  <FaInstagram size={16} className="group-hover:scale-110 transition-transform" />
                  <span>Instagram</span>
                </a>
              </li>

              <li>
              <a
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 hover:text-white transition-all cursor-pointer group"
                >
                  <FaYoutube size={16} className="group-hover:scale-110 transition-transform" />
                  <span>Youtube</span>
                </a>
              </li>

              <li>
              <a
                  href="mailto:support@hqstore.vn"
                  className="flex items-center gap-2 hover:text-white transition-all cursor-pointer group"
                >
                  <FaEnvelope size={16} className="group-hover:scale-110 transition-transform" />
                  <span>Email: support@hqstore.vn</span>
                </a>
              </li>

            </ul>
          </div>

          {/* Cột 3: Chính sách */}
          <div className="space-y-4">
            <h3 className="text-white font-bold uppercase tracking-wider">Chính sách</h3>
            <ul className="space-y-2 text-sm">
              <li className="hover:text-white cursor-pointer transition-all">
                <Link to="/privacy-policy">Chính sách bảo mật</Link>
              </li>
              <li className="hover:text-white transition-all cursor-pointer">
                <Link to="/refund-policy">Đổi trả &amp; Bảo hành</Link>
              </li>
              <li className="hover:text-white transition-all cursor-pointer">
                <Link to="/shipping-policy">Giao hàng tận nơi</Link>
              </li>
            </ul>
          </div>

          {/* Cột 4: Đăng ký nhận tin */}
          <div className="space-y-4">
            <h3 className="text-white font-bold uppercase tracking-wider">Đăng ký</h3>
            <div className="flex border border-gray-700 rounded overflow-hidden">
            <input
                type="text"
                placeholder="Email của bạn..."
                className="bg-transparent px-3 py-2 w-full text-sm outline-none text-white placeholder:text-gray-500"
              />
              <button className="bg-white text-black px-4 py-2 text-xs font-bold uppercase hover:bg-gray-200 transition-colors cursor-pointer">
                Gửi
              </button>
            </div>
            <p className="text-[10px] text-gray-500 italic">H&amp;Q Store - Fashion for your style.</p>
          </div>

        </div>

        <div className="max-w-7xl mx-auto mt-10 pt-6 border-t border-gray-800/80 text-center">
          <p className="text-xs text-gray-500 tracking-wide">
            © 2026 H&amp;Q Store. All rights reserved.
          </p>
        </div>
      </footer>
      );
};

      export default Footer;
