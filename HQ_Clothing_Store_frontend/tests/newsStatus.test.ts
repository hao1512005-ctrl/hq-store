import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getNewsStatusMeta,
  resolveNewsStatus,
} from "../src/utils/newsStatus.ts";

describe("news article publish status", () => {
  const fixedNow = new Date("2026-12-24T12:00:00");

  it("returns hidden when isPublished is false regardless of publishDate", () => {
    assert.equal(
      resolveNewsStatus(
        { isPublished: false, publishDate: "2026-06-25" },
        fixedNow
      ),
      "hidden"
    );
    assert.equal(
      resolveNewsStatus(
        { isPublished: false, publishDate: "2027-01-15" },
        fixedNow
      ),
      "hidden"
    );

    const meta = getNewsStatusMeta("hidden");
    assert.equal(meta.label, "Tạm ẩn");
  });

  it("returns published when isPublished is true or omitted and date is today or earlier", () => {
    assert.equal(
      resolveNewsStatus(
        { isPublished: true, publishDate: "2026-06-25" },
        fixedNow
      ),
      "published"
    );
    assert.equal(
      resolveNewsStatus({ publishDate: "2026-12-24" }, fixedNow),
      "published"
    );

    const meta = getNewsStatusMeta("published");
    assert.equal(meta.label, "Đã xuất bản");
  });

  it("returns scheduled when isPublished is true and publishDate is in the future", () => {
    assert.equal(
      resolveNewsStatus(
        { isPublished: true, publishDate: "2026-12-25" },
        fixedNow
      ),
      "scheduled"
    );

    const meta = getNewsStatusMeta("scheduled");
    assert.equal(meta.label, "Lên lịch");
  });
});
