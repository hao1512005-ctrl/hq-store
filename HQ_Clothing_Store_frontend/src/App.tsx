import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useState, useEffect, type JSX } from 'react';
import axios from 'axios';
import { ToastContainer } from 'react-toastify';
import { AlertCircle, AlertTriangle, Check, Info, X } from 'lucide-react';
import 'react-toastify/dist/ReactToastify.css';
import HqConfirmDialogHost from './components/HqConfirmDialogHost';
import Navbar from './components/Header'; 
import AuthForm from './pages/AuthForm';
import Logout from './pages/Logout';
import Footer from './components/Footer'; 
import ProductsPage from './pages/ProductsPage';
import CartPage from "./pages/CartPage";
import Home from "./pages/Home";
import NewsPage from "./pages/NewsPage";
import ProductDetailPage from "./pages/ProductDetailPage";
import NewsDetailPage from "./pages/NewsDetailPage";
import CheckoutPage from "./pages/CheckoutPage";
import ProfilePage from "./pages/ProfilePage";
import WishlistPage from "./pages/WishlistPage";
import PrivacyPolicy from './pages/PrivacyPolicy';
import RefundPolicy from './pages/RefundPolicy';
import ShippingPolicy from './pages/ShippingPolicy';
import PaymentPage from './pages/PaymentPage';
import FAQPage from './pages/FAQPage';
import AboutUsPage from './pages/Aboutus';
import PaymentCallback from './pages/PaymentCallback';
import CustomerManager from './pages/admin/CustomerManager';
import SupplierManager from './pages/admin/SupplierManager';
import ProductManager from './pages/admin/ProductManager';
import NewsManager from './pages/admin/NewsManager';
import OrderManager from './pages/admin/OrderManager';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminProfile from './pages/admin/AdminProfile';
import PromotionManager from './pages/admin/PromotionManager';
import InventoryManager from './pages/admin/InventoryManager';
import ConsultationManager from './pages/admin/ConsultationManager';
import Statistics from './pages/admin/Statistics';
import { API_BASE } from './services/api'; // Hãy điều chỉnh đường dẫn ../ cho đúng vị trí file
import PromotionsPage from './pages/PromotionsPage';
import OrderHistoryPage from './pages/OrderHistoryPage';
import OrderDetailPage from './pages/OrderDetailPage';
import { AIChatbot } from './components/AIChatbot';

function isStoredAdminRole(): boolean {
  const auth = sessionStorage.getItem("auth");
  if (!auth) return false;
  try {
    const parsed = JSON.parse(auth) as { user?: { role?: string } };
    return parsed?.user?.role?.toLowerCase() === "admin";
  } catch {
    return false;
  }
}

const RootRedirect = () => {
  return <Navigate to={isStoredAdminRole() ? "/admin" : "/home"} replace />;
};

const AdminRoute = ({ children }: { children: JSX.Element }) => {
  const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);

  useEffect(() => {
    const checkAdmin = async () => {
      const userId = sessionStorage.getItem("userId");
      if (!userId) {
        setIsAuthorized(false);
        return;
      }
      try {
        await axios.get(`${API_BASE}/auth/verify-admin/${userId}`);
        setIsAuthorized(true);
      } catch {
        setIsAuthorized(false);
      }
    };
    checkAdmin();
  }, []);

  if (isAuthorized === null) return <div className="min-h-screen flex items-center justify-center font-bold text-gray-500">Đang kiểm tra quyền truy cập...</div>;
  return isAuthorized ? children : <Navigate to="/home" replace />;
};

function App() {
  const location = useLocation();
  
  const hideLayoutPaths = ["/auth", "/logout"];
  const isAdminProfilePath =
    location.pathname === "/profile" && isStoredAdminRole();
  const isHideLayout =
    hideLayoutPaths.includes(location.pathname) ||
    isAdminProfilePath ||
    location.pathname.startsWith("/admin") ||
    location.pathname.startsWith("/customers") ||
    location.pathname.startsWith("/suppliers") ||
    location.pathname.startsWith("/orders") ||
    location.pathname.startsWith("/reports");

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <ToastContainer
        position="top-right"
        autoClose={2800}
        newestOnTop
        closeOnClick
        pauseOnHover
        className="hq-toast-container"
        toastClassName="hq-toast"
        icon={({ type }) => {
          if (type === "success") {
            return (
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#141414] text-white">
                <Check className="h-3.5 w-3.5" />
              </span>
            );
          }
          if (type === "error") {
            return (
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                <AlertCircle className="h-3.5 w-3.5" />
              </span>
            );
          }
          if (type === "warning") {
            return (
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-700">
                <AlertTriangle className="h-3.5 w-3.5" />
              </span>
            );
          }
          return (
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#EAE8E3] bg-[#FAF9F6] text-[#141414]">
              <Info className="h-3.5 w-3.5" />
            </span>
          );
        }}
        closeButton={({ closeToast }) => (
          <button
            type="button"
            onClick={closeToast}
            aria-label="Đóng thông báo"
            className="hq-toast-close"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      />
      <HqConfirmDialogHost />
      
      {!isHideLayout && <Navbar />}

      <div className="main-content grow">
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/home" element={<Home />} />
          <Route path="/auth" element={<AuthForm />} />
          <Route path="/logout" element={<Logout />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/products/:id" element={<ProductDetailPage />} />
          <Route path="/wishlist" element={<WishlistPage />} />
          <Route path="/promotions" element={<PromotionsPage />} />
          <Route path="/orders-history" element={<OrderHistoryPage />} />
          <Route path="/orders-history/:id" element={<OrderDetailPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/payment" element={<PaymentPage />} />
          <Route path="/payment-callback" element={<PaymentCallback />} />
          <Route path="/news" element={<NewsPage />} />
          <Route path="/news/:id" element={<NewsDetailPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/refund-policy" element={<RefundPolicy />} />
          <Route path="/shipping-policy" element={<ShippingPolicy />} />
          <Route path="/about-us" element={<AboutUsPage />} />
          <Route path="/faq" element={<FAQPage />} />
          <Route path="/aboutus" element={<AboutUsPage />} />
          <Route path="/admin" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
          <Route path="/admin/profile" element={<AdminRoute><AdminProfile /></AdminRoute>} />
          <Route path="/customers" element={<AdminRoute><CustomerManager /></AdminRoute>} />
          <Route path="/suppliers" element={<AdminRoute><SupplierManager /></AdminRoute>} />
          <Route path="/orders" element={<AdminRoute><OrderManager /></AdminRoute>} />
          <Route path="/admin/orders" element={<AdminRoute><OrderManager /></AdminRoute>} />
          <Route path="/admin/promotions" element={<AdminRoute><PromotionManager /></AdminRoute>} />
          <Route path="/admin/products" element={<AdminRoute><ProductManager /></AdminRoute>} />
          <Route path="/admin/news" element={<AdminRoute><NewsManager /></AdminRoute>} />
          <Route path="/admin/inventory" element={<AdminRoute><InventoryManager /></AdminRoute>} />
          <Route path="/admin/consultations" element={<AdminRoute><ConsultationManager /></AdminRoute>} />
          <Route path="/admin/appointments" element={<AdminRoute><ConsultationManager /></AdminRoute>} />
          <Route path="/reports" element={<AdminRoute><Statistics /></AdminRoute>} />
          <Route path="*" element={<div className="p-10 text-center text-2xl font-bold italic">404 - Không tìm thấy trang</div>} />
        </Routes>
      </div>

      {!isHideLayout && <Footer />}
      {!isHideLayout && <AIChatbot />}
    </div>
  );
}

export default App;