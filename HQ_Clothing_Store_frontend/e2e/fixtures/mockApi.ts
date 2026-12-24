import type { Page, Route } from "@playwright/test";

export interface MockVariant {
  id: number;
  productId: number;
  size: string;
  color: string;
  price: number;
  stockQuantity: number;
  sku: string;
}

export interface MockProduct {
  id: number;
  name: string;
  brandText: string;
  imageUrl: string;
  description: string;
  categoryId: number;
  variants: MockVariant[];
}

export interface MockCartItem {
  id: number;
  variantId: number;
  quantity: number;
}

export interface MockOrder {
  id: number;
  userId: number;
  orderCode: string;
  fullName: string;
  email: string;
  phone: string;
  address: string;
  totalAmount: number;
  status: "Pending" | "Shipping" | "Success" | "Cancel";
  paymentMethod: "COD" | "QR" | "VNPay";
  paymentStatus: "Unpaid" | "Paid" | "NeedsReconciliation";
  orderDate: string;
  paymentDate: string | null;
  items: {
    id: number;
    variantId: number;
    productId: number;
    productName: string;
    size: string;
    color: string;
    priceAtPurchase: number;
    quantity: number;
    image: string;
  }[];
}

export interface MockNotification {
  id: number;
  userId: number;
  orderId: number | null;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface MockNews {
  id: number;
  category: string;
  title: string;
  description: string;
  content: string;
  imgUrl: string;
  publishDate: string;
  isPublished: boolean;
  createdAt: string;
}

const PLACEHOLDER_SVG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='400'%3E%3Crect width='100%25' height='100%25' fill='%23F3F2EE'/%3E%3C/svg%3E";

export interface MockBackendState {
  products: MockProduct[];
  reviewRatingsByProduct: Record<number, number>;
  cartItems: MockCartItem[];
  orders: MockOrder[];
  notifications: MockNotification[];
  news: MockNews[];
  nextCartItemId: number;
  nextOrderId: number;
  nextNotificationId: number;
  nextNewsId: number;
}

export function createDefaultMockState(): MockBackendState {
  const catalog: { id: number; name: string; categoryId: number; price: number; rating: number; stock: number }[] = [
    { id: 1, name: "Áo Khoác Blazer Tối Giản", categoryId: 1, price: 850000, rating: 4.0, stock: 10 },
    { id: 2, name: "Áo Len Cổ Lọ Cashmere", categoryId: 1, price: 650000, rating: 5.0, stock: 8 },
    { id: 3, name: "Quần Âu Ống Đứng", categoryId: 2, price: 520000, rating: 3.0, stock: 5 },
    { id: 4, name: "Áo Sơ Mi Linen Trắng", categoryId: 1, price: 420000, rating: 2.0, stock: 4 },
    { id: 5, name: "Túi Tote Canvas Đen", categoryId: 3, price: 290000, rating: 1.0, stock: 6 },
    { id: 6, name: "Áo Cardigan Dệt Kim", categoryId: 1, price: 580000, rating: 4.8, stock: 7 },
    { id: 7, name: "Quần Jeans Selvedge", categoryId: 2, price: 790000, rating: 4.9, stock: 9 },
    { id: 8, name: "Áo Polo Minimalist", categoryId: 1, price: 390000, rating: 4.7, stock: 12 },
    { id: 9, name: "Thắt Lưng Da Ý", categoryId: 3, price: 450000, rating: 5.0, stock: 6 },
    { id: 10, name: "Áo Khoác Trench Dáng Dài", categoryId: 1, price: 1250000, rating: 4.9, stock: 4 },
    { id: 11, name: "Quần Shorts Kaki", categoryId: 2, price: 350000, rating: 4.6, stock: 8 },
    { id: 12, name: "Khăn Choàng Len Merino", categoryId: 3, price: 320000, rating: 5.0, stock: 5 },
  ];

  const products: MockProduct[] = catalog.map((item) => ({
    id: item.id,
    name: item.name,
    brandText: "H&Q ATELIER",
    imageUrl: PLACEHOLDER_SVG,
    description: `${item.name} thiết kế tối giản phong cách đương đại.`,
    categoryId: item.categoryId,
    variants:
      item.id === 1
        ? [
            {
              id: 101,
              productId: 1,
              size: "M",
              color: "Đen",
              price: item.price,
              stockQuantity: item.stock,
              sku: "HQ-1-M-BLK",
            },
            {
              id: 102,
              productId: 1,
              size: "L",
              color: "Xanh Navy",
              price: item.price,
              stockQuantity: 6,
              sku: "HQ-1-L-NVY",
            },
          ]
        : [
            {
              id: item.id * 100 + 1,
              productId: item.id,
              size: "M",
              color: "Đen",
              price: item.price,
              stockQuantity: item.stock,
              sku: `HQ-${item.id}-M`,
            },
          ],
  }));

  const reviewRatingsByProduct: Record<number, number> = {};
  for (const item of catalog) {
    reviewRatingsByProduct[item.id] = item.rating;
  }

  return {
    products,
    reviewRatingsByProduct,
    cartItems: [],
    orders: [],
    notifications: [],
    news: [
      {
        id: 1,
        category: "Phong cách",
        title: "Cách bảo quản quần áo Linen luôn như mới",
        description:
          "Mẹo giặt và là ủi đồ Linen để giữ được độ bền và vẻ đẹp tự nhiên.",
        content: "Hướng dẫn chi tiết chăm sóc sợi Linen tự nhiên tại nhà.",
        imgUrl: "",
        publishDate: "2026-06-25T00:00:00",
        isPublished: true,
        createdAt: "2026-06-25T00:00:00",
      },
    ],
    nextCartItemId: 1,
    nextOrderId: 500,
    nextNotificationId: 1,
    nextNewsId: 2,
  };
}

function jsonResponse(route: Route, status: number, data: unknown) {
  return route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(data),
  });
}

export async function seedAdminSession(page: Page) {
  const authPayload = {
    message: "Đăng nhập thành công!",
    token: "jwt-admin-1",
    user: {
      id: 1,
      email: "admin@hqstore.vn",
      full_name: "Quản Trị Viên",
      role: "Admin",
    },
  };

  await page.addInitScript((payload) => {
    sessionStorage.setItem("auth", JSON.stringify(payload));
    sessionStorage.setItem("userId", String(payload.user.id));
  }, authPayload);
}

export async function seedCustomerSession(page: Page) {
  const authPayload = {
    message: "Đăng nhập thành công!",
    token: "jwt-customer-10",
    user: {
      id: 10,
      email: "customer@hqstore.vn",
      full_name: "Nguyễn Khách Hàng",
      role: "Customer",
      phone: "0901234567",
      address: "120 Phố Huế, Hà Nội",
    },
  };

  await page.addInitScript((payload) => {
    sessionStorage.setItem("auth", JSON.stringify(payload));
    sessionStorage.setItem("userId", String(payload.user.id));
    sessionStorage.setItem("wishlistVariantIds", JSON.stringify([]));
  }, authPayload);
}

export async function installMockApi(
  page: Page,
  state: MockBackendState = createDefaultMockState()
): Promise<MockBackendState> {
  // Stub external VietQR image generation for deterministic headless CI runs
  await page.route("https://img.vietqr.io/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "image/svg+xml",
      body: "<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><rect width='100%' height='100%' fill='#ffffff'/><text x='50%' y='50%' dominant-baseline='middle' text-anchor='middle' font-size='14'>VIETQR-TEST</text></svg>",
    })
  );

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method().toUpperCase();
    const apiIdx = url.pathname.toLowerCase().indexOf("/api/");
    const subPath =
      apiIdx >= 0 ? url.pathname.slice(apiIdx + 4).toLowerCase() : url.pathname.toLowerCase();
    const authHeader = request.headers()["authorization"] || "";
    const isCustomer = authHeader === "Bearer jwt-customer-10";
    const isAdmin = authHeader === "Bearer jwt-admin-1";
    const isAuthenticated = isCustomer || isAdmin;

    const findVariantAndProduct = (variantId: number) => {
      for (const p of state.products) {
        const v = p.variants.find((item) => item.id === variantId);
        if (v) return { product: p, variant: v };
      }
      return null;
    };

    const parseBody = <T>(): T => {
      try {
        const parsed = JSON.parse(request.postData() || "{}") as Record<string, unknown>;
        const normalized: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(parsed)) {
          normalized[k] = v;
          normalized[k.charAt(0).toLowerCase() + k.slice(1)] = v;
        }
        return normalized as T;
      } catch {
        return {} as T;
      }
    };

    // Auth endpoints
    if (subPath === "/auth/login" && method === "POST") {
      const body = parseBody<{ email?: string; password?: string }>();
      if (body.email === "customer@hqstore.vn" && body.password === "123456") {
        return jsonResponse(route, 200, {
          message: "Đăng nhập thành công!",
          token: "jwt-customer-10",
          user: {
            id: 10,
            email: "customer@hqstore.vn",
            full_name: "Nguyễn Khách Hàng",
            role: "Customer",
            phone: "0901234567",
            address: "120 Phố Huế, Hà Nội",
          },
        });
      }
      if (body.email === "admin@hqstore.vn" && body.password === "admin123") {
        return jsonResponse(route, 200, {
          message: "Đăng nhập thành công!",
          token: "jwt-admin-1",
          user: {
            id: 1,
            email: "admin@hqstore.vn",
            full_name: "Quản Trị Viên",
            role: "Admin",
          },
        });
      }
      return jsonResponse(route, 401, {
        message: "Email hoặc mật khẩu không chính xác!",
      });
    }

    if (subPath.startsWith("/auth/verify-admin/") && method === "GET") {
      if (!isAuthenticated) {
        return jsonResponse(route, 401, { message: "Unauthorized" });
      }
      if (!isAdmin) {
        return jsonResponse(route, 403, {
          message: "Bạn không có quyền truy cập trang quản trị!",
        });
      }
      return jsonResponse(route, 200, { message: "Xác thực Admin thành công!" });
    }

    // Categories / News / Services / Promotions
    if (subPath === "/products/categories" && method === "GET") {
      return jsonResponse(route, 200, [
        { id: 1, name: "Áo khoác" },
        { id: 2, name: "Quần tây" },
        { id: 3, name: "Phụ kiện" },
      ]);
    }

    if (subPath === "/news/titles" && method === "GET") {
      return jsonResponse(
        route,
        200,
        state.news
          .filter((n) => n.isPublished)
          .map((n) => ({ id: n.id, title: n.title, category: n.category }))
      );
    }

    if (subPath === "/news/admin/all" && method === "GET") {
      if (!isAdmin) return jsonResponse(route, 403, { message: "Forbidden" });
      return jsonResponse(route, 200, state.news);
    }

    if (subPath === "/news/admin/create" && method === "POST") {
      if (!isAdmin) return jsonResponse(route, 403, { message: "Forbidden" });
      const body = parseBody<{
        title?: string;
        category?: string;
        description?: string;
        content?: string;
        imgUrl?: string;
        publishDate?: string;
        isPublished?: boolean;
      }>();
      const created: MockNews = {
        id: state.nextNewsId++,
        title: body.title || "",
        category: body.category || "Tin tức",
        description: body.description || "",
        content: body.content || "",
        imgUrl: body.imgUrl || PLACEHOLDER_SVG,
        publishDate: body.publishDate || "2026-12-24",
        isPublished: body.isPublished ?? true,
        createdAt: new Date().toISOString(),
      };
      state.news.unshift(created);
      return jsonResponse(route, 200, {
        id: created.id,
        title: created.title,
        isPublished: created.isPublished,
        message: "Tạo tin tức thành công",
      });
    }

    const adminNewsUpdateMatch = subPath.match(/^\/news\/admin\/(\d+)$/);
    if (adminNewsUpdateMatch && method === "PUT") {
      if (!isAdmin) return jsonResponse(route, 403, { message: "Forbidden" });
      const newsId = Number(adminNewsUpdateMatch[1]);
      const existing = state.news.find((n) => n.id === newsId);
      if (!existing) return jsonResponse(route, 404, { message: "Tin tức không tồn tại" });
      const body = parseBody<{
        title?: string;
        category?: string;
        description?: string;
        content?: string;
        imgUrl?: string;
        publishDate?: string;
        isPublished?: boolean;
      }>();
      if (body.title !== undefined) existing.title = body.title;
      if (body.category !== undefined) existing.category = body.category;
      if (body.description !== undefined) existing.description = body.description;
      if (body.content !== undefined) existing.content = body.content;
      if (body.imgUrl !== undefined) existing.imgUrl = body.imgUrl;
      if (body.publishDate !== undefined) existing.publishDate = body.publishDate;
      if (typeof body.isPublished === "boolean") existing.isPublished = body.isPublished;
      return jsonResponse(route, 200, {
        id: existing.id,
        title: existing.title,
        isPublished: existing.isPublished,
        message: "Cập nhật tin tức thành công",
      });
    }

    const newsDetailMatch = subPath.match(/^\/news\/(\d+)$/);
    if (newsDetailMatch && method === "GET") {
      const newsId = Number(newsDetailMatch[1]);
      const article = state.news.find((n) => n.id === newsId && n.isPublished);
      if (!article) return jsonResponse(route, 404, { message: "Không tìm thấy tin tức" });
      return jsonResponse(route, 200, {
        id: article.id,
        category: article.category,
        title: article.title,
        date: "25/06/2026",
        img: article.imgUrl,
        desc: article.description,
        content: article.content,
      });
    }

    if (subPath === "/news" && method === "GET") {
      return jsonResponse(
        route,
        200,
        state.news
          .filter((n) => n.isPublished)
          .map((n) => ({
            id: n.id,
            category: n.category,
            title: n.title,
            date: "25/06",
            img: n.imgUrl,
            desc: n.description,
          }))
      );
    }

    if (subPath === "/reviews" && method === "GET") {
      return jsonResponse(route, 200, []);
    }

    if (subPath === "/services" && method === "GET") {
      return jsonResponse(route, 200, []);
    }

    if (subPath === "/promotions" && method === "GET") {
      return jsonResponse(route, 200, [
        {
          id: 1,
          code: "SALE20",
          description: "Giảm 20% toàn bộ đơn hàng",
          discountValue: 20,
          discountType: "Percentage",
          discountText: "20%",
          startDate: "01/01/2026",
          endDate: "31/12/2026",
        },
        {
          id: 2,
          code: "GIAM100K",
          description: "Giảm 100.000đ cho đơn từ 0đ",
          discountValue: 100000,
          discountType: "FixedAmount",
          discountText: "100.000đ",
          startDate: "01/01/2026",
          endDate: "31/12/2026",
        },
      ]);
    }

    if (subPath.startsWith("/promotions/validate/") && method === "GET") {
      const code = decodeURIComponent(subPath.split("/promotions/validate/")[1] || "").toUpperCase();
      if (code === "SALE20") {
        return jsonResponse(route, 200, {
          code: "SALE20",
          description: "Giảm 20% toàn bộ đơn hàng",
          discountValue: 20,
          discountType: "Percentage",
        });
      }
      if (code === "GIAM100K") {
        return jsonResponse(route, 200, {
          code: "GIAM100K",
          description: "Giảm 100.000đ",
          discountValue: 100000,
          discountType: "FixedAmount",
        });
      }
      return jsonResponse(route, 404, {
        message: "Mã giảm giá không hợp lệ hoặc đã hết hạn.",
      });
    }

    // Products & Reviews
    if (subPath === "/products" && method === "GET") {
      const catParam = url.searchParams.get("category");
      const categoryId = catParam ? Number(catParam) : null;
      const result = categoryId
        ? state.products.filter((p) => p.categoryId === categoryId)
        : state.products;
      return jsonResponse(route, 200, result);
    }

    const reviewMatch = subPath.match(/^\/products\/(\d+)\/reviews$/);
    if (reviewMatch && method === "GET") {
      const productId = Number(reviewMatch[1]);
      const rating = state.reviewRatingsByProduct[productId] ?? 0;
      return jsonResponse(route, 200, {
        averageRating: rating,
        totalReviews: rating > 0 ? 1 : 0,
        reviews: rating > 0 ? [{ id: productId, rating, comment: "Đánh giá mẫu", userName: "Khách hàng" }] : [],
      });
    }

    const productDetailMatch = subPath.match(/^\/products\/(\d+)$/);
    if (productDetailMatch && method === "GET") {
      const productId = Number(productDetailMatch[1]);
      const product = state.products.find((p) => p.id === productId);
      if (!product) return jsonResponse(route, 404, { message: "Sản phẩm không tồn tại" });
      return jsonResponse(route, 200, product);
    }

    // Wishlist
    if (subPath.startsWith("/wishlist/") && method === "GET") {
      return jsonResponse(route, 200, []);
    }

    // Cart endpoints
    const buildCartPayload = () => ({
      cartId: 1,
      items: state.cartItems
        .map((ci) => {
          const found = findVariantAndProduct(ci.variantId);
          if (!found) return null;
          return {
            id: ci.id,
            variantId: found.variant.id,
            productId: found.product.id,
            productName: found.product.name,
            size: found.variant.size,
            color: found.variant.color,
            price: found.variant.price,
            quantity: ci.quantity,
            total: found.variant.price * ci.quantity,
            image: found.product.imageUrl,
            stockQuantity: found.variant.stockQuantity,
            availableVariants: found.product.variants.map((v) => ({
              id: v.id,
              size: v.size,
              color: v.color,
              price: v.price,
              stockQuantity: v.stockQuantity,
            })),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    });

    if (subPath === "/cart/add" && method === "POST") {
      if (!isAuthenticated) return jsonResponse(route, 401, { message: "Unauthorized" });
      const body = parseBody<{ variantId: number; quantity: number }>();
      const found = findVariantAndProduct(body.variantId);
      if (!found) return jsonResponse(route, 404, { message: "Sản phẩm không tồn tại!" });
      const existing = state.cartItems.find((c) => c.variantId === body.variantId);
      const nextQty = (existing?.quantity ?? 0) + (body.quantity || 1);
      if (found.variant.stockQuantity < nextQty) {
        return jsonResponse(route, 400, { message: "Số lượng trong kho không đủ!" });
      }
      if (existing) {
        existing.quantity = nextQty;
      } else {
        state.cartItems.push({
          id: state.nextCartItemId++,
          variantId: body.variantId,
          quantity: body.quantity || 1,
        });
      }
      return jsonResponse(route, 200, { message: "Đã thêm vào giỏ hàng!" });
    }

    if (/^\/cart\/\d+$/.test(subPath) && method === "GET") {
      if (!isAuthenticated) return jsonResponse(route, 401, { message: "Unauthorized" });
      return jsonResponse(route, 200, buildCartPayload());
    }

    const cartUpdateMatch = subPath.match(/^\/cart\/update\/(\d+)$/);
    if (cartUpdateMatch && method === "PUT") {
      if (!isAuthenticated) return jsonResponse(route, 401, { message: "Unauthorized" });
      const cartItemId = Number(cartUpdateMatch[1]);
      const body = parseBody<{ quantity: number }>();
      const item = state.cartItems.find((c) => c.id === cartItemId);
      if (!item) return jsonResponse(route, 404, { message: "Không tìm thấy sản phẩm trong giỏ" });
      const found = findVariantAndProduct(item.variantId);
      if (!found || found.variant.stockQuantity < body.quantity) {
        return jsonResponse(route, 400, { message: "Số lượng trong kho không đủ!" });
      }
      item.quantity = body.quantity;
      return jsonResponse(route, 200, {
        message: "Cập nhật số lượng thành công!",
        quantity: item.quantity,
        stockQuantity: found.variant.stockQuantity,
      });
    }

    const cartVariantMatch = subPath.match(/^\/cart\/change-variant\/(\d+)$/);
    if (cartVariantMatch && method === "PUT") {
      if (!isAuthenticated) return jsonResponse(route, 401, { message: "Unauthorized" });
      const cartItemId = Number(cartVariantMatch[1]);
      const body = parseBody<{ newVariantId: number }>();
      const source = state.cartItems.find((c) => c.id === cartItemId);
      if (!source) return jsonResponse(route, 404, { message: "Không tìm thấy mục giỏ hàng" });
      const found = findVariantAndProduct(body.newVariantId);
      if (!found) return jsonResponse(route, 404, { message: "Biến thể mới không tồn tại" });

      const duplicate = state.cartItems.find(
        (c) => c.id !== cartItemId && c.variantId === body.newVariantId
      );
      if (duplicate) {
        const mergedQty = duplicate.quantity + source.quantity;
        if (found.variant.stockQuantity < mergedQty) {
          return jsonResponse(route, 400, { message: "Số lượng sau khi gộp vượt tồn kho!" });
        }
        duplicate.quantity = mergedQty;
        state.cartItems = state.cartItems.filter((c) => c.id !== cartItemId);
        return jsonResponse(route, 200, {
          message: "Đã đổi phân loại và gộp số lượng sản phẩm trùng trong giỏ hàng!",
          merged: true,
          targetCartItemId: duplicate.id,
          variantId: duplicate.variantId,
          quantity: duplicate.quantity,
        });
      }

      source.variantId = body.newVariantId;
      return jsonResponse(route, 200, {
        message: "Cập nhật phân loại sản phẩm thành công!",
        merged: false,
        targetCartItemId: source.id,
        variantId: source.variantId,
        quantity: source.quantity,
      });
    }

    // Orders endpoints
    if (subPath === "/orders/create" && method === "POST") {
      if (!isAuthenticated) return jsonResponse(route, 401, { message: "Unauthorized" });
      const body = parseBody<{
        userId: number;
        fullName: string;
        email: string;
        phone: string;
        address: string;
        promoCode?: string | null;
        paymentMethod?: string;
        items: { variantId: number; quantity: number }[];
      }>();

      let subtotal = 0;
      const orderItems: MockOrder["items"] = [];
      for (const reqItem of body.items || []) {
        const found = findVariantAndProduct(reqItem.variantId);
        if (!found) return jsonResponse(route, 404, { message: "Sản phẩm không tồn tại" });
        if (found.variant.stockQuantity < reqItem.quantity) {
          return jsonResponse(route, 400, { message: "Không đủ tồn kho!" });
        }
        subtotal += found.variant.price * reqItem.quantity;
      }

      // Deduct stock atomically
      for (const reqItem of body.items || []) {
        const found = findVariantAndProduct(reqItem.variantId)!;
        found.variant.stockQuantity -= reqItem.quantity;
        orderItems.push({
          id: orderItems.length + 1,
          variantId: found.variant.id,
          productId: found.product.id,
          productName: found.product.name,
          size: found.variant.size,
          color: found.variant.color,
          priceAtPurchase: found.variant.price,
          quantity: reqItem.quantity,
          image: found.product.imageUrl,
        });
      }

      let discount = 0;
      if (body.promoCode?.toUpperCase() === "SALE20") {
        discount = Math.round(subtotal * 0.2);
      } else if (body.promoCode?.toUpperCase() === "GIAM100K") {
        discount = Math.min(100000, subtotal);
      }

      const shippingFee = subtotal <= 0 ? 0 : subtotal >= 500_000 ? 0 : 30_000;
      const discountedSubtotal = Math.max(0, subtotal - discount);
      const id = state.nextOrderId++;
      const orderCode = `HQ26122200${id}`;
      const normalizedMethod =
        body.paymentMethod?.toUpperCase() === "QR" || body.paymentMethod?.toUpperCase() === "BANK"
          ? "QR"
          : body.paymentMethod?.toUpperCase() === "VNPAY"
            ? "VNPay"
            : "COD";

      const newOrder: MockOrder = {
        id,
        userId: 10,
        orderCode,
        fullName: body.fullName,
        email: body.email,
        phone: body.phone,
        address: body.address,
        totalAmount: discountedSubtotal + shippingFee,
        status: "Pending",
        paymentMethod: normalizedMethod,
        paymentStatus: "Unpaid",
        orderDate: new Date().toISOString(),
        paymentDate: null,
        items: orderItems,
      };
      state.orders.unshift(newOrder);
      state.notifications.unshift({
        id: state.nextNotificationId++,
        userId: 10,
        orderId: id,
        title: "Đơn hàng mới",
        message: `Đơn hàng #${orderCode} đã được tạo, đang chờ xử lý/thanh toán.`,
        isRead: false,
        createdAt: new Date().toISOString(),
      });

      return jsonResponse(route, 200, {
        id: newOrder.id,
        orderCode: newOrder.orderCode,
        totalAmount: newOrder.totalAmount,
        paymentMethod: newOrder.paymentMethod,
      });
    }

    if (subPath === "/orders/admin/all" && method === "GET") {
      if (!isAuthenticated) return jsonResponse(route, 401, { message: "Unauthorized" });
      if (!isAdmin) return jsonResponse(route, 403, { message: "Forbidden" });
      return jsonResponse(route, 200, state.orders);
    }

    const userOrdersMatch = subPath.match(/^\/orders\/user\/(\d+)$/);
    if (userOrdersMatch && method === "GET") {
      if (!isAuthenticated) return jsonResponse(route, 401, { message: "Unauthorized" });
      const targetUserId = Number(userOrdersMatch[1]);
      if (!isAdmin && targetUserId !== 10) return jsonResponse(route, 403, { message: "Forbidden" });
      return jsonResponse(route, 200, state.orders.filter((o) => o.userId === targetUserId));
    }

    const orderCancelMatch = subPath.match(/^\/orders\/(\d+)\/cancel$/);
    if (orderCancelMatch && method === "PUT") {
      if (!isAuthenticated) return jsonResponse(route, 401, { message: "Unauthorized" });
      const orderId = Number(orderCancelMatch[1]);
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return jsonResponse(route, 404, { message: "Không tìm thấy đơn hàng" });
      if (!isAdmin && order.userId !== 10) return jsonResponse(route, 403, { message: "Forbidden" });
      if (order.status !== "Pending") {
        return jsonResponse(route, 400, { message: "Chỉ có thể hủy đơn Pending" });
      }
      // Restore stock on cancel
      for (const item of order.items) {
        const found = findVariantAndProduct(item.variantId);
        if (found) found.variant.stockQuantity += item.quantity;
      }
      order.status = "Cancel";
      state.notifications.unshift({
        id: state.nextNotificationId++,
        userId: order.userId,
        orderId: order.id,
        title: "Đơn hàng đã hủy",
        message: `Đơn hàng #${order.orderCode} đã được hủy theo yêu cầu của bạn.`,
        isRead: false,
        createdAt: new Date().toISOString(),
      });
      return jsonResponse(route, 200, {
        message: "Đã hủy đơn hàng và hoàn trả tồn kho thành công.",
        status: order.status,
      });
    }

    const orderDetailMatch = subPath.match(/^\/orders\/(\d+)$/);
    if (orderDetailMatch && method === "GET") {
      if (!isAuthenticated) return jsonResponse(route, 401, { message: "Unauthorized" });
      const orderId = Number(orderDetailMatch[1]);
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return jsonResponse(route, 404, { message: "Không tìm thấy đơn hàng" });
      if (!isAdmin && order.userId !== 10) return jsonResponse(route, 403, { message: "Forbidden" });
      return jsonResponse(route, 200, order);
    }

    // Notifications endpoints
    if (subPath === "/notifications" && method === "GET") {
      if (!isAuthenticated) return jsonResponse(route, 401, { message: "Unauthorized" });
      const myNotifs = state.notifications.filter((n) => n.userId === 10);
      return jsonResponse(route, 200, {
        unreadCount: myNotifs.filter((n) => !n.isRead).length,
        notifications: myNotifs,
      });
    }

    const readNotifMatch = subPath.match(/^\/notifications\/(\d+)\/read$/);
    if (readNotifMatch && method === "PUT") {
      if (!isAuthenticated) return jsonResponse(route, 401, { message: "Unauthorized" });
      const notifId = Number(readNotifMatch[1]);
      const notif = state.notifications.find((n) => n.id === notifId);
      if (!notif) return jsonResponse(route, 404, { message: "Không tìm thấy thông báo." });
      if (notif.userId !== 10) return jsonResponse(route, 403, { message: "Forbidden" });
      notif.isRead = true;
      const unreadCount = state.notifications.filter((n) => n.userId === 10 && !n.isRead).length;
      return jsonResponse(route, 200, {
        message: "Đã đánh dấu đã đọc.",
        id: notif.id,
        isRead: true,
        unreadCount,
      });
    }

    if (subPath === "/notifications/read-all" && method === "PUT") {
      if (!isAuthenticated) return jsonResponse(route, 401, { message: "Unauthorized" });
      for (const n of state.notifications) {
        if (n.userId === 10) n.isRead = true;
      }
      return jsonResponse(route, 200, {
        message: "Đã đánh dấu tất cả thông báo là đã đọc.",
        unreadCount: 0,
      });
    }

    return jsonResponse(route, 200, {});
  });

  return state;
}
