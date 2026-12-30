import "dotenv/config";
import mongoose from "mongoose";

const runMigration = async () => {
  try {
    const mongoURI = process.env.MONGODB_URI;

    if (!mongoURI) {
      throw new Error("MONGODB_URI is missing in environment variables.");
    }

    const applyMode = process.argv.includes("--apply");

    const confirmationArgument = process.argv.find((argument) =>
      argument.startsWith("--confirm-db="),
    );

    await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 10000,
    });

    const databaseName = mongoose.connection.name;

    if (!databaseName) {
      throw new Error("Could not identify the connected database.");
    }

    console.log("Connected database:", databaseName);

    if (applyMode) {
      const confirmedDatabase = confirmationArgument?.split("=")[1];

      if (confirmedDatabase !== databaseName) {
        throw new Error(
          "Database confirmation mismatch. Migration was not applied.",
        );
      }
    }

    const collection = mongoose.connection.collection("sellerinventories");

    const legacyFilter = {
      $or: [
        { approvedBy: { $exists: true, $ne: null } },
        { approvedAt: { $exists: true, $ne: null } },
      ],
    };

    const migrationFilter = {
      $or: [
        {
          approvedBy: { $exists: true, $ne: null },
          $or: [{ reviewedBy: { $exists: false } }, { reviewedBy: null }],
        },
        {
          approvedAt: { $exists: true, $ne: null },
          $or: [{ reviewedAt: { $exists: false } }, { reviewedAt: null }],
        },
      ],
    };

    const legacyRecords = await collection.countDocuments(legacyFilter);

    const recordsNeedingMigration =
      await collection.countDocuments(migrationFilter);

    console.log("\n========== INVENTORY REVIEW MIGRATION ==========");

    console.log({
      databaseName,
      legacyRecords,
      recordsNeedingMigration,
      mode: applyMode ? "APPLY" : "DRY RUN",
    });

    if (!applyMode) {
      console.log("\nDry-run completed. No database records were modified.");
      console.log(
        "To apply, provide --apply and --confirm-db=<exact database name>.",
      );
      return;
    }

    if (recordsNeedingMigration === 0) {
      console.log("\nNo records need migration.");
      return;
    }

    const result = await collection.updateMany(migrationFilter, [
      {
        $set: {
          reviewedBy: {
            $ifNull: ["$reviewedBy", "$approvedBy"],
          },
          reviewedAt: {
            $ifNull: ["$reviewedAt", "$approvedAt"],
          },
        },
      },
    ]);

    const remainingRecords = await collection.countDocuments(migrationFilter);

    console.log("\n========== MIGRATION RESULT ==========");

    console.log({
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
      remainingRecords,
      success: remainingRecords === 0,
      legacyFieldsPreserved: true,
    });

    if (remainingRecords !== 0) {
      throw new Error("Some records still need migration.");
    }

    console.log("\nInventory review metadata migration completed.");
  } catch (error) {
    console.error("\nMigration failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState === 1) {
      await mongoose.disconnect();
      console.log("Database connection closed.");
    }
  }
};

runMigration();
