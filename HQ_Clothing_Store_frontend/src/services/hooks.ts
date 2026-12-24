import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import {
  authApi,
  productApi,
  cartApi,
  newsApi,
  servicesApi,
  promotionsApi,
  reviewApi,
  type Product,
  type NewsItem,
  type ServiceItem,
  type PromotionItem,
  type Category,
  type NewsTitle,
  type Review,
} from "./api";
import { authController } from "./controller";

const getErrorMessage = (err: unknown, fallback: string): string => {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string } | undefined;
    return data?.message || err.message || fallback;
  }
  if (err instanceof Error) {
    return err.message || fallback;
  }
  return fallback;
};

// Các hook tùy chỉnh để quản lý trạng thái và logic liên quan đến API
export const useAuth = () => {
  const [loading, setLoading] = useState(false);

  const login = async (email: string, password: string) => {
    const validation = authController.validateLogin(email, password);
    if (!validation.success) throw new Error(validation.message);

    try {
      setLoading(true);
      const data = await authApi.login({ email, password });
      return data;
    } catch (err: unknown) {
      throw new Error(getErrorMessage(err, "Đăng nhập thất bại"));
    } finally {
      setLoading(false);
    }
  };

  const loginWithGoogle = async (idToken: string) => {
    try {
      setLoading(true);
      const data = await authApi.googleLogin(idToken);
      return data;
    } catch (err: unknown) {
      throw new Error(getErrorMessage(err, "Xác thực Google thất bại"));
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    for (const key of ["auth", "token", "user", "userId"]) {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }
    window.location.href = "/logout";
  };

  return { login, loginWithGoogle, logout, loading };
};

export const useProducts = (categoryId?: number) => {
  const requestKey = categoryId ?? "all";
  const [state, setState] = useState<{
    key: number | "all" | null;
    products: Product[];
    error: string | null;
  }>({
    key: null,
    products: [],
    error: null,
  });

  const loading = state.key !== requestKey;

  const fetchProducts = useCallback(async (targetCategoryId?: number) => {
    const targetKey = targetCategoryId ?? "all";
    setState((prev) => ({ ...prev, key: null, error: null }));
    try {
      const data = await productApi.getAll(targetCategoryId);
      setState({ key: targetKey, products: data, error: null });
    } catch (err: unknown) {
      setState({
        key: targetKey,
        products: [],
        error: getErrorMessage(err, "Không thể tải danh sách sản phẩm"),
      });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    productApi
      .getAll(categoryId)
      .then((data) => {
        if (!cancelled) {
          setState({ key: requestKey, products: data, error: null });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setState((prev) => ({
            ...prev,
            key: requestKey,
            products: [],
            error: getErrorMessage(err, "Không thể tải danh sách sản phẩm"),
          }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [categoryId, requestKey]);

  return {
    products: loading ? [] : state.products,
    loading,
    error: state.error,
    refetch: fetchProducts,
  };
};

export const useCart = () => {
  const [isAdding, setIsAdding] = useState(false);

  const addToCart = async (variantId: number, quantity: number) => {
    const userId = Number(sessionStorage.getItem("userId"));
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new Error("Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng.");
    }

    setIsAdding(true);
    try {
      const result = await cartApi.add({
        userId,
        variantId,
        quantity,
      });
      window.dispatchEvent(new Event("cartUpdated"));
      return result;
    } catch (err: unknown) {
      throw new Error(getErrorMessage(err, "Lỗi khi thêm vào giỏ hàng"));
    } finally {
      setIsAdding(false);
    }
  };

  return { addToCart, isAdding };
};

export const useNews = () => {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchNews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await newsApi.getAll();
      setNews(data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Không thể tải tin tức"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    newsApi
      .getAll()
      .then((data) => {
        if (!cancelled) {
          setNews(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(getErrorMessage(err, "Không thể tải tin tức"));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { news, loading, error, refetch: fetchNews };
};

export const useServices = () => {
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchServices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await servicesApi.getAll();
      setServices(data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Không thể tải dịch vụ"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    servicesApi
      .getAll()
      .then((data) => {
        if (!cancelled) {
          setServices(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(getErrorMessage(err, "Không thể tải dịch vụ"));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { services, loading, error, refetch: fetchServices };
};

export const usePromotions = () => {
  const [promotions, setPromotions] = useState<PromotionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPromotions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await promotionsApi.getAll();
      setPromotions(data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Không thể tải khuyến mãi"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    promotionsApi
      .getAll()
      .then((data) => {
        if (!cancelled) {
          setPromotions(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(getErrorMessage(err, "Không thể tải khuyến mãi"));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { promotions, loading, error, refetch: fetchPromotions };
};

export const useCategories = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await productApi.getCategories();
      setCategories(data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Không thể tải danh mục sản phẩm"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    productApi
      .getCategories()
      .then((data) => {
        if (!cancelled) {
          setCategories(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(getErrorMessage(err, "Không thể tải danh mục sản phẩm"));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { categories, loading, error, refetch: fetchCategories };
};

export const useNewsTitles = () => {
  const [newsTitles, setNewsTitles] = useState<NewsTitle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchNewsTitles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await newsApi.getTitles();
      setNewsTitles(data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Không thể tải tiêu đề tin tức"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    newsApi
      .getTitles()
      .then((data) => {
        if (!cancelled) {
          setNewsTitles(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(getErrorMessage(err, "Không thể tải tiêu đề tin tức"));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { newsTitles, loading, error, refetch: fetchNewsTitles };
};

export const useReviews = (productId?: number) => {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(Boolean(productId));
  const [error, setError] = useState<string | null>(null);

  const fetchReviews = useCallback(async (pId?: number) => {
    if (!pId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await reviewApi.getByProduct(pId);
      setReviews(data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Không thể tải đánh giá"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!productId) return;
    let cancelled = false;
    reviewApi
      .getByProduct(productId)
      .then((data) => {
        if (!cancelled) {
          setReviews(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(getErrorMessage(err, "Không thể tải đánh giá"));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [productId]);

  return { reviews, loading, error, refetch: fetchReviews };
};
