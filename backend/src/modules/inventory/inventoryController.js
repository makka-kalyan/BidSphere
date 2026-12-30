import SellerInventory from "../../models/SellerInventory.js";
import cloudinaryService from "../../services/cloudinaryService.js";

const submitInventory = async (req, res, next) => {
  let uploadedImages = [];

  try {
    uploadedImages = await cloudinaryService.uploadInventoryImages(req.files);

    const {
      title,
      description,
      category,
      startingPrice,
      reservePrice,
      bidIncrement,
      condition,
      auctionDurationHours,
      ownershipConfirmed,
      autoAuctionEnabled,
    } = req.body;

    const inventory = await SellerInventory.create({
      title: title.trim(),
      description: description.trim(),
      category,
      images: uploadedImages,
      startingPrice: Number(startingPrice),
      reservePrice:
        reservePrice !== undefined && reservePrice !== ""
          ? Number(reservePrice)
          : undefined,
      bidIncrement:
        bidIncrement !== undefined && bidIncrement !== ""
          ? Number(bidIncrement)
          : 10,
      condition,
      auctionDurationHours: Number(auctionDurationHours),
      seller: req.user._id,
      ownershipConfirmed: ownershipConfirmed === "true",
      autoAuctionEnabled: autoAuctionEnabled === "true",
      autoAuctionConsentAt: autoAuctionEnabled === "true" ? new Date() : null,
      status: "pending_approval",
    });

    return res.status(201).json({
      success: true,
      message:
        "Inventory submitted successfully. It will be reviewed by an admin before auction scheduling.",
      inventory,
    });
  } catch (error) {
    if (uploadedImages.length > 0) {
      await cloudinaryService.deleteInventoryImages(uploadedImages);
    }

    next(error);
  }
};

const getMyInventory = async (req, res, next) => {
  try {
    const inventory = await SellerInventory.find({
      seller: req.user._id,
    }).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: inventory.length,
      inventory,
    });
  } catch (error) {
    next(error);
  }
};

export { submitInventory, getMyInventory };
