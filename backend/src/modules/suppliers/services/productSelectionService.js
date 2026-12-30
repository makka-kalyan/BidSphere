import { randomInt } from "node:crypto";
import Auction from "../../../models/Auction.js";
import SupplierProduct from "../../../models/SupplierProduct.js";

const PRODUCT_REUSE_COOLDOWN_MS = 24 * 60 * 60 * 1000;

const selectProductForCategory = async (category) => {
  const normalizedCategory = String(category || "")
    .trim()
    .toLowerCase();

  const supportedCategories = [
    "electronics",
    "vehicles",
    "fashion",
    "collectibles",
    "art",
    "home",
    "sports",
    "other",
  ];

  if (!supportedCategories.includes(normalizedCategory)) {
    throw new Error(`Unsupported auction category: ${category}`);
  }

  const now = new Date();
  const cooldownCutoff = new Date(now.getTime() - PRODUCT_REUSE_COOLDOWN_MS);

  const [products, recentlyUsedAuctions, activeAuctions] = await Promise.all([
    SupplierProduct.find({
      category: normalizedCategory,
      enabled: true,
      availability: "available",
      sourceStock: { $gt: 0 },
      simulated: true,
    })
      .select(
        "_id title description category sourcePrice sourceCurrency images",
      )
      .lean(),

    Auction.find({
      supplierProduct: { $ne: null },
      createdAt: { $gte: cooldownCutoff },
    })
      .select("supplierProduct")
      .lean(),

    Auction.find({
      supplierProduct: { $ne: null },
      status: { $in: ["scheduled", "live"] },
    })
      .select("supplierProduct")
      .lean(),
  ]);

  const blockedProductIds = new Set();

  for (const auction of recentlyUsedAuctions) {
    if (auction.supplierProduct) {
      blockedProductIds.add(auction.supplierProduct.toString());
    }
  }

  for (const auction of activeAuctions) {
    if (auction.supplierProduct) {
      blockedProductIds.add(auction.supplierProduct.toString());
    }
  }

  const eligibleProducts = products.filter(
    (product) => !blockedProductIds.has(product._id.toString()),
  );

  if (eligibleProducts.length === 0) {
    return null;
  }

  const selectedIndex = randomInt(0, eligibleProducts.length);

  return eligibleProducts[selectedIndex];
};

const productSelectionService = {
  selectProductForCategory,
};

export { selectProductForCategory };
export default productSelectionService;
