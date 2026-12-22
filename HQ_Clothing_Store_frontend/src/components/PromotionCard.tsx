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
        <div className="relative bg-[#141414] text-white px-8 py-6 md:w-64 shrink-0 flex flex-col justify-center items-start md:items-center text-left md:text-center">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-[10px] font-bold uppercase tracking-widest mb-2.5">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
            <span>HOT</span>
          </div>
          <p className="text-3xl font-black tracking-tight text-white">
            {discountText}
          </p>
          <p className="text-[10px] uppercase tracking-[0.2em] text-gray-300 mt-1 font-semibold">
            Ưu đãi đặc biệt
          </p>
        </div>

        <div className="relative hidden md:flex flex-col items-center justify-center w-0">
          <span className="absolute -top-3 w-6 h-6 rounded-full bg-[#FAF9F6] border border-gray-200" />
          <span className="h-full border-l-2 border-dashed border-gray-200" />
          <span className="absolute -bottom-3 w-6 h-6 rounded-full bg-[#FAF9F6] border border-gray-200" />
        </div>
        <div className="border-t-2 border-dashed border-gray-200 md:hidden mx-6" />

        <div className="flex-1 px-6 sm:px-8 py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-gray-100 border border-gray-200 font-mono text-xs font-extrabold tracking-widest text-black uppercase">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                {code}
              </span>
              {endDate && (
                <span className="text-xs text-gray-500 font-medium">
                  HSD: {endDate}
                </span>
              )}
            </div>
            <h3 className="text-lg font-black uppercase tracking-tight text-black pt-1">
              {title || code}
            </h3>
            <p className="text-xs sm:text-sm text-gray-600 leading-relaxed max-w-xl">
              {description}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-gray-300 bg-white text-black text-[11px] font-bold uppercase tracking-wider hover:border-black hover:bg-gray-50 transition-all cursor-pointer"
            >
              {copied ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
              <span>{copied ? 'Đã sao chép' : 'Sao chép mã'}</span>
            </button>
            <button
              type="button"
              onClick={handleApplyNow}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-black text-white text-[11px] font-bold uppercase tracking-wider hover:bg-zinc-800 transition-all cursor-pointer group/btn"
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
    <div className="relative bg-white border border-gray-200 rounded-2xl shadow-xs hover:shadow-md transition-all overflow-hidden flex items-stretch h-full">
      {/* Cuống vé trái màu đen */}
      <div className="bg-[#141414] text-white w-28 sm:w-32 shrink-0 px-3 py-5 flex flex-col items-center justify-center text-center">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 text-[9px] font-bold uppercase tracking-wider mb-2">
          <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
          HOT
        </span>
        <p className="text-lg sm:text-xl font-black tracking-tight text-white leading-tight">
          {discountText}
        </p>
        <p className="text-[9px] uppercase tracking-wider text-gray-300 mt-1">
          Ưu đãi
        </p>
      </div>

      {/* Đường răng cưa đục lỗ giữa */}
      <div className="relative flex flex-col items-center justify-center w-0">
        <span className="absolute -top-2.5 w-5 h-5 rounded-full bg-[#FAF9F6] border border-gray-200" />
        <span className="h-full border-l border-dashed border-gray-200" />
        <span className="absolute -bottom-2.5 w-5 h-5 rounded-full bg-[#FAF9F6] border border-gray-200" />
      </div>

      {/* Nội dung phải */}
      <div className="flex-1 p-4 sm:p-5 flex flex-col justify-between min-w-0">
        <div>
          <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-gray-100 text-[10px] font-mono font-bold text-black uppercase">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
              {code}
            </span>
            {endDate && (
              <span className="text-[10px] text-gray-400 font-medium">HSD: {endDate}</span>
            )}
          </div>
          <h3 className="text-sm font-black uppercase tracking-tight text-black mb-1 line-clamp-1">
            {title || code}
          </h3>
          <p className="text-gray-600 text-xs leading-relaxed line-clamp-2 mb-4">
            {description}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyCode}
            className="flex-1 py-2 px-3 rounded-full border border-neutral-300 bg-white hover:border-black text-neutral-950 text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            {copied ? <Check size={12} className="text-green-600" /> : <Copy size={12} />}
            <span>{copied ? 'Đã lưu' : 'Sao chép'}</span>
          </button>
          <button
            type="button"
            onClick={handleApplyNow}
            className="flex-1 py-2 px-3 rounded-full bg-[#141414] hover:bg-black text-white text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <span>Áp dụng</span>
            <ArrowRight size={12} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default PromotionCard;
