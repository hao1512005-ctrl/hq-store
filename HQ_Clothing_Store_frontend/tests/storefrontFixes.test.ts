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
  handleProductImageLoad,
  isValidImageUrl,
  normalizeImageUrl,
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
    getAttribute(attr: string) {
      return attr === 'src' ? this.src : null;
    },
  };

  handleProductImageError({
    currentTarget: fakeImg,
  } as unknown as Parameters<typeof handleProductImageError>[0]);

  assert.equal(fakeImg.src, PRODUCT_IMAGE_FALLBACK);
  assert.equal(fakeImg.dataset.fallbackForSrc, 'https://image.uniqlo.com/broken.jpg');

  // When updated to a valid new URL, onLoad clears fallback state
  fakeImg.src = 'https://example.com/valid-shirt.jpg';
  handleProductImageLoad({
    currentTarget: fakeImg,
  } as unknown as Parameters<typeof handleProductImageLoad>[0]);
  assert.equal(fakeImg.dataset.fallbackForSrc, undefined);
});

test('5. Chuẩn hóa link ảnh Google Drive, Dropbox, GitHub, Imgur và domain thiếu https', () => {
  assert.equal(
    normalizeImageUrl('https://drive.google.com/file/d/1AbCdEf12345/view?usp=sharing'),
    'https://drive.google.com/thumbnail?id=1AbCdEf12345&sz=w1000'
  );
  assert.equal(
    normalizeImageUrl('https://drive.google.com/open?id=9ZyXwv54321'),
    'https://drive.google.com/thumbnail?id=9ZyXwv54321&sz=w1000'
  );
  assert.equal(
    normalizeImageUrl('https://www.dropbox.com/s/abc123/linen.jpg?dl=0'),
    'https://www.dropbox.com/s/abc123/linen.jpg?raw=1'
  );
  assert.equal(
    normalizeImageUrl('https://github.com/org/repo/blob/main/public/shirt.png'),
    'https://raw.githubusercontent.com/org/repo/main/public/shirt.png'
  );
  assert.equal(
    normalizeImageUrl('https://imgur.com/xYz789'),
    'https://i.imgur.com/xYz789.jpg'
  );
  assert.equal(
    normalizeImageUrl('  "//cdn.example.com/lookbook.webp"  '),
    'https://cdn.example.com/lookbook.webp'
  );
  assert.equal(
    normalizeImageUrl('images.unsplash.com/photo-123?w=800'),
    'https://images.unsplash.com/photo-123?w=800'
  );
  assert.equal(isValidImageUrl('images.unsplash.com/photo-123'), true);
  assert.equal(isValidImageUrl('not a url'), false);
});
