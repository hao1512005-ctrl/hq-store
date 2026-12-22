import { useState, type ChangeEvent } from "react";
import { Building2, ChevronDown, Pencil, X } from "lucide-react";
import { toast } from "react-toastify";
import type { Supplier } from "../services/api";
import { supplierController } from "../services/controller";

export type SupplierPartnerType = "" | "warehouse" | "workshop";

export interface SupplierFormData {
  id?: number;
  name: string;
  phone?: string;
  address?: string;
  partnerType?: SupplierPartnerType;
  note?: string;
}

interface SupplierModalProps {
  isOpen: boolean;
  editingSupplier: Supplier | null;
  formData: SupplierFormData;
  onClose: () => void;
  onFormDataChange: (data: SupplierFormData) => void;
  onSave: () => void;
}

const SupplierModal = ({
  isOpen,
  editingSupplier,
  formData,
  onClose,
  onFormDataChange,
  onSave,
}: SupplierModalProps) => {
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleInputChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    onFormDataChange({
      ...formData,
      [name]: value,
    });
    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const handleModalSave = () => {
    const result = supplierController.validateSupplier(formData);

    if (!result.success) {
      if (result.field && result.message) {
        setErrors({ [result.field]: result.message });
        toast.error(result.message);
      }
      return;
    }

    setErrors({});
    onSave();
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EAE8E3] px-6 py-4">
          <div className="flex items-center gap-2.5">
            {editingSupplier ? (
              <Pencil className="h-4 w-4 text-[#141414]" />
            ) : (
              <Building2 className="h-4 w-4 text-[#141414]" />
            )}
            <h2 className="text-[15px] font-bold text-[#141414]">
              {editingSupplier
                ? "Chỉnh sửa nhà cung cấp"
                : "Thêm nhà cung cấp mới"}
            </h2>
            {editingSupplier && (
              <span className="rounded-md bg-[#F6EFE0] px-2 py-0.5 font-mono text-[11px] font-bold text-[#8B6B2E]">
                #{String(editingSupplier.id).padStart(2, "0")}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="cursor-pointer rounded-full p-1 text-neutral-400 transition hover:bg-neutral-100 hover:text-[#141414]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 px-6 pb-4 pt-5">
          {/* Supplier Name */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
              TÊN NHÀ CUNG CẤP <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              name="name"
              placeholder="Nhập tên nhà cung cấp..."
              value={formData.name}
              onChange={handleInputChange}
              className={`mt-1.5 w-full rounded-xl border bg-[#F5F4F0] px-3.5 py-2.5 text-[13px] font-medium text-[#141414] placeholder:font-normal placeholder:text-neutral-400 outline-none transition focus:bg-white ${
                errors.name
                  ? "border-red-400 focus:border-red-500"
                  : "border-[#EAE8E3] focus:border-[#141414]"
              }`}
            />
            {errors.name && (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {errors.name}
              </p>
            )}
          </div>

          {/* Phone */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
              SỐ ĐIỆN THOẠI <span className="text-red-500">*</span>
            </label>
            <input
              type="tel"
              name="phone"
              placeholder="Nhập số điện thoại..."
              value={formData.phone || ""}
              onChange={handleInputChange}
              className={`mt-1.5 w-full rounded-xl border bg-[#F5F4F0] px-3.5 py-2.5 text-[13px] font-medium text-[#141414] placeholder:font-normal placeholder:text-neutral-400 outline-none transition focus:bg-white ${
                errors.phone
                  ? "border-red-400 focus:border-red-500"
                  : "border-[#EAE8E3] focus:border-[#141414]"
              }`}
            />
            {errors.phone && (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {errors.phone}
              </p>
            )}
          </div>

          {/* Address */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
              ĐỊA CHỈ <span className="text-red-500">*</span>
            </label>
            <textarea
              name="address"
              placeholder="Nhập địa chỉ đầy đủ..."
              value={formData.address || ""}
              onChange={handleInputChange}
              rows={2}
              className={`mt-1.5 w-full resize-y rounded-xl border bg-white px-3.5 py-2.5 text-[13px] text-[#141414] placeholder:text-neutral-400 outline-none transition ${
                errors.address
                  ? "border-red-400 focus:border-red-500"
                  : "border-[#EAE8E3] focus:border-[#141414]"
              }`}
            />
            {errors.address && (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {errors.address}
              </p>
            )}
          </div>

          {/* Partner Type */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
              LOẠI ĐỐI TÁC
            </label>
            <div className="relative mt-1.5">
              <select
                name="partnerType"
                value={formData.partnerType || ""}
                onChange={handleInputChange}
                className="w-full cursor-pointer appearance-none rounded-xl border border-[#EAE8E3] bg-white py-2.5 pl-3.5 pr-9 text-[13px] font-medium text-[#141414] outline-none transition focus:border-[#141414]"
              >
                <option value="">
                  Chọn loại đối tác (Tổng kho, Xưởng may...)
                </option>
                <option value="warehouse">Tổng kho</option>
                <option value="workshop">Xưởng may</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            </div>
          </div>

          {/* Note */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
              GHI CHÚ (NẾU CÓ)
            </label>
            <input
              type="text"
              name="note"
              placeholder="Nhập ghi chú thêm..."
              value={formData.note || ""}
              onChange={handleInputChange}
              className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-[#F5F4F0] px-3.5 py-2.5 text-[13px] text-[#141414] placeholder:text-neutral-400 outline-none transition focus:border-[#141414] focus:bg-white"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-6 pb-5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-[#EAE8E3] bg-white px-5 py-2.5 text-xs font-bold text-[#141414] transition hover:border-[#141414]"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleModalSave}
            className="cursor-pointer rounded-xl bg-[#141414] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-black"
          >
            {editingSupplier ? "Lưu thay đổi" : "Thêm nhà cung cấp"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default SupplierModal;
