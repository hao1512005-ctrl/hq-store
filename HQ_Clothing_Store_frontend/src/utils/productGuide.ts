import { normalizeSearchText } from "./productFilters.ts";

export type ProductGuideCategory =
  | "clothing"
  | "jewelry"
  | "bag"
  | "belt"
  | "accessory";

export interface ProductGuideInput {
  name?: string | null;
  categoryName?: string | null;
  description?: string | null;
  sizes?: string[];
}

export interface SizeGuideSpec {
  eyebrow: string;
  title: string;
  headers: string[];
  rows: string[][];
  note: string;
}

export interface MaterialDetailsSpec {
  summary: string;
  highlights: string[];
  careNote: string;
}

const ACCESSORY_CATEGORY_KEYWORDS = [
  "phu kien",
  "trang suc",
  "tui xach",
  "tui",
  "vi",
  "that lung",
  "khan",
  "mu",
  "non",
  "kinh",
  "tat",
  "vo",
  "giay",
  "dep",
  "accessory",
  "accessories",
  "jewelry",
];

const JEWELRY_KEYWORDS = [
  "hoa tai",
  "bong tai",
  "khuyen tai",
  "day chuyen",
  "vong co",
  "vong tay",
  "lac tay",
  "lac chan",
  "nhan",
  "ghim cai",
  "cai ao",
  "kep toc",
  "tram cai",
  "bang do",
  "trang suc",
  "bac s925",
];

const BAG_KEYWORDS = ["tui tote", "tui xach", "tui deo", "tui cam", "balo", "vi ", "vi cam", "bop ", "clutch"];
const BELT_KEYWORDS = ["that lung", "day nit", "belt"];
const OTHER_ACCESSORY_KEYWORDS = [
  "khan choang",
  "khan len",
  "khan lua",
  "mu ",
  "mu luoi trai",
  "non ",
  "kinh",
  "mat kinh",
  "dong ho",
  "tat ",
  "vo ",
  "gang tay",
  "ca vat",
  "moc khoa",
  "op lung",
  "phu kien",
];

const CLOTHING_SIZE_TOKENS = new Set([
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "2XL",
  "3XL",
]);

function includesAnyKeyword(haystack: string, keywords: string[]): boolean {
  return keywords.some((kw) => haystack.includes(kw));
}

/**
 * Classifies a product as clothing or an accessory subtype using category name,
 * product name/description keywords, and variant size tokens.
 */
export function resolveProductGuideCategory(
  input: ProductGuideInput
): ProductGuideCategory {
  const normCategory = normalizeSearchText(input.categoryName || "");
  const normName = normalizeSearchText(input.name || "");
  const normDesc = normalizeSearchText(input.description || "");
  const combinedText = `${normCategory} ${normName} ${normDesc}`.trim();

  if (includesAnyKeyword(`${normCategory} ${normName}`, JEWELRY_KEYWORDS)) {
    return "jewelry";
  }
  if (includesAnyKeyword(`${normCategory} ${normName}`, BAG_KEYWORDS)) {
    return "bag";
  }
  if (includesAnyKeyword(`${normCategory} ${normName}`, BELT_KEYWORDS)) {
    return "belt";
  }
  if (
    includesAnyKeyword(normCategory, ACCESSORY_CATEGORY_KEYWORDS) ||
    includesAnyKeyword(`${normName} ${normDesc}`, OTHER_ACCESSORY_KEYWORDS)
  ) {
    return "accessory";
  }

  const normalizedSizes = (input.sizes || [])
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

  if (
    normalizedSizes.length > 0 &&
    normalizedSizes.every((s) => !CLOTHING_SIZE_TOKENS.has(s)) &&
    includesAnyKeyword(combinedText, ["freesize", "one size", "tieu chuan", "chuan"])
  ) {
    return "accessory";
  }

  return "clothing";
}

export function isAccessoryProduct(input: ProductGuideInput): boolean {
  return resolveProductGuideCategory(input) !== "clothing";
}

export function getGalleryViewsForProduct(input: ProductGuideInput) {
  if (isAccessoryProduct(input)) {
    return [
      { id: "full", label: "Toàn cảnh", imgClass: "object-center scale-100" },
      { id: "upper", label: "Kiểu dáng", imgClass: "object-top scale-105" },
      { id: "detail", label: "Cận chi tiết", imgClass: "object-center scale-125" },
      { id: "fabric", label: "Bề mặt", imgClass: "object-bottom scale-140" },
    ] as const;
  }

  return [
    { id: "full", label: "Toàn cảnh", imgClass: "object-center scale-100" },
    { id: "upper", label: "Dáng áo", imgClass: "object-top scale-105" },
    { id: "detail", label: "Cận phom", imgClass: "object-center scale-125" },
    { id: "fabric", label: "Chất liệu", imgClass: "object-bottom scale-140" },
  ] as const;
}

export function getProductSizeGuide(input: ProductGuideInput): SizeGuideSpec {
  const kind = resolveProductGuideCategory(input);
  const availableSizesText = (input.sizes || [])
    .map((s) => s.trim())
    .filter(Boolean)
    .join(", ");

  if (kind === "jewelry") {
    return {
      eyebrow: "H&Q ACCESSORY & FIT GUIDE",
      title: "Hướng dẫn kích thước trang sức & phụ kiện",
      headers: ["Dòng sản phẩm", "Kích thước chuẩn", "Gợi ý sử dụng"],
      rows: [
        [
          "Bông tai / Ghim cài",
          "Độ dài / đường kính ~1.2 – 2.5 cm",
          "Trọng lượng nhẹ, chốt gài chắc chắn êm tai cả ngày",
        ],
        [
          "Dây chuyền / Vòng cổ",
          "40 – 45 cm (+5 cm dây nối)",
          "Điều chỉnh nấc cài linh hoạt theo dáng cổ áo",
        ],
        [
          "Nhẫn / Vòng tay",
          "Size 6–8 (~16–18 mm) / FreeSize",
          availableSizesText
            ? `Phiên bản hiện có: ${availableSizesText}`
            : "Thiết kế bo tròn vừa vặn, dễ phối nhiều phong cách",
        ],
      ],
      note: "Trang sức và phụ kiện H&Q được chế tác theo tỷ lệ gọn nhẹ, chuẩn xác từng milimet. Nếu cần đo kích thước thực tế của mẫu đang xem, vui lòng liên hệ CSKH 1900 6088.",
    };
  }

  if (kind === "bag") {
    return {
      eyebrow: "H&Q ACCESSORY & FIT GUIDE",
      title: "Hướng dẫn kích thước túi & ví H&Q",
      headers: ["Phân loại", "Thông số chuẩn", "Sức chứa gợi ý"],
      rows: [
        [
          "Túi Tote / Đeo vai",
          "Rộng ~32–38 cm × Cao ~28–34 cm",
          "Đựng vừa laptop 13–14 inch, sổ tay và vật dụng cá nhân",
        ],
        [
          "Túi đeo chéo / Mini",
          "Rộng ~20–24 cm × Cao ~14–18 cm",
          "Vừa điện thoại, ví ngắn, son và chìa khóa hằng ngày",
        ],
        [
          "Tiêu chuẩn / FreeSize",
          availableSizesText || "One Size",
          "Dây đeo có thể tăng giảm độ dài linh hoạt theo chiều cao",
        ],
      ],
      note: "Thông số túi được cân đối theo vóc dáng người Việt, giữ phom gọn gàng khi mang tay hoặc đeo vai hằng ngày.",
    };
  }

  if (kind === "belt") {
    return {
      eyebrow: "H&Q ACCESSORY & FIT GUIDE",
      title: "Hướng dẫn chọn size thắt lưng",
      headers: ["Size", "Vòng eo phù hợp", "Chiều dài dây"],
      rows: [
        ["S / M", "68 – 80 cm", "105 cm (cắt / đục lỗ điều chỉnh được)"],
        ["L / XL", "80 – 96 cm", "115 – 120 cm"],
        [
          "FreeSize",
          "68 – 94 cm",
          availableSizesText
            ? `Kích cỡ hiện có: ${availableSizesText}`
            : "Thiết kế đục sẵn nhiều nấc lỗ tiện dụng",
        ],
      ],
      note: "Nên chọn chiều dài thắt lưng lớn hơn số đo vòng eo thực tế khoảng 15–20 cm để phần đuôi dây cài cân đối.",
    };
  }

  if (kind === "accessory") {
    return {
      eyebrow: "H&Q ACCESSORY & FIT GUIDE",
      title: "Hướng dẫn kích thước phụ kiện",
      headers: ["Phân loại", "Kích thước chuẩn", "Đặc điểm"],
      rows: [
        [
          "FreeSize / Tiêu chuẩn",
          availableSizesText || "One Size",
          "Thiết kế tối giản dễ phối cùng áo sơ mi, blazer và trang phục thường ngày",
        ],
        [
          "Khăn / Mũ / Kính",
          "Chu vi & tỷ lệ tiêu chuẩn người lớn",
          "Độ co giãn nhẹ hoặc quai/chốt điều chỉnh vừa vặn thoải mái",
        ],
      ],
      note: "Phụ kiện H&Q được thiết kế theo tỷ lệ tiêu chuẩn, ưu tiên sự gọn nhẹ và thoải mái khi sử dụng hằng ngày.",
    };
  }

  return {
    eyebrow: "H&Q STUDIO SIZE CHART",
    title: "Hướng dẫn chọn kích thước chuẩn",
    headers: ["Size", "Chiều cao", "Cân nặng", "Vòng ngực"],
    rows: [
      ["S", "1m60 - 1m68", "52 - 60 kg", "88 - 94 cm"],
      ["M", "1m68 - 1m75", "60 - 68 kg", "94 - 100 cm"],
      ["L", "1m74 - 1m80", "68 - 76 kg", "100 - 106 cm"],
      ["XL", "1m78 - 1m86", "76 - 85 kg", "106 - 112 cm"],
    ],
    note: "Nếu bạn đang phân vân giữa hai kích thước, hãy chọn tăng 1 size để mặc thoải mái theo phom dáng đương đại.",
  };
}

export function getProductMaterialDetails(
  input: ProductGuideInput
): MaterialDetailsSpec {
  const kind = resolveProductGuideCategory(input);

  if (kind === "jewelry") {
    return {
      summary:
        "Chất liệu hợp kim chọn lọc / bạc S925 mạ sáng mịn, hạn chế oxy hóa và nhẹ nhàng khi đeo suốt ngày dài.",
      highlights: [
        "Gia công tinh xảo từng chi tiết nhỏ, chốt gài chắc chắn an toàn cho làn da.",
        "Bề mặt giữ độ sáng bóng thẩm mỹ cao, dễ phối trang phục công sở lẫn dạo phố.",
      ],
      careNote:
        "Bảo quản trong hộp kín khô ráo sau khi sử dụng; tránh tiếp xúc trực tiếp với nước hoa, hóa chất hoặc chất tẩy rửa.",
    };
  }

  if (kind === "bag") {
    return {
      summary:
        "Chất liệu vải canvas / da tổng hợp dày dặn, bề mặt xử lý chống bám bẩn nhẹ và giữ đứng phom túi bền đẹp.",
      highlights: [
        "Khóa kéo và móc kim loại chắc chắn, chịu lực tốt cho nhu cầu mang hằng ngày.",
        "Ngăn chứa bố trí khoa học với lớp lót mịn bảo vệ đồ dùng cá nhân.",
      ],
      careNote:
        "Lau sạch bằng khăn mềm ẩm, tránh giặt máy hoặc phơi trực tiếp dưới nắng gắt để giữ màu và phom túi.",
    };
  }

  if (kind === "belt") {
    return {
      summary:
        "Dây da tuyển chọn bề mặt mịn chắc kết hợp đầu khóa hợp kim phủ mờ chống trầy xước chuẩn mực H&Q Studio.",
      highlights: [
        "Bản dây cân đối dễ luồn qua cạp quần tây, jeans và chân váy.",
        "Các nấc lỗ gia công sắc nét, hạn chế gãy nếp khi uốn cong.",
      ],
      careNote:
        "Treo thẳng hoặc cuộn lỏng ở nơi thoáng mát, tránh ẩm mốc và nhiệt độ cao.",
    };
  }

  if (kind === "accessory") {
    return {
      summary:
        "Chất liệu phụ kiện chọn lọc kỹ lưỡng, bề mặt hoàn thiện tinh tế cùng kết cấu bền nhẹ chuẩn mực H&Q Studio.",
      highlights: [
        "Trọng lượng nhẹ và kích thước cân đối, mang lại cảm giác dễ chịu khi sử dụng.",
        "Bảng màu trung tính tối giản, dễ kết hợp cùng nhiều phong cách trang phục.",
      ],
      careNote:
        "Vệ sinh nhẹ nhàng bằng khăn mềm khô và bảo quản ở nơi thoáng khí, tránh va đập mạnh.",
    };
  }

  return {
    summary:
      "Chất liệu chọn lọc bền phom, thoáng khí và hoàn thiện đường may tối giản chuẩn mực H&Q Studio.",
    highlights: ["Phom dáng được căn chỉnh cân đối theo tỷ lệ hình thể hiện đại."],
    careNote:
      "Nên giặt nhẹ ở nhiệt độ thường, không dùng chất tẩy mạnh và là/ủi ở mức nhiệt vừa phải.",
  };
}
