import { expect, test } from "@playwright/test";
import {
  createDefaultMockState,
  installMockApi,
  seedAdminSession,
  seedCustomerSession,
} from "./fixtures/mockApi";

test.describe("H&Q Store Critical E2E Flows", () => {
  test("E2E-01: Customer login succeeds and RBAC redirects non-admin away from /admin", async ({
    page,
  }) => {
    await installMockApi(page);

    await page.goto("/auth");
    const loginForm = page
      .locator("form")
      .filter({ hasText: "Chào mừng trở lại!" });

    await loginForm.locator('input[name="email"]').fill("customer@hqstore.vn");
    await loginForm.locator('input[name="password"]').fill("123456");
    await loginForm.getByRole("button", { name: "Đăng Nhập" }).click();

    await expect(page).toHaveURL(/\/home$/);

    // Non-admin user navigating directly to /admin must be redirected to /home
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/home$/);
  });

  test("E2E-02: Products pagination, exact star rating filter (1-5 stars), and Vietnamese search", async ({
    page,
  }) => {
    await installMockApi(page);

    await page.goto("/products");

    // 12 products seeded, itemsPerPage = 9 -> Page 1 shows 9, Page 2 shows 3
    await expect(page.getByText("Tìm thấy 12 sản phẩm")).toBeVisible();
    await expect(page.getByRole("button", { name: "2", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "2", exact: true }).click();
    await expect(page.getByText("Khăn Choàng Len Merino")).toBeVisible();

    // Return to page 1
    await page.getByRole("button", { name: "1", exact: true }).click();

    // Filter by exact 4 stars (sidebar uses "4 sao", NOT "Từ 4 sao trở lên")
    await page.getByRole("button", { name: "4 sao", exact: true }).click();
    await expect(page.getByText("Áo Khoác Blazer Tối Giản")).toBeVisible();
    await expect(page.getByText("Áo Len Cổ Lọ Cashmere")).toHaveCount(0);

    // Click active "4 sao" again to clear rating filter -> 12 products return
    await page.getByRole("button", { name: "4 sao", exact: true }).click();
    await expect(page.getByText("Tìm thấy 12 sản phẩm")).toBeVisible();

    // Search Vietnamese without accents ("ao khoac")
    await page.getByPlaceholder("Tìm tên sản phẩm...").fill("ao khoac");
    await expect(page.getByText("Áo Khoác Blazer Tối Giản")).toBeVisible();
    await expect(page.getByText("Áo Khoác Trench Dáng Dài")).toBeVisible();
    await expect(page.getByText("Quần Âu Ống Đứng")).toHaveCount(0);
  });

  test("E2E-03: Cart direct quantity input and duplicate variant change auto-merge", async ({
    page,
  }) => {
    const state = createDefaultMockState();
    state.cartItems = [
      { id: 1, variantId: 101, quantity: 1 }, // Áo Khoác Blazer (Đen, M)
      { id: 2, variantId: 102, quantity: 2 }, // Áo Khoác Blazer (Xanh Navy, L)
    ];
    state.nextCartItemId = 3;

    await installMockApi(page, state);
    await seedCustomerSession(page);

    await page.goto("/cart");
    await expect(page.getByText("Áo Khoác Blazer Tối Giản")).toHaveCount(2);

    // Change color of item 1 from "Đen" to "Xanh Navy" -> triggers variant change + backend merge
    const firstColorSelect = page
      .getByLabel("Đổi màu cho Áo Khoác Blazer Tối Giản")
      .first();
    await firstColorSelect.selectOption("Xanh Navy");

    // After merge, only 1 line item remains with combined quantity 3
    await expect(page.getByText("Áo Khoác Blazer Tối Giản")).toHaveCount(1);
    const qtyInput = page.getByLabel("Số lượng cho Áo Khoác Blazer Tối Giản");
    await expect(qtyInput).toHaveValue("3");

    // Directly type a new valid quantity
    await qtyInput.fill("4");
    await qtyInput.press("Enter");
    await expect(qtyInput).toHaveValue("4");
  });

  test("E2E-04: Cart selection -> apply voucher SALE20 -> COD checkout -> stock deducted", async ({
    page,
  }) => {
    const state = createDefaultMockState();
    state.cartItems = [{ id: 1, variantId: 101, quantity: 2 }]; // 2 x 850.000 = 1.700.000đ (stock = 10)
    state.nextCartItemId = 2;

    await installMockApi(page, state);
    await seedCustomerSession(page);

    await page.goto("/cart");
    await page.getByRole("checkbox", { name: /CHỌN TẤT CẢ/i }).check();
    await page.getByRole("button", { name: "TIẾN HÀNH THANH TOÁN" }).click();
    await expect(page).toHaveURL(/\/checkout$/);

    // Apply SALE20 voucher (20% off 1.700.000đ -> 1.360.000đ)
    const couponInput = page.getByPlaceholder("Nhập mã");
    await couponInput.fill("SALE20");
    await expect(couponInput).toHaveValue("SALE20");
    await page.getByRole("button", { name: "ÁP DỤNG" }).click();
    await expect(page.getByText(/Đã áp dụng:/)).toBeVisible();
    await expect(page.getByText("1.360.000đ")).toBeVisible();

    // Fill shipping details & select COD
    await page.getByPlaceholder("Nguyễn Văn A").fill("Nguyễn Văn Kiểm Thử");
    await page.getByPlaceholder("nguyenvana@gmail.com").fill("customer@hqstore.vn");
    await page.getByPlaceholder("0901 234 567").fill("0912345678");
    await page.getByPlaceholder("Số 120 Phố Huế, Hai Bà Trưng").fill("120 Phố Huế");
    await page.getByText("Thanh toán khi nhận hàng (COD)").click();

    await page.getByRole("button", { name: "HOÀN TẤT THANH TOÁN" }).click();

    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByText(/Đã tạo đơn hàng #HQ.*thành công/i)).toBeVisible();
    // Stock deducted from 10 down to 8
    expect(state.products[0].variants[0].stockQuantity).toBe(8);
    expect(state.orders).toHaveLength(1);
    expect(state.orders[0].totalAmount).toBe(1360000);
    expect(state.orders[0].paymentMethod).toBe("COD");
  });

  test("E2E-05: VietQR checkout navigates to /payment displaying BIDV QR & transfer info", async ({
    page,
  }) => {
    const state = createDefaultMockState();
    state.cartItems = [{ id: 1, variantId: 101, quantity: 1 }]; // 850.000đ
    state.nextCartItemId = 2;

    await installMockApi(page, state);
    await seedCustomerSession(page);

    await page.goto("/cart");
    await page.getByRole("checkbox", { name: /CHỌN TẤT CẢ/i }).check();
    await page.getByRole("button", { name: "TIẾN HÀNH THANH TOÁN" }).click();
    await expect(page).toHaveURL(/\/checkout$/);

    await page.getByPlaceholder("Nguyễn Văn A").fill("Trần Thanh Toán QR");
    await page.getByPlaceholder("nguyenvana@gmail.com").fill("customer@hqstore.vn");
    await page.getByPlaceholder("0901 234 567").fill("0988776655");
    await page.getByPlaceholder("Số 120 Phố Huế, Hai Bà Trưng").fill("25 Bà Triệu");

    await page.getByRole("button", { name: "HOÀN TẤT THANH TOÁN" }).click();

    await expect(page).toHaveURL(/\/payment$/);
    await expect(page.getByText("QUÉT MÃ QR ĐỂ THANH TOÁN")).toBeVisible();
    await expect(page.getByText("8830382993")).toBeVisible();
    await expect(page.getByText("NGUYEN THI HAO")).toBeVisible();
    await expect(page.getByText(state.orders[0].orderCode).first()).toBeVisible();
  });

  test("E2E-06: Customer cancels Pending order in /orders-history and variant stock is restored", async ({
    page,
  }) => {
    const state = createDefaultMockState();
    // Simulate order already created: 2 units deducted (stock 10 -> 8)
    state.products[0].variants[0].stockQuantity = 8;
    state.orders = [
      {
        id: 777,
        userId: 10,
        orderCode: "HQ2612220777",
        fullName: "Nguyễn Khách Hàng",
        email: "customer@hqstore.vn",
        phone: "0901234567",
        address: "120 Phố Huế, Hà Nội",
        totalAmount: 1700000,
        status: "Pending",
        paymentMethod: "COD",
        paymentStatus: "Unpaid",
        orderDate: "2026-12-22T10:00:00.000Z",
        paymentDate: null,
        items: [
          {
            id: 1,
            variantId: 101,
            productId: 1,
            productName: "Áo Khoác Blazer Tối Giản",
            size: "M",
            color: "Đen",
            priceAtPurchase: 850000,
            quantity: 2,
            image: state.products[0].imageUrl,
          },
        ],
      },
    ];

    await installMockApi(page, state);
    await seedCustomerSession(page);

    await page.goto("/orders-history");
    await expect(page.getByText(/ĐƠN HÀNG #HQ2612220777/)).toBeVisible();

    await page.getByRole("button", { name: "Hủy đơn" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "Xác nhận hủy" }).click();

    await expect(page.getByText("ĐÃ HỦY (1)")).toBeVisible();
    expect(state.orders[0].status).toBe("Cancel");
    expect(state.products[0].variants[0].stockQuantity).toBe(10);
  });

  test("E2E-07: Header Notification Bell shows unread badge, marks read on click, and navigates to order detail", async ({
    page,
  }) => {
    const state = createDefaultMockState();
    state.orders = [
      {
        id: 888,
        userId: 10,
        orderCode: "HQ2612220888",
        fullName: "Nguyễn Khách Hàng",
        email: "customer@hqstore.vn",
        phone: "0901234567",
        address: "120 Phố Huế, Hà Nội",
        totalAmount: 850000,
        status: "Shipping",
        paymentMethod: "QR",
        paymentStatus: "Paid",
        orderDate: "2026-12-22T09:00:00.000Z",
        paymentDate: "2026-12-22T09:05:00.000Z",
        items: [
          {
            id: 1,
            variantId: 101,
            productId: 1,
            productName: "Áo Khoác Blazer Tối Giản",
            size: "M",
            color: "Đen",
            priceAtPurchase: 850000,
            quantity: 1,
            image: state.products[0].imageUrl,
          },
        ],
      },
    ];
    state.notifications = [
      {
        id: 1,
        userId: 10,
        orderId: 888,
        title: "Đơn hàng đang giao",
        message: "Đơn hàng #HQ2612220888 đã được xác nhận và đang trên đường giao.",
        isRead: false,
        createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
      },
    ];

    await installMockApi(page, state);
    await seedCustomerSession(page);

    await page.goto("/home");

    const bellButton = page.getByRole("button", { name: "Thông báo" });
    await expect(bellButton).toBeVisible();
    await expect(bellButton.getByText("1", { exact: true })).toBeVisible();

    await bellButton.click();
    await expect(page.getByText("THÔNG BÁO", { exact: true })).toBeVisible();
    await expect(page.getByText(/HQ2612220888/)).toBeVisible();

    await page.getByText(/HQ2612220888/).click();
    await expect(page).toHaveURL(/\/orders-history\/888$/);
    expect(state.notifications[0].isRead).toBe(true);
  });

  test("E2E-08: Orders under 500k apply 30k flat shipping fee in Cart, Checkout, and created Order", async ({
    page,
  }) => {
    const state = createDefaultMockState();
    // Variant 401: "Áo Sơ Mi Linen Trắng" = 420.000đ (< 500.000đ)
    state.cartItems = [{ id: 1, variantId: 401, quantity: 1 }];
    state.nextCartItemId = 2;

    await installMockApi(page, state);
    await seedCustomerSession(page);

    await page.goto("/cart");
    await page.getByRole("checkbox", { name: /CHỌN TẤT CẢ/i }).check();

    await expect(page.getByText("30.000đ")).toBeVisible();
    await expect(page.getByText("450.000đ")).toBeVisible();
    await expect(page.getByText(/Mua thêm 80\.000đ/)).toBeVisible();

    await page.getByRole("button", { name: "TIẾN HÀNH THANH TOÁN" }).click();
    await expect(page).toHaveURL(/\/checkout$/);
    await expect(page.getByText("30.000đ").first()).toBeVisible();
    await expect(page.getByText("450.000đ")).toBeVisible();

    await page.getByPlaceholder("Nguyễn Văn A").fill("Lê Phí Ship");
    await page.getByPlaceholder("nguyenvana@gmail.com").fill("customer@hqstore.vn");
    await page.getByPlaceholder("0901 234 567").fill("0912345678");
    await page.getByPlaceholder("Số 120 Phố Huế, Hai Bà Trưng").fill("120 Phố Huế");
    await page.getByText("Thanh toán khi nhận hàng (COD)").click();

    await page.getByRole("button", { name: "HOÀN TẤT THANH TOÁN" }).click();
    await expect(page).toHaveURL(/\/home$/);
    expect(state.orders[0].totalAmount).toBe(450000);
  });

  test("E2E-09: Add to cart on /products shows toast notification and /products/:id stays on detail page without redirecting to /cart", async ({
    page,
  }) => {
    const state = createDefaultMockState();
    await installMockApi(page, state);
    await seedCustomerSession(page);

    // 1. Add to cart on Products page
    await page.goto("/products");
    const firstCard = page
      .locator(".group")
      .filter({ hasText: "Áo Khoác Blazer Tối Giản" })
      .first();
    await firstCard.hover();
    await firstCard.getByRole("button", { name: "M", exact: true }).click();
    await firstCard.getByRole("button", { name: /Thêm vào giỏ/i }).click();

    await expect(page).toHaveURL(/\/products$/);
    await expect(
      page.getByText('Đã thêm "Áo Khoác Blazer Tối Giản" vào giỏ hàng!')
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /GIỎ HÀNG \(1\)/i })).toBeVisible();

    // 2. Add to cart on Product Detail page -> shows toast and does NOT redirect to /cart
    await page.goto("/products/1");
    await page.getByRole("button", { name: "Đen", exact: true }).click();
    await page.getByRole("button", { name: "M", exact: true }).click();
    await page.getByRole("button", { name: "THÊM VÀO GIỎ HÀNG" }).click();

    await expect(page.getByText("Đã thêm sản phẩm vào giỏ hàng!")).toBeVisible();
    await expect(page).toHaveURL(/\/products\/1$/);
    await expect(page.getByRole("button", { name: /GIỎ HÀNG \(2\)/i })).toBeVisible();
  });

  test("E2E-10: Admin toggling hide article updates badge to Tạm ẩn and excludes it from public /news", async ({
    page,
  }) => {
    const state = createDefaultMockState();
    await installMockApi(page, state);
    await seedAdminSession(page);

    await page.goto("/admin/news");
    const articleCard = page
      .locator("article")
      .filter({ hasText: "Cách bảo quản quần áo Linen luôn như mới" });
    await expect(articleCard.getByText("Đã xuất bản")).toBeVisible();

    await articleCard
      .getByRole("button", { name: /Sửa Cách bảo quản quần áo Linen luôn như mới/i })
      .click();

    const publishSwitch = page.getByRole("switch");
    await expect(publishSwitch).toHaveAttribute("aria-checked", "true");
    await publishSwitch.click();
    await expect(publishSwitch).toHaveAttribute("aria-checked", "false");
    await expect(page.getByText("Tạm ẩn bài viết")).toBeVisible();

    await page.getByRole("button", { name: "Lưu thay đổi" }).click();

    await expect(page.getByText("Cập nhật bài viết thành công!")).toBeVisible();
    await expect(articleCard.getByText("Tạm ẩn")).toBeVisible();
    await expect(articleCard.getByText("Đã xuất bản")).toHaveCount(0);

    // Filter by "hidden" preserves visibility in admin manager
    await page.getByLabel("Lọc theo trạng thái bài viết").selectOption("hidden");
    await expect(articleCard).toBeVisible();

    // Public news page must no longer show the hidden article
    await page.goto("/news");
    await expect(
      page.getByText("Cách bảo quản quần áo Linen luôn như mới")
    ).toHaveCount(0);
  });

  test("E2E-11: Customer Profile displays member tier synced with Admin and shows vouchers inline when clicking Ưu đãi của tôi", async ({
    page,
  }) => {
    const state = createDefaultMockState();
    state.orders.push({
      id: 701,
      userId: 10,
      orderCode: "HQ-VIP-701",
      fullName: "Nguyễn Khách Hàng",
      email: "customer@hqstore.vn",
      phone: "0901234567",
      address: "120 Phố Huế, Hà Nội",
      totalAmount: 1650000,
      status: "Success",
      paymentMethod: "COD",
      paymentStatus: "Paid",
      orderDate: "2026-12-20T10:00:00Z",
      paymentDate: "2026-12-20T10:00:00Z",
      items: [],
    });

    await installMockApi(page, state);
    await seedCustomerSession(page);

    await page.goto("/profile");

    await expect(page.getByText("HẠNG VÀNG • CUSTOMER")).toBeVisible();
    await expect(page.getByText("Hạng Vàng", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: /Ưu đãi của tôi \(2\)/i }).click();

    await expect(page).toHaveURL(/\/profile$/);
    const vouchersSection = page.locator("#my-promotions");
    await expect(vouchersSection).toBeVisible();
    await expect(vouchersSection.getByText("SALE20").first()).toBeVisible();
    await expect(vouchersSection.getByText("GIAM100K").first()).toBeVisible();
  });

  test("E2E-12: Product detail shows distinct size guide and material details for accessories vs clothing", async ({
    page,
  }) => {
    const state = createDefaultMockState();
    await installMockApi(page, state);

    // 1. Accessory product (/products/5: Túi Tote Canvas Đen, category Phụ kiện)
    await page.goto("/products/5");
    await expect(page.getByText(/Chất liệu vải canvas/i)).toBeVisible();
    await expect(page.getByText(/hoàn thiện đường may tối giản/i)).toHaveCount(0);

    await page.getByRole("button", { name: /Hướng dẫn chọn size/i }).click();
    await expect(page.getByText("H&Q ACCESSORY & FIT GUIDE")).toBeVisible();
    await expect(page.getByText("Vòng ngực")).toHaveCount(0);
    await page.getByRole("button", { name: "Đóng bảng size" }).click();

    // 2. Clothing product (/products/1: Áo Khoác Blazer Tối Giản)
    await page.goto("/products/1");
    await expect(
      page.getByText(/thoáng khí và hoàn thiện đường may tối giản/i)
    ).toBeVisible();

    await page.getByRole("button", { name: /Hướng dẫn chọn size/i }).click();
    await expect(page.getByText("H&Q STUDIO SIZE CHART")).toBeVisible();
    await expect(page.getByText("Vòng ngực")).toBeVisible();
  });
});
