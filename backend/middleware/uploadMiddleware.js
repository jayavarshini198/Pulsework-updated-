const multer = require("multer");

const allowedTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf"
]);
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function singleUpload(fieldName, acceptedTypes = allowedTypes) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (req, file, callback) => {
      if (!acceptedTypes.has(file.mimetype)) {
        return callback(new Error(
          acceptedTypes === imageTypes
            ? "Upload a JPG, PNG or WEBP image."
            : "Upload a JPG, PNG, WEBP or PDF file."
        ));
      }
      callback(null, true);
    }
  });

  return (req, res, next) => {
    upload.single(fieldName)(req, res, (error) => {
      if (!error) return next();

      const tooLarge = error instanceof multer.MulterError
        && error.code === "LIMIT_FILE_SIZE";
      return res.status(tooLarge ? 413 : 400).json({
        success: false,
        message: tooLarge ? "File must be 5 MB or smaller." : error.message
      });
    });
  };
}

module.exports = { imageTypes, singleUpload };
