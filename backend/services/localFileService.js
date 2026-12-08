const { randomUUID } = require("crypto");
const { mkdir, unlink, writeFile } = require("fs/promises");
const path = require("path");

const uploadDirectory = path.resolve(__dirname, "..", "uploads");
const fileExtensions = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["application/pdf", ".pdf"]
]);
const localFileNamePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp|pdf)$/i;

async function saveLocalFile(buffer, mimeType) {
  const extension = fileExtensions.get(mimeType);
  if (!extension) {
    throw new Error("This file type cannot be stored locally.");
  }

  await mkdir(uploadDirectory, { recursive: true, mode: 0o700 });
  const fileName = `${randomUUID()}${extension}`;
  await writeFile(path.join(uploadDirectory, fileName), buffer, { flag: "wx", mode: 0o600 });
  return { fileName };
}

function getLocalFilePath(fileName) {
  if (typeof fileName !== "string" || !localFileNamePattern.test(fileName)) {
    return null;
  }

  return path.join(uploadDirectory, fileName);
}

async function deleteLocalFile(fileName) {
  const filePath = getLocalFilePath(fileName);
  if (!filePath) {
    throw new Error("Invalid local attachment file name.");
  }

  try {
    await unlink(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

module.exports = { deleteLocalFile, getLocalFilePath, saveLocalFile };
