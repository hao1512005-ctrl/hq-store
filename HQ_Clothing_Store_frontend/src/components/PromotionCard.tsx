import React, { useState } from 'react';
import { ArrowRight, Check, Copy } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import type { PromotionCardProps } from '../services/api';

interface ExtendedPromotionCardProps extends PromotionCardProps {
  variant?: 'card' | 'ticket';
  endDate?: string;
}

const PromotionCard: React.FC<ExtendedPromotionCardProps> = ({
  code,
  title,
  description,
  discountText,
  variant = 'card',
  endDate,
}) => {
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);

  const handleCopyCode = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard?.writeText(code);
    setCopied(true);
    toast.success(`Đã sao chép mã ${code}!`);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleApplyNow = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard?.writeText(code);
    toast.success(`Đã lưu mã ${code} — áp dụng tại giỏ hàng nhé!`);
    navigate('/products');
  };

  if (variant === 'ticket') {
    return (
      <div className="relative bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden flex flex-col md:flex-row items-stretch hover:shadow-md transition-shadow">
        {/* Cuống vé bên trái: mức giảm + tag HOT đỏ nhỏ */}
        <div className="relative bg-[#141414] text-white px-8 py-7 md:w-72 shrink-0 flex flex-col justify-center items-start md:items-center text-left md:text-center">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-[10px] font-bold uppercase tracking-widest mb-3">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
            <span>HOT</span>
          </div>
          <p className="text-3xl sm:text-4xl font-black tracking-tight text-white">
            {discountText}
          </p>
          <p className="text-[11px] uppercase tracking-[0.2em] text-gray-300 mt-1.5 font-semibold">
            Ưu đãi đặc biệt
          </p>
        </div>

        {/* Đường răng cưa đục lỗ giữa cuống vé */}
        <div className="relative hidden md:flex flex-col items-center justify-center w-0">
          <span className="absolute -top-3 w-6 h-6 rounded-full bg-[#F5F5F5] border border-gray-200" />
          <span className="h-full border-l-2 border-dashed border-gray-200" />
          <span className="absolute -bottom-3 w-6 h-6 rounded-full bg-[#F5F5F5] border border-gray-200" />
        </div>
        <div className="border-t-2 border-dashed border-gray-200 md:hidden mx-6" />

        {/* Nội dung chính & nút hành động bên phải */}
        <div className="flex-1 px-6 sm:px-8 py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-gray-100 border border-gray-200 font-mono text-xs font-extrabold tracking-widest text-black uppercase">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                {code}
              </span>
              {endDate && (
                <span className="text-xs text-gray-500 font-medium">
                  HSD: {endDate}
                </span>
              )}
            </div>
            <h3 className="text-lg sm:text-xl font-black uppercase tracking-tight text-black pt-1">
              {title || code}
            </h3>
            <p className="text-sm text-gray-600 leading-relaxed max-w-xl">
              {description}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-gray-300 bg-white text-black text-xs font-bold uppercase tracking-widest hover:border-black hover:bg-gray-50 transition-all cursor-pointer"
            >
              {copied ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
              <span>{copied ? 'Đã sao chép' : 'Sao chép mã'}</span>
            </button>
            <button
              type="button"
              onClick={handleApplyNow}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-black text-white text-xs font-bold uppercase tracking-widest hover:bg-zinc-800 transition-all cursor-pointer group/btn"
            >
              <span>Áp dụng ngay</span>
              <ArrowRight size={14} className="group-hover/btn:translate-x-1 transition-transform" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={handleApplyNow}
      className="group cursor-pointer h-full flex flex-col bg-white border border-gray-200 rounded-2xl p-6 shadow-xs hover:shadow-md hover:border-gray-300 transition-all"
    >
      <div className="flex items-center justify-between gap-3 mb-4">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gray-100 text-[10px] font-bold uppercase tracking-wider text-gray-800">
          <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
          Giảm {discountText}
        </span>
        {endDate && (
          <span className="text-[11px] font-medium text-gray-400">HSD: {endDate}</span>
        )}
      </div>

      <div className="text-left flex-1 flex flex-col">
        <h3 className="text-xl font-black uppercase tracking-tight text-black mb-1.5">
          {code}
        </h3>
        {title && title !== code && (
          <p className="text-xs font-bold uppercase text-gray-700 mb-1 line-clamp-1">
            {title}
          </p>
        )}
        <p className="text-gray-600 text-xs leading-relaxed mb-6 flex-1 line-clamp-2">
          {description}
        </p>

        <button
          type="button"
          onClick={handleApplyNow}
          className="w-full py-3 rounded-xl bg-[#141414] hover:bg-black text-white text-[11px] font-bold uppercase tracking-widest flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <span>Áp dụng ngay</span>
          <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform duration-300" />
        </button>
      </div>
    </div>
  );
};

export default PromotionCard;
