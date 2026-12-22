import assert from "node:assert/strict";
import test from "node:test";
import {
  HQ_STORE_LOCATIONS,
  getAppleMapsDirectionsUrl,
  getGoogleMapsDirectionsUrl,
  getStoreDirectionsUrl,
  getStoreMapEmbedUrl,
  getStoreMapViewUrl,
  isAppleMobilePlatform,
} from "../src/utils/storeDirections.ts";

test("isAppleMobilePlatform detects iPhone/iPad/iPadOS touch devices", () => {
  assert.equal(
    isAppleMobilePlatform(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
      5
    ),
    true
  );
  assert.equal(
    isAppleMobilePlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5),
    true
  );
  assert.equal(
    isAppleMobilePlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", 0),
    false
  );
  assert.equal(
    isAppleMobilePlatform("Mozilla/5.0 (Linux; Android 14; Pixel 8)", 5),
    false
  );
});

test("getStoreDirectionsUrl opens Apple Maps on iOS and Google Maps on Android/Desktop", () => {
  const store = HQ_STORE_LOCATIONS[0];

  const iosUrl = getStoreDirectionsUrl(store, {
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
    maxTouchPoints: 5,
  });
  assert.equal(iosUrl, getAppleMapsDirectionsUrl(store));
  assert.match(iosUrl, /^https:\/\/maps\.apple\.com\/\?daddr=/);
  assert.match(iosUrl, /dirflg=d/);

  const androidUrl = getStoreDirectionsUrl(store, {
    userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8)",
    maxTouchPoints: 5,
  });
  assert.equal(androidUrl, getGoogleMapsDirectionsUrl(store));
  assert.match(
    androidUrl,
    /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=/
  );

  const desktopUrl = getStoreDirectionsUrl(store, {
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
    maxTouchPoints: 0,
  });
  assert.equal(desktopUrl, getGoogleMapsDirectionsUrl(store));
});

test("getStoreMapViewUrl and getStoreMapEmbedUrl encode store address safely", () => {
  const store = HQ_STORE_LOCATIONS[1];
  const viewUrl = getStoreMapViewUrl(store);
  const embedUrl = getStoreMapEmbedUrl(store);

  assert.match(viewUrl, /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/);
  assert.ok(viewUrl.includes(encodeURIComponent(store.mapQuery)));

  assert.match(embedUrl, /^https:\/\/maps\.google\.com\/maps\?q=/);
  assert.ok(embedUrl.includes("output=embed"));
  assert.ok(embedUrl.includes(encodeURIComponent(store.mapQuery)));
});
