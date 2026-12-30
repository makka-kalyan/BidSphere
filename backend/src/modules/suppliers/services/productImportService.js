import dummyJsonAdapter from "../adapters/dummyJsonAdapter.js";
import demoCatalogue from "../demoCatalogue.js";
import { mapSupplierCategory } from "../categoryMapper.js";
import SupplierProduct from "../../../models/SupplierProduct.js";

const importDummyJsonProducts = async () => {
  const result = await dummyJsonAdapter.fetchAllProducts();

  if (!Array.isArray(result.products)) {
    throw new Error("Supplier returned an invalid product collection.");
  }

  if (result.products.length === 0) {
    return {
      supplier: "dummyjson",
      fetched: 0,
      inserted: 0,
      matched: 0,
      modified: 0,
      skipped: result.total,
    };
  }

  const syncedAt = new Date();

  const operations = result.products.map((product) => ({
    updateOne: {
      filter: {
        supplier: product.supplier,
        externalProductId: product.externalProductId,
      },
      update: {
        $set: {
          title: product.title,
          description: product.description,
          brand: product.brand,
          sourceCategory: product.sourceCategory,
          category: mapSupplierCategory(product.sourceCategory),
          sourcePrice: product.sourcePrice,
          sourceCurrency: product.sourceCurrency,
          sourceStock: product.sourceStock,
          images: product.images.map((url) => ({ url })),
          sourceUrl: product.sourceUrl,
          simulated: true,
          availability: product.sourceStock > 0 ? "available" : "out_of_stock",
          lastSyncedAt: syncedAt,
        },
        $setOnInsert: {
          supplier: product.supplier,
          externalProductId: product.externalProductId,
          importedAt: syncedAt,
          enabled: true,
        },
      },
      upsert: true,
    },
  }));

  const writeResult = await SupplierProduct.bulkWrite(operations, {
    ordered: false,
  });

  return {
    supplier: "dummyjson",
    fetched: result.products.length,
    inserted: writeResult.upsertedCount,
    matched: writeResult.matchedCount,
    modified: writeResult.modifiedCount,
    skipped: result.total - result.products.length,
    syncedAt,
  };
};

const importDemoCatalogue = async () => {
  const importedAt = new Date();

  const operations = demoCatalogue.map((product) => ({
    updateOne: {
      filter: {
        supplier: product.supplier,
        externalProductId: product.externalProductId,
      },
      update: {
        $set: {
          title: product.title,
          description: product.description,
          brand: product.brand,
          sourceCategory: product.sourceCategory,
          category: product.category,
          sourcePrice: product.sourcePrice,
          sourceCurrency: product.sourceCurrency,
          sourceStock: product.sourceStock,
          images: product.images.map((url) => ({ url })),
          sourceUrl: product.sourceUrl,
          simulated: true,
          availability: "available",
          lastSyncedAt: importedAt,
        },
        $setOnInsert: {
          supplier: product.supplier,
          externalProductId: product.externalProductId,
          importedAt,
          enabled: true,
        },
      },
      upsert: true,
    },
  }));

  const writeResult = await SupplierProduct.bulkWrite(operations, {
    ordered: false,
  });

  return {
    supplier: "bidsphere-demo",
    fetched: demoCatalogue.length,
    inserted: writeResult.upsertedCount,
    matched: writeResult.matchedCount,
    modified: writeResult.modifiedCount,
    syncedAt: importedAt,
  };
};

const productImportService = {
  importDummyJsonProducts,
  importDemoCatalogue,
};

export { importDummyJsonProducts, importDemoCatalogue };
export default productImportService;
