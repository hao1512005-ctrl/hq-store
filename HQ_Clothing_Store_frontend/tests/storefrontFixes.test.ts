import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCategorySearchParams,
  parseCategoryIdParam,
  resolveSliderMaxPrice,
} from '../src/utils/productFilters.ts';
import {
  formatPromotionDate,
  formatPromotionDiscount,
} from '../src/utils/promotionFormat.ts';
import {
  getSafeProductImage,
  handleProductImageError,
  PRODUCT_IMAGE_FALLBACK,
} from '../src/utils/imageFallback.ts';

test('1. Price slider tự mở lại mức trần mới khi chuyển từ danh mục rẻ sang Tất cả', () => {
  assert.equal(resolveSliderMaxPrice(400000, null), 400000);

  // Chuyển sang Tất cả (800000): kể cả trước đó đang ở mức trần 400000 hoặc kéo 250000 trong danh mục cũ,
  // sang danh mục mới phải đồng bộ theo mức trần mới chứ không kẹt ở 400000.
  assert.equal(
    resolveSliderMaxPrice(800000, { max: 400000, forAbsoluteMax: 400000 }),
    800000
  );
  assert.equal(
    resolveSliderMaxPrice(800000, { max: 250000, forAbsoluteMax: 400000 }),
    800000
  );

  // Trong cùng danh mục, giá trị người dùng kéo thủ công vẫn được giữ nguyên
  assert.equal(
    resolveSliderMaxPrice(800000, { max: 500000, forAbsoluteMax: 800000 }),
    500000
  );
});

test('2. Category search params tạo instance mới và parse an toàn', () => {
  const initial = new URLSearchParams('category=1');
  const next = buildCategorySearchParams(initial, 2);

  assert.notEqual(next, initial);
  assert.equal(initial.get('category'), '1');
  assert.equal(next.get('category'), '2');

  const cleared = buildCategorySearchParams(next, undefined);
  assert.equal(cleared.get('category'), null);

  assert.equal(parseCategoryIdParam('3'), 3);
  assert.equal(parseCategoryIdParam('0'), undefined);
  assert.equal(parseCategoryIdParam('abc'), undefined);
  assert.equal(parseCategoryIdParam(null), undefined);
});

test('3. Format giảm giá và ngày khuyến mãi đúng chuẩn tiếng Việt', () => {
  assert.equal(
    formatPromotionDiscount({
      discountValue: 30000,
      discountType: 'Fixed',
      discountText: '',
    }),
    '30.000đ'
  );
  assert.equal(
    formatPromotionDiscount({
      discountValue: 10,
      discountType: 'Percentage',
      discountText: '',
    }),
    '10%'
  );
  assert.equal(
    formatPromotionDiscount({
      discountValue: 30000,
      discountType: 'Fixed',
      discountText: '30.000đ',
    }),
    '30.000đ'
  );

  assert.equal(formatPromotionDate('2026-04-30T00:00:00'), '30/04/2026');
  assert.equal(formatPromotionDate('30/04/2026'), '30/04/2026');
  assert.equal(formatPromotionDate(''), '');
});

test('4. Fallback ảnh sản phẩm hoạt động khi URL trống hoặc bị lỗi ORB/404', () => {
  assert.equal(getSafeProductImage(null), PRODUCT_IMAGE_FALLBACK);
  assert.equal(getSafeProductImage('  '), PRODUCT_IMAGE_FALLBACK);
  assert.equal(
    getSafeProductImage('https://example.com/item.jpg'),
    'https://example.com/item.jpg'
  );

  const fakeImg = {
    src: 'https://image.uniqlo.com/broken.jpg',
    dataset: {} as Record<string, string>,
  };

  handleProductImageError({
    currentTarget: fakeImg,
  } as unknown as Parameters<typeof handleProductImageError>[0]);

  assert.equal(fakeImg.src, PRODUCT_IMAGE_FALLBACK);
  assert.equal(fakeImg.dataset.fallbackApplied, 'true');
});
