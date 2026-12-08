const cloudinary = require("cloudinary").v2;
const { Readable } = require("stream");

function isConfigured() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  const credentials = [CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET]
    .map((value) => value?.trim() || "");
  return credentials.every((value) => value && !/^(your-|replace-with)/i.test(value));
}

function ensureConfigured() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!isConfigured()) {
    throw new Error("Cloudinary is not configured. Set its cloud name, API key and API secret.");
  }

  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME.trim(),
    api_key: CLOUDINARY_API_KEY.trim(),
    api_secret: CLOUDINARY_API_SECRET.trim(),
    secure: true
  });
}

function uploadBuffer(buffer, options) {
  ensureConfigured();

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { resource_type: "auto", ...options },
      (error, result) => {
        if (error) return reject(error);
        if (!result) return reject(new Error("Cloudinary did not return an upload result."));
        resolve(result);
      }
    );

    Readable.from([buffer]).pipe(stream);
  });
}

async function deleteAsset(publicId, resourceType = "image") {
  if (!publicId) return;
  ensureConfigured();
  await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
}

module.exports = { deleteAsset, isConfigured, uploadBuffer };
