import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatNotificationTime } from "../src/utils/notificationFormat.ts";

describe("formatNotificationTime", () => {
  const baseNow = new Date("2026-12-22T12:00:00Z").getTime();

  it("formats recent timestamps within a minute as Vừa xong", () => {
    assert.equal(formatNotificationTime("2026-12-22T11:59:30Z", baseNow), "Vừa xong");
  });

  it("formats minutes, hours, and days ago in Vietnamese", () => {
    assert.equal(formatNotificationTime("2026-12-22T11:55:00Z", baseNow), "5 phút trước");
    assert.equal(formatNotificationTime("2026-12-22T09:00:00Z", baseNow), "3 giờ trước");
    assert.equal(formatNotificationTime("2026-12-20T12:00:00Z", baseNow), "2 ngày trước");
  });

  it("formats dates older than 7 days as dd/MM/yyyy", () => {
    const oldDate = new Date(2026, 11, 10, 9, 0, 0);
    const localNow = new Date(2026, 11, 22, 12, 0, 0).getTime();
    assert.equal(formatNotificationTime(oldDate, localNow), "10/12/2026");
  });

  it("returns empty string for invalid date input", () => {
    assert.equal(formatNotificationTime("not-a-date", baseNow), "");
  });
});
