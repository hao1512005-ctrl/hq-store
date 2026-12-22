export interface StoreLocation {
  id: string;
  name: string;
  category: string;
  address: string;
  city: string;
  hotline: string;
  hours: string;
  image: string;
  fallbackImage: string;
  mapQuery: string;
  coordinates: {
    lat: number;
    lng: number;
  };
}

export const HQ_STORE_LOCATIONS: StoreLocation[] = [
  {
    id: "hai-ba-trung",
    name: "H&Q HAI BÀ TRƯNG",
    category: "Flagship Store",
    address: "120 Phố Huế, Hai Bà Trưng, Hà Nội",
    city: "Hà Nội",
    hotline: "1900 6088",
    hours: "09:00 - 22:00",
    image: "/design-4.jpg",
    fallbackImage: "/design-1.jpg",
    mapQuery: "120 Phố Huế, Hai Bà Trưng, Hà Nội, Việt Nam",
    coordinates: { lat: 21.0138, lng: 105.8516 },
  },
  {
    id: "cau-giay",
    name: "H&Q CẦU GIẤY",
    category: "Concept Store",
    address: "88 Xuân Thủy, Cầu Giấy, Hà Nội",
    city: "Hà Nội",
    hotline: "1900 6088",
    hours: "09:00 - 22:00",
    image: "/design-1.jpg",
    fallbackImage: "/design-4.jpg",
    mapQuery: "88 Xuân Thủy, Cầu Giấy, Hà Nội, Việt Nam",
    coordinates: { lat: 21.0366, lng: 105.7863 },
  },
  {
    id: "dong-da",
    name: "H&Q ĐỐNG ĐA",
    category: "Minimalist Store",
    address: "215 Chùa Bộc, Đống Đa, Hà Nội",
    city: "Hà Nội",
    hotline: "1900 6088",
    hours: "08:00 - 22:00",
    image: "/design-3.jpg",
    fallbackImage: "/design-4.jpg",
    mapQuery: "215 Chùa Bộc, Đống Đa, Hà Nội, Việt Nam",
    coordinates: { lat: 21.0085, lng: 105.8266 },
  },
];

export function isAppleMobilePlatform(
  userAgent = "",
  maxTouchPoints = 0
): boolean {
  if (/iPhone|iPad|iPod/i.test(userAgent)) {
    return true;
  }
  return /Macintosh/i.test(userAgent) && maxTouchPoints > 1;
}

export function getGoogleMapsDirectionsUrl(store: StoreLocation): string {
  const destination = encodeURIComponent(store.mapQuery);
  return `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving`;
}

export function getAppleMapsDirectionsUrl(store: StoreLocation): string {
  const destination = encodeURIComponent(store.mapQuery);
  return `https://maps.apple.com/?daddr=${destination}&dirflg=d`;
}

export function getStoreDirectionsUrl(
  store: StoreLocation,
  options?: { userAgent?: string; maxTouchPoints?: number }
): string {
  const userAgent =
    options?.userAgent ??
    (typeof navigator !== "undefined" ? navigator.userAgent : "");
  const maxTouchPoints =
    options?.maxTouchPoints ??
    (typeof navigator !== "undefined" ? navigator.maxTouchPoints : 0);

  if (isAppleMobilePlatform(userAgent, maxTouchPoints)) {
    return getAppleMapsDirectionsUrl(store);
  }

  return getGoogleMapsDirectionsUrl(store);
}

export function getStoreMapViewUrl(store: StoreLocation): string {
  const query = encodeURIComponent(store.mapQuery);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function getStoreMapEmbedUrl(store: StoreLocation): string {
  const query = encodeURIComponent(store.mapQuery);
  return `https://maps.google.com/maps?q=${query}&t=&z=16&ie=UTF8&iwloc=&output=embed`;
}
