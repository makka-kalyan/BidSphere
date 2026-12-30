import { v2 as cloudinary } from "cloudinary";

const cloudinaryConfig = {
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
};

const isConfigured = Object.values(cloudinaryConfig).every(
  (value) => typeof value === "string" && value.trim().length > 0,
);

if (!isConfigured) {
  console.warn(
    "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in backend/.env.",
  );
} else {
  cloudinary.config(cloudinaryConfig);
}

export { isConfigured };
export default cloudinary;
