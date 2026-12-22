import React from 'react';
import { ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { NewsCardProps } from '../services/api';
import { getSafeProductImage, handleProductImageError } from '../utils/imageFallback';

const NewsCard: React.FC<NewsCardProps & { id?: number }> = ({ id, category, title, date, img, desc }) => {
  const navigate = useNavigate();
  return (
    <div className="group cursor-pointer flex flex-col h-full" onClick={() => id && navigate(`/news/${id}`)}>
      <div className="h-72 overflow-hidden mb-5 relative rounded-xl bg-[#F5F5F5] border border-gray-100">
        <img
          src={getSafeProductImage(img)}
          onError={handleProductImageError}
          alt={title}
          className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-105 grayscale-[0.15] group-hover:grayscale-0"
        />
        <div className="absolute top-3 right-3 bg-black/90 text-white px-3 py-1 rounded-md text-[10px] font-bold tracking-wider uppercase">
          {date}
        </div>
      </div>
      <div className="text-left flex-1 flex flex-col">
        <p className="text-[10px] text-gray-500 font-bold uppercase tracking-[0.22em] mb-2">
          {category || 'TIN TỨC'}
        </p>
        <h3 className="text-base font-black uppercase mb-2.5 leading-snug text-black group-hover:underline transition-all line-clamp-2">
          {title}
        </h3>
        <p className="text-gray-600 text-xs font-normal leading-relaxed line-clamp-2 mb-4 flex-1">
          {desc}
        </p>
        <button
          type="button"
          className="text-[11px] font-bold uppercase tracking-[0.18em] flex items-center gap-2 group/btn text-black hover:text-gray-600 transition-colors w-fit"
        >
          Đọc thêm <ArrowRight size={13} className="group-hover/btn:translate-x-1 transition-transform" />
        </button>
      </div>
    </div>
  );
};

export default NewsCard;
