const BASE_URL = "https://dummyjson.com";
const REQUEST_TIMEOUT_MS = 10000;

const buildRequest = async (url) => {
  let response;

  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new Error(`DummyJSON request failed: ${error.message}`, {
      cause: error,
    });
  }

  if (!response.ok) {
    throw new Error(`DummyJSON returned HTTP ${response.status}.`);
  }

  try {
    return await response.json();
  } catch (error) {
    throw new Error("DummyJSON returned invalid JSON.", {
      cause: error,
    });
  }
};

const normalizeProduct = (product) => {
  if (
    !product ||
    !Number.isInteger(product.id) ||
    typeof product.title !== "string" ||
    typeof product.description !== "string" ||
    typeof product.category !== "string" ||
    !Number.isFinite(product.price) ||
    product.price <= 0 ||
    !Number.isFinite(product.stock) ||
    product.stock < 0
  ) {
    return null;
  }

  const images = Array.isArray(product.images)
    ? product.images.filter(
        (image) => typeof image === "string" && image.startsWith("https://"),
      )
    : [];

  const thumbnail =
    typeof product.thumbnail === "string" &&
    product.thumbnail.startsWith("https://")
      ? product.thumbnail
      : null;

  const usableImages = [
    ...new Set([...(thumbnail ? [thumbnail] : []), ...images]),
  ];

  if (usableImages.length === 0) {
    return null;
  }

  return {
    supplier: "dummyjson",
    externalProductId: String(product.id),
    title: product.title.trim(),
    description: product.description.trim(),
    sourceCategory: product.category,
    brand: typeof product.brand === "string" ? product.brand : null,
    sourcePrice: product.price,
    sourceCurrency: "USD",
    sourceStock: product.stock,
    images: usableImages,
    sourceUrl: `${BASE_URL}/products/${product.id}`,
    simulated: true,
  };
};

const fetchProductsByCategory = async (categorySlug, options = {}) => {
  if (typeof categorySlug !== "string" || !/^[a-z0-9-]+$/.test(categorySlug)) {
    throw new Error("Invalid DummyJSON category slug.");
  }

  const limit = options.limit ?? 30;
  const skip = options.skip ?? 0;

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isInteger(skip) ||
    skip < 0
  ) {
    throw new Error("Invalid product pagination options.");
  }

  const url = new URL(
    `${BASE_URL}/products/category/${encodeURIComponent(categorySlug)}`,
  );

  url.searchParams.set("limit", String(limit));
  url.searchParams.set("skip", String(skip));

  const data = await buildRequest(url.toString());

  if (!Array.isArray(data.products)) {
    throw new Error(
      "DummyJSON category response has an invalid products field.",
    );
  }

  return {
    supplier: "dummyjson",
    sourceCategory: categorySlug,
    total: Number(data.total) || 0,
    products: data.products.map(normalizeProduct).filter(Boolean),
  };
};

const fetchAllProducts = async () => {
  const url = new URL(`${BASE_URL}/products`);
  url.searchParams.set("limit", "0");

  const data = await buildRequest(url.toString());

  if (!Array.isArray(data.products)) {
    throw new Error("DummyJSON response has an invalid products field.");
  }

  return {
    supplier: "dummyjson",
    total: Number(data.total) || 0,
    products: data.products.map(normalizeProduct).filter(Boolean),
  };
};

const dummyJsonAdapter = {
  fetchProductsByCategory,
  fetchAllProducts,
  normalizeProduct,
};

export default dummyJsonAdapter;
