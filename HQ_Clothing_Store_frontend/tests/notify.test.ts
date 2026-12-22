import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  confirmDialog,
  resolveConfirmDialog,
  subscribeConfirmDialog,
  type ConfirmDialogRequest,
} from "../src/utils/notify.ts";

describe("confirmDialog utility", () => {
  it("queues confirmation requests sequentially and resolves boolean answers", async () => {
    const seen: ConfirmDialogRequest[] = [];
    const unsubscribe = subscribeConfirmDialog((req) => {
      if (req) seen.push(req);
    });

    const firstPromise = confirmDialog({
      title: "Hủy đơn hàng",
      message: "Bạn có chắc chắn muốn hủy?",
      confirmText: "Xác nhận hủy",
      variant: "danger",
    });
    const secondPromise = confirmDialog("Xóa sản phẩm?");

    assert.equal(seen.length, 1);
    assert.equal(seen[0].title, "Hủy đơn hàng");
    assert.equal(seen[0].variant, "danger");

    resolveConfirmDialog(seen[0].id, true);
    assert.equal(await firstPromise, true);

    assert.equal(seen.length, 2);
    assert.equal(seen[1].message, "Xóa sản phẩm?");
    assert.equal(seen[1].variant, "default");

    resolveConfirmDialog(seen[1].id, false);
    assert.equal(await secondPromise, false);

    unsubscribe();
  });
});
