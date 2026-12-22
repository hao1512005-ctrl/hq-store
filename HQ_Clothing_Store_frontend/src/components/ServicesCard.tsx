import React from 'react';
import { Truck, ShieldCheck, RefreshCw, CreditCard, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { ServicesCardProps } from '../services/api';

const iconMap: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number }>> = {
  Truck,
  ShieldCheck,
  RefreshCw,
  CreditCard,
};

const ServicesCard: React.FC<ServicesCardProps> = ({ iconName, title, description }) => {
  const navigate = useNavigate();
  const IconComponent = iconMap[iconName] || Truck;

  return (
    <div
      onClick={() => navigate('/faq')}
      className="bg-white/10 backdrop-blur-md border border-white/15 p-6 text-center shadow-lg group hover:bg-white transition-all duration-300 rounded-2xl flex flex-col items-center cursor-pointer"
    >
      <div className="text-white mb-4 flex justify-center group-hover:text-black transition-colors">
        <IconComponent size={28} strokeWidth={1.5} />
      </div>
      <h3 className="text-sm font-bold text-white group-hover:text-black mb-2 transition-colors">
        {title}
      </h3>
      <p className="text-gray-300 group-hover:text-gray-600 text-xs leading-relaxed mb-4 flex-1 transition-colors line-clamp-3">
        {description}
      </p>
      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-white/80 group-hover:text-black transition-colors">
        <span>Tìm hiểu thêm</span>
        <ArrowRight size={12} className="group-hover:translate-x-1 transition-transform" />
      </span>
    </div>
  );
};

export default ServicesCard;
