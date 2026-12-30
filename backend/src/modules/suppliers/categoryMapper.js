const CATEGORY_MAP = Object.freeze({
  // Electronics
  laptops: "electronics",
  smartphones: "electronics",
  tablets: "electronics",
  "mobile-accessories": "electronics",

  // Vehicles
  vehicle: "vehicles",
  motorcycle: "vehicles",

  // Fashion
  "mens-shirts": "fashion",
  "mens-shoes": "fashion",
  "mens-watches": "fashion",
  "womens-bags": "fashion",
  "womens-dresses": "fashion",
  "womens-jewellery": "fashion",
  "womens-shoes": "fashion",
  "womens-watches": "fashion",
  tops: "fashion",
  sunglasses: "fashion",

  // Home
  furniture: "home",
  "home-decoration": "home",
  "kitchen-accessories": "home",

  // Sports
  "sports-accessories": "sports",

  // Other
  beauty: "other",
  fragrances: "other",
  groceries: "other",
  "skin-care": "other",
});

const BIDSPHERE_CATEGORIES = Object.freeze([
  "electronics",
  "vehicles",
  "fashion",
  "collectibles",
  "art",
  "home",
  "sports",
  "other",
]);

const mapSupplierCategory = (sourceCategory) => {
  if (typeof sourceCategory !== "string") {
    return null;
  }

  const normalizedCategory = sourceCategory.trim().toLowerCase();

  return CATEGORY_MAP[normalizedCategory] ?? null;
};

const getSupportedSupplierCategories = () => Object.keys(CATEGORY_MAP);

const categoryMapper = {
  mapSupplierCategory,
  getSupportedSupplierCategories,
  BIDSPHERE_CATEGORIES,
};

export {
  mapSupplierCategory,
  getSupportedSupplierCategories,
  BIDSPHERE_CATEGORIES,
};

export default categoryMapper;
