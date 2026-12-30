import { v2 as cloudinary } from "cloudinary";
import { isConfigured } from "../config/cloudinary.js";

const INVENTORY_FOLDER = "bidsphere/inventory";

const uploadImage = (fileBuffer) =>
  new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: INVENTORY_FOLDER,
        resource_type: "image",
        format: "webp",
        transformation: [
          {
            width: 1600,
            height: 1600,
            crop: "limit",
            quality: "auto",
          },
        ],
      },
      (error, result) => {
        if (error) {
          return reject(error);
        }

        if (!result?.secure_url || !result?.public_id) {
          return reject(
            new Error("Cloudinary returned an invalid upload response."),
          );
        }

        resolve({
          url: result.secure_url,
          publicId: result.public_id,
        });
      },
    );

    uploadStream.end(fileBuffer);
  });

const uploadInventoryImages = async (files = []) => {
  if (!isConfigured) {
    throw new Error("Cloudinary is not configured.");
  }

  if (!Array.isArray(files) || files.length === 0) {
    throw new Error("At least one inventory image is required.");
  }

  if (files.length > 10) {
    throw new Error("Maximum 10 inventory images are allowed.");
  }

  const uploadedImages = [];

  try {
    for (const file of files) {
      if (!Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
        throw new Error("Invalid image file received.");
      }

      const uploadedImage = await uploadImage(file.buffer);
      uploadedImages.push(uploadedImage);
    }

    return uploadedImages;
  } catch (error) {
    // Remove images already uploaded if a later upload fails.
    await Promise.allSettled(
      uploadedImages.map((image) =>
        cloudinary.uploader.destroy(image.publicId, {
          resource_type: "image",
        }),
      ),
    );

    throw error;
  }
};

const deleteInventoryImages = async (images = []) => {
  if (!isConfigured || !Array.isArray(images) || images.length === 0) {
    return;
  }

  await Promise.allSettled(
    images.map((image) => {
      if (!image?.publicId) {
        return Promise.resolve();
      }

      return cloudinary.uploader.destroy(image.publicId, {
        resource_type: "image",
      });
    }),
  );
};

const cloudinaryService = {
  uploadInventoryImages,
  deleteInventoryImages,
};

export default cloudinaryService;
