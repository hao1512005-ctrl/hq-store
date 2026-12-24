import { useEffect, useState, type ChangeEvent, type MouseEvent } from "react";
import {
  ChevronDown,
  PackagePlus,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import axios from "axios";
import { toast } from "react-toastify";
import {
  productApi,
  supplierApi,
  type Category,
  type Product,
  type Supplier,
} from "../services/api";
import { productController } from "../services/controller";
import {
  getSafeProductImage,
  handleProductImageError,
  handleProductImageLoad,
  normalizeImageUrl,
} from "../utils/imageFallback";

export interface ProductFormData {
  name: string;
  brandText: string;
  description: string;
  imageUrl: string;
  categoryId: string;
  supplierId: string;
}

export interface ProductModalVariant {
  tempId?: string;
  size: string;
  color: string;
  price: string;
  stock_quantity: string;
  sku: string;
}

interface ProductModalProps {
  isOpen: boolean;
  isEditing: boolean;
  formData: ProductFormData;
  editingProduct?: Product | null;
  categories?: Category[];
  suppliers?: Supplier[];
  onClose: () => void;
  onFormDataChange: (data: ProductFormData) => void;
  onSave: (variants?: ProductModalVariant[]) => Promise<void>;
  loading?: boolean;
}

const EMPTY_VARIANT: ProductModalVariant = {
  size: "",
  color: "",
  price: "",
  stock_quantity: "",
  sku: "",
};

function buildInitialVariants(
  isEditing: boolean,
  editingProduct?: Product | null
): ProductModalVariant[] {
  if (!isEditing || !editingProduct?.variants) return [];
  return editingProduct.variants.map((v, idx) => ({
    tempId: `v-${v.id ?? idx}`,
    size: v.size || "",
    color: v.color || "",
    price: v.price?.toString() || "",
    stock_quantity: v.stockQuantity?.toString() || "0",
    sku: v.sku || "",
  }));
}

const ProductModalContent = ({
  isEditing,
  formData,
  editingProduct,
  categories: externalCategories,
  suppliers: externalSuppliers,
  onClose,
  onFormDataChange,
  onSave,
  loading = false,
}: Omit<ProductModalProps, "isOpen">) => {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failedPreviewUrl, setFailedPreviewUrl] = useState("");
  const [resolvingImage, setResolvingImage] = useState(false);
  const previewImageUrl = normalizeImageUrl(formData.imageUrl);
  const previewLoadFailed =
    Boolean(previewImageUrl) && failedPreviewUrl === previewImageUrl;

  const handleResolveFromWebpage = async () => {
    if (!previewImageUrl || resolvingImage) return;
    try {
      setResolvingImage(true);
      const result = await productApi.resolveImageUrl(previewImageUrl);
      if (result.resolvedUrl) {
        onFormDataChange({ ...formData, imageUrl: result.resolvedUrl });
        setFailedPreviewUrl("");
        toast.success("Đã lấy được link ảnh trực tiếp!");
      }
    } catch (error) {
      const msg = axios.isAxiosError(error)
        ? (error.response?.data as { message?: string } | undefined)?.message
        : undefined;
      toast.warning(
        msg ||
          "Không lấy được ảnh tự động. Hãy chuột phải vào ảnh trên web gốc và chọn 'Sao chép địa chỉ hình ảnh'."
      );
    } finally {
      setResolvingImage(false);
    }
  };
  const [variants, setVariants] = useState<ProductModalVariant[]>(() =>
    buildInitialVariants(isEditing, editingProduct)
  );
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [variantForm, setVariantForm] =
    useState<ProductModalVariant>(EMPTY_VARIANT);
  const [fetchedCategories, setFetchedCategories] = useState<Category[]>([]);
  const [fetchedSuppliers, setFetchedSuppliers] = useState<Supplier[]>([]);

  const categories = externalCategories ?? fetchedCategories;
  const suppliers = externalSuppliers ?? fetchedSuppliers;

  useEffect(() => {
    let cancelled = false;
    if (!externalCategories) {
      productApi
        .getCategories()
        .then((data) => {
          if (!cancelled) setFetchedCategories(Array.isArray(data) ? data : []);
        })
        .catch(() => {});
    }
    if (!externalSuppliers) {
      supplierApi
        .getAll()
        .then((data) => {
          if (!cancelled) setFetchedSuppliers(Array.isArray(data) ? data : []);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [externalCategories, externalSuppliers]);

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

  const handleVariantInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setVariantForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const loadVariantToEdit = (variant: ProductModalVariant) => {
    setVariantForm(variant);
    setEditingVariantId(variant.tempId || null);
  };

  const cancelEditVariant = () => {
    setEditingVariantId(null);
    setVariantForm(EMPTY_VARIANT);
  };

  const addVariant = () => {
    if (
      !variantForm.size.trim() ||
      !variantForm.color.trim() ||
      !variantForm.price.toString().trim()
    ) {
      toast.error("Vui lòng điền đầy đủ Size, Màu, Giá");
      return;
    }

    const normalizedVariant: ProductModalVariant = {
      ...variantForm,
      size: variantForm.size.trim(),
      color: variantForm.color.trim(),
      stock_quantity: variantForm.stock_quantity.toString().trim() || "0",
    };

    if (editingVariantId) {
      setVariants((prev) =>
        prev.map((v) =>
          (v.tempId || "") === editingVariantId
            ? { ...normalizedVariant, tempId: editingVariantId }
            : v
        )
      );
      cancelEditVariant();
      toast.success("Cập nhật phân loại thành công");
    } else {
      const newVariant: ProductModalVariant = {
        ...normalizedVariant,
        tempId: `temp_${Date.now()}_${Math.random()}`,
      };
      setVariants((prev) => [...prev, newVariant]);
      setVariantForm(EMPTY_VARIANT);
      toast.success("Thêm phân loại thành công");
    }
  };

  const removeVariant = (
    event: MouseEvent<HTMLButtonElement>,
    tempId?: string
  ) => {
    event.stopPropagation();
    if (tempId && tempId === editingVariantId) {
      cancelEditVariant();
    }
    setVariants((prev) => prev.filter((v) => v.tempId !== tempId));
    toast.success("Xóa phân loại thành công");
  };

  const handleModalSave = async () => {
    const result = productController.validateProduct(formData);

    if (!result.success) {
      toast.error(result.message);
      if (result.field && result.message) {
        setErrors({ [result.field]: result.message });
      }
      return;
    }

    if (!isEditing && variants.length === 0) {
      toast.warning("Vui lòng thêm ít nhất 1 kích cỡ/màu/giá");
      return;
    }

    try {
      await onSave(variants);
      setVariants([]);
      setErrors({});
      onClose();
    } catch {
      // API handler displays toast error
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={() => !loading && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-[780px] flex-col overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EAE8E3] px-6 py-4">
          <div className="flex items-center gap-2.5">
            {isEditing ? (
              <Pencil className="h-4 w-4 text-[#141414]" />
            ) : (
              <PackagePlus className="h-4 w-4 text-[#141414]" />
            )}
            <h2 className="text-[15px] font-bold text-[#141414]">
              {isEditing ? "Chỉnh sửa sản phẩm" : "Thêm sản phẩm"}
            </h2>
            {isEditing && editingProduct && (
              <span className="rounded-md bg-[#F6EFE0] px-2.5 py-0.5 text-[11px] font-bold text-[#8B6B2E]">
                Mã #{editingProduct.id}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            aria-label="Đóng"
            className="cursor-pointer rounded-full p-1 text-neutral-400 transition hover:bg-neutral-100 hover:text-[#141414] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 2-Column Body */}
        <div className="grid flex-1 grid-cols-1 divide-y divide-[#EAE8E3] overflow-y-auto md:grid-cols-2 md:divide-x md:divide-y-0">
          {/* Left Column: Product Info */}
          <div className="space-y-4 p-6">
            {/* Name */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                TÊN SẢN PHẨM <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="name"
                placeholder="Nhập tên sản phẩm..."
                value={formData.name}
                onChange={handleInputChange}
                className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-[13px] text-[#141414] placeholder:text-neutral-400 outline-none transition ${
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

            {/* Brand */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                THƯƠNG HIỆU <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="brandText"
                placeholder="H&Q"
                value={formData.brandText}
                onChange={handleInputChange}
                className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-[13px] text-[#141414] placeholder:text-neutral-400 outline-none transition ${
                  errors.brandText
                    ? "border-red-400 focus:border-red-500"
                    : "border-[#EAE8E3] focus:border-[#141414]"
                }`}
              />
              {errors.brandText && (
                <p className="mt-1 text-[11px] font-medium text-red-600">
                  {errors.brandText}
                </p>
              )}
            </div>

            {/* Category & Supplier */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                  DANH MỤC <span className="text-red-500">*</span>
                </label>
                <div className="relative mt-1.5">
                  <select
                    name="categoryId"
                    value={formData.categoryId}
                    onChange={handleInputChange}
                    className={`w-full cursor-pointer appearance-none rounded-xl border bg-white py-2.5 pl-3.5 pr-8 text-[13px] font-medium text-[#141414] outline-none transition ${
                      errors.categoryId
                        ? "border-red-400 focus:border-red-500"
                        : "border-[#EAE8E3] focus:border-[#141414]"
                    }`}
                  >
                    <option value="">Chọn danh mục</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={String(cat.id)}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                </div>
                {errors.categoryId && (
                  <p className="mt-1 text-[11px] font-medium text-red-600">
                    {errors.categoryId}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                  NHÀ CUNG CẤP <span className="text-red-500">*</span>
                </label>
                <div className="relative mt-1.5">
                  {suppliers.length > 0 ? (
                    <>
                      <select
                        name="supplierId"
                        value={formData.supplierId}
                        onChange={handleInputChange}
                        className={`w-full cursor-pointer appearance-none rounded-xl border bg-white py-2.5 pl-3.5 pr-8 text-[13px] font-medium text-[#141414] outline-none transition ${
                          errors.supplierId
                            ? "border-red-400 focus:border-red-500"
                            : "border-[#EAE8E3] focus:border-[#141414]"
                        }`}
                      >
                        <option value="">Chọn NCC</option>
                        {suppliers.map((sup) => (
                          <option key={sup.id} value={String(sup.id)}>
                            {sup.name}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                    </>
                  ) : (
                    <input
                      type="number"
                      name="supplierId"
                      placeholder="ID NCC"
                      value={formData.supplierId}
                      onChange={handleInputChange}
                      className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-[13px] text-[#141414] placeholder:text-neutral-400 outline-none transition ${
                        errors.supplierId
                          ? "border-red-400 focus:border-red-500"
                          : "border-[#EAE8E3] focus:border-[#141414]"
                      }`}
                    />
                  )}
                </div>
                {errors.supplierId && (
                  <p className="mt-1 text-[11px] font-medium text-red-600">
                    {errors.supplierId}
                  </p>
                )}
              </div>
            </div>

            {/* Image URL + inline preview thumbnail */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                URL ẢNH SẢN PHẨM <span className="text-red-500">*</span>
              </label>
              <div
                className={`mt-1.5 flex items-center gap-2.5 rounded-xl border bg-white px-3 py-2 transition ${
                  errors.imageUrl
                    ? "border-red-400 focus-within:border-red-500"
                    : "border-[#EAE8E3] focus-within:border-[#141414]"
                }`}
              >
                {previewImageUrl && (
                  <img
                    key={previewImageUrl}
                    src={getSafeProductImage(previewImageUrl)}
                    alt="Xem trước ảnh"
                    referrerPolicy="no-referrer"
                    onLoad={(event) => {
                      handleProductImageLoad(event);
                      setFailedPreviewUrl("");
                    }}
                    onError={(event) => {
                      setFailedPreviewUrl(previewImageUrl);
                      handleProductImageError(event);
                    }}
                    className="h-9 w-9 shrink-0 rounded-lg border border-[#EAE8E3] bg-[#FAF9F6] object-cover"
                  />
                )}
                <input
                  type="text"
                  name="imageUrl"
                  placeholder="Dán link ảnh tại đây..."
                  value={formData.imageUrl}
                  onChange={handleInputChange}
                  className="w-full min-w-0 bg-transparent py-0.5 text-[13px] text-[#141414] placeholder:text-neutral-400 outline-none"
                />
              </div>
              {errors.imageUrl ? (
                <p className="mt-1 text-[11px] font-medium text-red-600">
                  {errors.imageUrl}
                </p>
              ) : (
                previewLoadFailed && (
                  <div className="mt-1.5 space-y-1.5 rounded-lg border border-amber-200 bg-amber-50/80 p-2 text-[11px] text-amber-800">
                    <p className="font-medium">
                      Link này chưa tải được ảnh trực tiếp (có thể bạn đang dán
                      link trang web thay vì link tệp ảnh .jpg/.png).
                    </p>
                    <button
                      type="button"
                      disabled={resolvingImage}
                      onClick={() => void handleResolveFromWebpage()}
                      className="cursor-pointer rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 transition hover:border-amber-500 disabled:opacity-50"
                    >
                      {resolvingImage
                        ? "Đang tìm ảnh..."
                        : "Thử tự lấy ảnh từ trang web"}
                    </button>
                  </div>
                )
              )}
            </div>

            {/* Description */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                MÔ TẢ SẢN PHẨM <span className="text-red-500">*</span>
              </label>
              <textarea
                name="description"
                placeholder="Nhập mô tả chi tiết..."
                value={formData.description}
                onChange={handleInputChange}
                rows={3}
                className={`mt-1.5 w-full resize-y rounded-xl border bg-white px-3.5 py-2.5 text-[13px] leading-relaxed text-[#141414] placeholder:text-neutral-400 outline-none transition ${
                  errors.description
                    ? "border-red-400 focus:border-red-500"
                    : "border-[#EAE8E3] focus:border-[#141414]"
                }`}
              />
              {errors.description && (
                <p className="mt-1 text-[11px] font-medium text-red-600">
                  {errors.description}
                </p>
              )}
            </div>
          </div>

          {/* Right Column: Variants */}
          <div className="space-y-5 p-6">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                THÊM BIẾN THỂ (KÍCH CỠ / MÀU / GIÁ){" "}
                {!isEditing && <span className="text-red-500">*</span>}
              </label>

              {/* Variant Editor Box */}
              <div className="mt-2 space-y-3 rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] p-3.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <span className="block text-[11px] font-bold text-[#141414]">
                      Size
                    </span>
                    <input
                      type="text"
                      name="size"
                      placeholder="Size"
                      value={variantForm.size}
                      onChange={handleVariantInputChange}
                      className="mt-1 w-full rounded-lg border border-[#EAE8E3] bg-white px-3 py-2 text-xs text-[#141414] placeholder:text-neutral-400 outline-none transition focus:border-[#141414]"
                    />
                  </div>
                  <div>
                    <span className="block text-[11px] font-bold text-[#141414]">
                      Màu sắc
                    </span>
                    <input
                      type="text"
                      name="color"
                      placeholder="Màu sắc"
                      value={variantForm.color}
                      onChange={handleVariantInputChange}
                      className="mt-1 w-full rounded-lg border border-[#EAE8E3] bg-white px-3 py-2 text-xs text-[#141414] placeholder:text-neutral-400 outline-none transition focus:border-[#141414]"
                    />
                  </div>
                  <div>
                    <span className="block text-[11px] font-bold text-[#141414]">
                      Giá (VNĐ)
                    </span>
                    <input
                      type="number"
                      name="price"
                      min={0}
                      placeholder="Giá (VNĐ)"
                      value={variantForm.price}
                      onChange={handleVariantInputChange}
                      className="mt-1 w-full rounded-lg border border-[#EAE8E3] bg-white px-3 py-2 text-xs text-[#141414] placeholder:text-neutral-400 outline-none transition focus:border-[#141414]"
                    />
                  </div>
                  <div>
                    <span className="block text-[11px] font-bold text-[#141414]">
                      Số lượng tồn
                    </span>
                    <input
                      type="number"
                      name="stock_quantity"
                      min={0}
                      placeholder="Số lượng tồn"
                      value={variantForm.stock_quantity}
                      onChange={handleVariantInputChange}
                      className="mt-1 w-full rounded-lg border border-[#EAE8E3] bg-white px-3 py-2 text-xs text-[#141414] placeholder:text-neutral-400 outline-none transition focus:border-[#141414]"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={addVariant}
                    className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#141414] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-black"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {editingVariantId ? "Cập nhật biến thể" : "Thêm biến thể"}
                  </button>
                  {editingVariantId && (
                    <button
                      type="button"
                      onClick={cancelEditVariant}
                      className="cursor-pointer rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 text-xs font-bold text-[#141414] transition hover:border-[#141414]"
                    >
                      Hủy
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Variant List */}
            <div>
              <h4 className="text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                DANH SÁCH BIẾN THỂ ({variants.length})
              </h4>

              {variants.length > 0 ? (
                <div className="mt-2 max-h-56 space-y-2 overflow-y-auto pr-0.5">
                  {variants.map((variant) => {
                    const isSelected =
                      (variant.tempId || "") === editingVariantId;

                    return (
                      <div
                        key={variant.tempId}
                        onClick={() => loadVariantToEdit(variant)}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs transition ${
                          isSelected
                            ? "border-[#141414] bg-[#FAF9F6]"
                            : "border-[#EAE8E3] bg-white hover:border-neutral-300"
                        }`}
                      >
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="font-bold text-[#141414]">
                            {variant.size} / {variant.color}
                          </span>
                          <span className="font-semibold text-[#141414]">
                            {Number(variant.price || 0).toLocaleString("vi-VN")}
                            đ
                          </span>
                          <span className="text-neutral-300">•</span>
                          <span className="text-neutral-500">
                            Tồn: {variant.stock_quantity}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => removeVariant(e, variant.tempId)}
                          title="Xóa biến thể"
                          aria-label={`Xóa biến thể ${variant.size} ${variant.color}`}
                          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-red-500 transition hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-2 flex h-24 items-center justify-center rounded-xl border border-dashed border-[#EAE8E3] bg-[#FAF9F6]/70 px-4 text-center text-xs text-neutral-400">
                  Chưa có biến thể nào
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-[#EAE8E3] bg-white px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="cursor-pointer rounded-xl border border-[#EAE8E3] bg-white px-5 py-2.5 text-xs font-bold text-[#141414] transition hover:border-[#141414] disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleModalSave}
            disabled={loading}
            className="cursor-pointer rounded-xl bg-[#141414] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-black disabled:opacity-50"
          >
            {loading
              ? "Đang lưu..."
              : isEditing
                ? "Lưu thay đổi"
                : "Lưu sản phẩm"}
          </button>
        </div>
      </div>
    </div>
  );
};

const ProductModal = ({ isOpen, ...rest }: ProductModalProps) => {
  if (!isOpen) return null;
  const modalKey = rest.isEditing
    ? `edit-${rest.editingProduct?.id ?? "unknown"}`
    : "create";
  return <ProductModalContent key={modalKey} {...rest} />;
};

export default ProductModal;
