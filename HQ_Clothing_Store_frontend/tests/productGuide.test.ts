import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getGalleryViewsForProduct,
  getProductMaterialDetails,
  getProductSizeGuide,
  resolveProductGuideCategory,
} from "../src/utils/productGuide.ts";

describe("product guide classification for clothing vs accessories", () => {
  it("renders clothing size chart and apparel material details for clothing products", () => {
    const blazer = {
      name: "Áo Khoác Blazer Tối Giản",
      categoryName: "Áo khoác",
      sizes: ["S", "M", "L", "XL"],
    };

    assert.equal(resolveProductGuideCategory(blazer), "clothing");
    const sizeGuide = getProductSizeGuide(blazer);
    assert.equal(sizeGuide.eyebrow, "H&Q STUDIO SIZE CHART");
    assert.ok(sizeGuide.headers.includes("Vòng ngực"));

    const material = getProductMaterialDetails(blazer);
    assert.ok(material.summary.includes("thoáng khí"));
    assert.ok(material.summary.includes("đường may"));
    assert.equal(getGalleryViewsForProduct(blazer)[1].label, "Dáng áo");
  });

  it("renders jewelry/accessory guide and non-apparel material details for earrings and accessories", () => {
    const earrings = {
      name: "Bông tai cỏ 4 lá",
      categoryName: "Phụ kiện",
      description: "Bạc S925 mạ vàng 18K. Đính đá CZ bắt sáng tinh tế.",
      sizes: ["FreeSize"],
    };

    assert.equal(resolveProductGuideCategory(earrings), "jewelry");
    const sizeGuide = getProductSizeGuide(earrings);
    assert.equal(sizeGuide.eyebrow, "H&Q ACCESSORY & FIT GUIDE");
    assert.ok(!sizeGuide.headers.includes("Vòng ngực"));
    assert.ok(!sizeGuide.headers.includes("Chiều cao"));

    const material = getProductMaterialDetails(earrings);
    assert.ok(!material.summary.includes("đường may"));
    assert.ok(!material.summary.includes("thoáng khí"));
    assert.ok(material.summary.includes("bạc S925"));
    assert.equal(getGalleryViewsForProduct(earrings)[1].label, "Kiểu dáng");
  });

  it("detects jewelry (including hoa tai), bags, and belts even without categoryName", () => {
    const hoaTai = { name: "hoa tai", sizes: ["1"] };
    const bag = { name: "Túi Tote Canvas Đen", sizes: ["M"] };
    const belt = { name: "Thắt Lưng Da Ý", sizes: ["M", "L"] };

    assert.equal(resolveProductGuideCategory(hoaTai), "jewelry");
    assert.equal(
      getProductSizeGuide(hoaTai).eyebrow,
      "H&Q ACCESSORY & FIT GUIDE"
    );
    assert.ok(!getProductMaterialDetails(hoaTai).summary.includes("thoáng khí"));

    assert.equal(resolveProductGuideCategory(bag), "bag");
    assert.equal(getProductSizeGuide(bag).title, "Hướng dẫn kích thước túi & ví H&Q");
    assert.ok(!getProductMaterialDetails(bag).summary.includes("thoáng khí"));

    assert.equal(resolveProductGuideCategory(belt), "belt");
    assert.equal(getProductSizeGuide(belt).title, "Hướng dẫn chọn size thắt lưng");
    assert.ok(!getProductMaterialDetails(belt).summary.includes("đường may"));
  });
});
