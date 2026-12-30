import "dotenv/config";
import mongoose from "mongoose";
import SupplierProduct from "../src/models/SupplierProduct.js";
import { importDemoCatalogue } from "../src/modules/suppliers/services/productImportService.js";

const EXPECTED_PRODUCT_COUNT = 8;

const EXPECTED_CATEGORY_COUNTS = {
  art: 4,
  collectibles: 4,
};

const runTest = async () => {
  try {
    const testUri = process.env.MONGODB_TEST_URI;

    if (!testUri) {
      throw new Error("MONGODB_TEST_URI is not configured.");
    }

    const databaseMatch = testUri.match(
      /^mongodb(?:\+srv)?:\/\/[^/]+\/([^/?]+)(?:\?.*)?$/i,
    );

    if (!databaseMatch) {
      throw new Error("Could not identify the test database name.");
    }

    const databaseName = decodeURIComponent(databaseMatch[1]);

    if (databaseName !== "bidsphere_test") {
      throw new Error(
        `Unsafe test database: ${databaseName}. Expected bidsphere_test.`,
      );
    }

    await mongoose.connect(testUri, {
      serverSelectionTimeoutMS: 10000,
    });

    console.log("Connected to isolated database:", databaseName);

    const initialCount = await SupplierProduct.countDocuments({
      supplier: "bidsphere-demo",
    });

    console.log("\n========== INITIAL STATE ==========");
    console.log({ initialCount });

    console.log("\n========== FIRST DEMO IMPORT ==========");

    const firstImport = await importDemoCatalogue();
    console.log(firstImport);

    const firstCount = await SupplierProduct.countDocuments({
      supplier: "bidsphere-demo",
    });

    console.log("\n========== CATEGORY COUNTS ==========");

    const categoryCounts = await SupplierProduct.aggregate([
      { $match: { supplier: "bidsphere-demo" } },
      {
        $group: {
          _id: "$category",
          total: { $sum: 1 },
          simulated: {
            $sum: {
              $cond: [{ $eq: ["$simulated", true] }, 1, 0],
            },
          },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    console.log(categoryCounts);

    const actualCategoryCounts = Object.fromEntries(
      categoryCounts.map(({ _id, total }) => [_id, total]),
    );

    const categoryCountsPassed =
      JSON.stringify(actualCategoryCounts) ===
      JSON.stringify(EXPECTED_CATEGORY_COUNTS);

    const categorySimulationPassed =
      categoryCounts.length === Object.keys(EXPECTED_CATEGORY_COUNTS).length &&
      categoryCounts.every((category) => category.simulated === category.total);

    console.log("\n========== SECOND DEMO IMPORT ==========");

    const secondImport = await importDemoCatalogue();
    console.log(secondImport);

    const finalCount = await SupplierProduct.countDocuments({
      supplier: "bidsphere-demo",
    });

    const nonSimulatedCount = await SupplierProduct.countDocuments({
      supplier: "bidsphere-demo",
      simulated: { $ne: true },
    });

    const duplicatePreventionPassed =
      firstImport.fetched === EXPECTED_PRODUCT_COUNT &&
      secondImport.fetched === EXPECTED_PRODUCT_COUNT &&
      firstCount === EXPECTED_PRODUCT_COUNT &&
      secondImport.inserted === 0 &&
      finalCount === EXPECTED_PRODUCT_COUNT;

    const simulationSafetyPassed = nonSimulatedCount === 0;

    const allTestsPassed =
      duplicatePreventionPassed &&
      categoryCountsPassed &&
      categorySimulationPassed &&
      simulationSafetyPassed;

    console.log("\n========== TEST RESULT ==========");

    console.log({
      initialCount,
      firstImportInserted: firstImport.inserted,
      firstImportMatched: firstImport.matched,
      firstCount,
      secondImportInserted: secondImport.inserted,
      finalCount,
      nonSimulatedCount,
      categoryCounts: actualCategoryCounts,
      duplicatePreventionPassed,
      categoryCountsPassed,
      categorySimulationPassed,
      simulationSafetyPassed,
      allTestsPassed,
    });

    if (!allTestsPassed) {
      throw new Error("Demo catalogue import validation failed.");
    }

    console.log("\nAll demo catalogue import tests passed.");
  } catch (error) {
    console.error("\nDemo catalogue import test failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log("MongoDB connection closed.");
  }
};

runTest();
