import "dotenv/config";

import mongoose from "mongoose";
import productImportService from "../src/modules/suppliers/services/productImportService.js";
import SupplierProduct from "../src/models/SupplierProduct.js";

const runImportTest = async () => {
  let connected = false;

  try {
    const testUri = process.env.MONGODB_TEST_URI;

    if (!testUri) {
      throw new Error("MONGODB_TEST_URI is required.");
    }

    // Supports MongoDB Atlas connection strings with multiple hosts.
    const databaseMatch = testUri.match(/\/([^/?]+)(?:\?|$)/);
    const databaseName = databaseMatch
      ? decodeURIComponent(databaseMatch[1])
      : "";

    if (databaseName !== "bidsphere_test") {
      throw new Error(
        `Unsafe test database: expected bidsphere_test, received ${databaseName || "none"}.`,
      );
    }

    console.log(`Connecting to isolated database: ${databaseName}`);

    await mongoose.connect(testUri, {
      serverSelectionTimeoutMS: 10000,
    });

    connected = true;

    console.log("\n========== FIRST IMPORT ==========");

    const firstImport = await productImportService.importDummyJsonProducts();

    console.log(firstImport);

    const totalProducts = await SupplierProduct.countDocuments({
      supplier: "dummyjson",
    });

    const mappedProducts = await SupplierProduct.countDocuments({
      supplier: "dummyjson",
      category: { $ne: null },
    });

    const unmappedProducts = await SupplierProduct.countDocuments({
      supplier: "dummyjson",
      category: null,
    });

    console.log("\n========== DATABASE COUNTS ==========");
    console.log({
      totalProducts,
      mappedProducts,
      unmappedProducts,
    });

    console.log("\n========== SECOND IMPORT ==========");

    const secondImport = await productImportService.importDummyJsonProducts();

    console.log(secondImport);

    const finalTotal = await SupplierProduct.countDocuments({
      supplier: "dummyjson",
    });

    console.log("\n========== DUPLICATE CHECK ==========");

    const duplicatePreventionPassed =
      secondImport.inserted === 0 && finalTotal === totalProducts;

    console.log({
      firstImportInserted: firstImport.inserted,
      secondImportInserted: secondImport.inserted,
      finalTotal,
      duplicatePreventionPassed,
    });

    if (finalTotal !== totalProducts) {
      throw new Error("Supplier product count changed unexpectedly.");
    }

    if (secondImport.inserted !== 0) {
      throw new Error("Duplicate prevention test failed.");
    }

    console.log("\nProduct import test completed successfully.");
  } catch (error) {
    console.error("\nProduct import test failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (connected) {
      await mongoose.disconnect();
      console.log("Test database connection closed.");
    }
  }
};

runImportTest();
