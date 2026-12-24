import { useMemo, useState } from "react";
import axios from "axios";
import { ChevronDown, FileText, Pencil, X } from "lucide-react";
import { toast } from "react-toastify";
import { productApi, type NewsManagerItem } from "../services/api";
import { newsController } from "../services/controller";
import {
  getSafeProductImage,
  handleProductImageError,
  handleProductImageLoad,
  normalizeImageUrl,
} from "../utils/imageFallback";

export interface NewsFormData {
  title: string;
  category: string;
  description: string;
  content: string;
  imgUrl: string;
  publishDate: string;
  isPublished: boolean;
}

interface NewsModalProps {
  isOpen: boolean;
  editingNews: NewsManagerItem | null;
  formData: NewsFormData;
  onClose: () => void;
  onFormChange: (field: string, value: string | boolean) => void;
  onSave: () => Promise<void> | void;
  isSaving?: boolean;
}

const DEFAULT_CATEGORIES = [
  "Tin tức",
  "Lifestyle",
  "Editorial",
  "Sự kiện",
  "Bộ sưu tập",
  "Thời trang",
];

const NewsModalContent = ({
  editingNews,
  formData,
  onClose,
  onFormChange,
  onSave,
  isSaving = false,
}: Omit<NewsModalProps, "isOpen">) => {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failedPreviewUrl, setFailedPreviewUrl] = useState("");
  const [resolvingImage, setResolvingImage] = useState(false);
  const isPublished = formData.isPublished;
  const previewImageUrl = normalizeImageUrl(formData.imgUrl);
  const previewLoadFailed =
    Boolean(previewImageUrl) && failedPreviewUrl === previewImageUrl;

  const handleResolveFromWebpage = async () => {
    if (!previewImageUrl || resolvingImage) return;
    try {
      setResolvingImage(true);
      const result = await productApi.resolveImageUrl(previewImageUrl);
      if (result.resolvedUrl) {
        onFormChange("imgUrl", result.resolvedUrl);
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

  const categoryOptions = useMemo(() => {
    const current = formData.category?.trim();
    if (current && !DEFAULT_CATEGORIES.includes(current)) {
      return [current, ...DEFAULT_CATEGORIES];
    }
    return DEFAULT_CATEGORIES;
  }, [formData.category]);

  const handleInputChange = (field: string, value: string) => {
    onFormChange(field, value);
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleModalSave = async () => {
    try {
      const validationResult = newsController.validateNews(formData);

      if (!validationResult.success) {
        setErrors({
          [validationResult.field || "general"]:
            validationResult.message || "Lỗi không xác định",
        });
        toast.error(validationResult.message);
        return;
      }

      setErrors({});
      await onSave();
    } catch {
      toast.error("Lỗi kiểm tra dữ liệu");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={() => !isSaving && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-[500px] flex-col overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EAE8E3] px-6 py-4">
          <div className="flex items-center gap-2.5">
            {editingNews ? (
              <Pencil className="h-4 w-4 text-[#141414]" />
            ) : (
              <FileText className="h-4 w-4 text-[#141414]" />
            )}
            <h2 className="text-[15px] font-bold text-[#141414]">
              {editingNews ? "Chỉnh sửa tin tức" : "Thêm tin tức mới"}
            </h2>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="Đóng"
            className="cursor-pointer rounded-full p-1 text-neutral-400 transition hover:bg-neutral-100 hover:text-[#141414] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 pb-4 pt-5">
          {/* Title */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
              TIÊU ĐỀ <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              placeholder="Nhập tiêu đề bài viết..."
              value={formData.title}
              onChange={(e) => handleInputChange("title", e.target.value)}
              className={`mt-1.5 w-full rounded-xl border bg-[#F5F4F0] px-3.5 py-2.5 text-[13px] font-medium text-[#141414] placeholder:font-normal placeholder:text-neutral-400 outline-none transition focus:bg-white ${
                errors.title
                  ? "border-red-400 focus:border-red-500"
                  : "border-[#EAE8E3] focus:border-[#141414]"
              }`}
            />
            {errors.title && (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {errors.title}
              </p>
            )}
          </div>

          {/* Category & Publish Date */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                DANH MỤC <span className="text-red-500">*</span>
              </label>
              <div className="relative mt-1.5">
                <select
                  value={formData.category}
                  onChange={(e) =>
                    handleInputChange("category", e.target.value)
                  }
                  className={`w-full cursor-pointer appearance-none rounded-xl border bg-white py-2.5 pl-3.5 pr-9 text-[13px] font-medium text-[#141414] outline-none transition ${
                    errors.category
                      ? "border-red-400 focus:border-red-500"
                      : "border-[#EAE8E3] focus:border-[#141414]"
                  }`}
                >
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              </div>
              {errors.category && (
                <p className="mt-1 text-[11px] font-medium text-red-600">
                  {errors.category}
                </p>
              )}
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                NGÀY ĐĂNG <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={formData.publishDate}
                onChange={(e) =>
                  handleInputChange("publishDate", e.target.value)
                }
                className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-[13px] text-[#141414] outline-none transition ${
                  errors.publishDate
                    ? "border-red-400 focus:border-red-500"
                    : "border-[#EAE8E3] focus:border-[#141414]"
                }`}
              />
              {errors.publishDate && (
                <p className="mt-1 text-[11px] font-medium text-red-600">
                  {errors.publishDate}
                </p>
              )}
            </div>
          </div>

          {/* Short Description */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
              MÔ TẢ NGẮN <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              placeholder="Mô tả ngắn gọn nội dung bài viết..."
              value={formData.description}
              onChange={(e) => handleInputChange("description", e.target.value)}
              className={`mt-1.5 w-full rounded-xl border bg-[#F5F4F0] px-3.5 py-2.5 text-[13px] text-[#141414] placeholder:text-neutral-400 outline-none transition focus:bg-white ${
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

          {/* Full Content */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
              NỘI DUNG CHI TIẾT <span className="text-red-500">*</span>
            </label>
            <textarea
              placeholder="Nhập nội dung chi tiết bài viết tại đây..."
              value={formData.content}
              onChange={(e) => handleInputChange("content", e.target.value)}
              rows={3}
              className={`mt-1.5 w-full resize-y rounded-xl border bg-[#F5F4F0] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#141414] placeholder:text-neutral-400 outline-none transition focus:bg-white ${
                errors.content
                  ? "border-red-400 focus:border-red-500"
                  : "border-[#EAE8E3] focus:border-[#141414]"
              }`}
            />
            {errors.content && (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {errors.content}
              </p>
            )}
          </div>

          {/* Cover Image URL + Inline Preview Thumbnail */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
              URL ẢNH ĐẠI DIỆN
            </label>
            <div
              className={`mt-1.5 flex items-center gap-2.5 rounded-xl border bg-[#F5F4F0] px-3 py-2 transition focus-within:bg-white ${
                errors.imgUrl
                  ? "border-red-400 focus-within:border-red-500"
                  : "border-[#EAE8E3] focus-within:border-[#141414]"
              }`}
            >
              {previewImageUrl && (
                <img
                  key={previewImageUrl}
                  src={getSafeProductImage(previewImageUrl)}
                  alt="Xem trước ảnh bài viết"
                  referrerPolicy="no-referrer"
                  onLoad={(event) => {
                    handleProductImageLoad(event);
                    setFailedPreviewUrl("");
                  }}
                  onError={(event) => {
                    setFailedPreviewUrl(previewImageUrl);
                    handleProductImageError(event);
                  }}
                  className="h-8 w-8 shrink-0 rounded-lg border border-[#EAE8E3] bg-white object-cover"
                />
              )}
              <input
                type="text"
                placeholder="Dán link ảnh bìa bài viết..."
                value={formData.imgUrl}
                onChange={(e) => handleInputChange("imgUrl", e.target.value)}
                className="w-full min-w-0 bg-transparent py-0.5 text-[13px] text-[#141414] placeholder:text-neutral-400 outline-none"
              />
            </div>
            {errors.imgUrl ? (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {errors.imgUrl}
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

          {/* Publish Status Switch */}
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              role="switch"
              aria-checked={isPublished}
              aria-label={
                editingNews ? "Trạng thái xuất bản bài viết" : "Xuất bản ngay"
              }
              onClick={() => onFormChange("isPublished", !isPublished)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors ${
                isPublished ? "bg-emerald-500" : "bg-neutral-300"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                  isPublished ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
            <div
              onClick={() => onFormChange("isPublished", !isPublished)}
              className="cursor-pointer select-none"
            >
              <p className="text-[13px] font-bold text-[#141414]">
                {isPublished
                  ? editingNews
                    ? "Đã xuất bản"
                    : "Xuất bản ngay"
                  : "Tạm ẩn bài viết"}
              </p>
              <p className="text-[11px] text-neutral-400">
                {isPublished
                  ? editingNews
                    ? "Bài viết đang hiển thị trên website"
                    : "Hiển thị trên website ngay khi lưu"
                  : "Lưu ở trạng thái ẩn, chưa hiển thị trên website"}
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-6 pb-5 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="cursor-pointer rounded-xl border border-[#EAE8E3] bg-white px-5 py-2.5 text-xs font-bold text-[#141414] transition hover:border-[#141414] disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleModalSave}
            disabled={isSaving}
            className="cursor-pointer rounded-xl bg-[#141414] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-black disabled:opacity-50"
          >
            {isSaving
              ? "Đang lưu..."
              : editingNews
                ? "Lưu thay đổi"
                : "Đăng bài viết"}
          </button>
        </div>
      </div>
    </div>
  );
};

const NewsModal = ({ isOpen, ...rest }: NewsModalProps) => {
  if (!isOpen) return null;
  const modalKey = rest.editingNews
    ? `edit-news-${rest.editingNews.id}`
    : "create-news";
  return <NewsModalContent key={modalKey} {...rest} />;
};

export default NewsModal;
