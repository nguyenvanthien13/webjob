const fs = require("node:fs");
const path = require("node:path");

const MEGABYTE = 1024 * 1024;
const PUBLIC_LIMITS = { image: 8, video: 35 };
const ATTACHMENT_LIMITS = { image: 5, video: 25 };
const MAX_TOTAL_BYTES = 40 * MEGABYTE;
const EXTENSIONS = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["video/mp4", "mp4"],
  ["video/webm", "webm"],
  ["video/quicktime", "mov"],
]);

// Kiểm tra phần đầu tệp vì trình duyệt gửi cả loại MIME và nội dung.
function matchesSignature(buffer, extension) {
  switch (extension) {
    case "jpg":
      return buffer[0] === 255 && buffer[1] === 216;
    case "png":
      return buffer.toString("hex", 0, 4) === "89504e47";
    case "webp":
      return buffer.toString("latin1", 8, 12) === "WEBP";
    case "mp4":
    case "mov":
      return buffer.toString("latin1", 4, 8) === "ftyp";
    case "webm":
      return buffer.toString("hex", 0, 4) === "1a45dfa3";
    default:
      return false;
  }
}

function parseMedia(data, limits = PUBLIC_LIMITS) {
  const match =
    typeof data === "string" && /^data:([\w/]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(data);
  if (!match || !EXTENSIONS.has(match[1])) {
    return { error: "Định dạng ảnh/video không được hỗ trợ" };
  }

  const [, mimeType, encoded] = match;
  const video = mimeType.startsWith("video/");
  const maxSize = video ? limits.video : limits.image;
  const buffer = Buffer.from(encoded, "base64");
  if (!buffer.length || buffer.length > maxSize * MEGABYTE) {
    const label = video ? "Video" : "Ảnh";
    return { error: label + " tối đa " + maxSize + " MB" };
  }

  const extension = EXTENSIONS.get(mimeType);
  if (!matchesSignature(buffer, extension)) {
    return { error: "Tệp không đúng định dạng khai báo" };
  }

  return { buf: buffer, video, ext: extension };
}

// Phiếu tư vấn cho phép bỏ qua tệp lỗi. Đơn đặt dịch vụ phải đủ mọi tệp.
function saveLeadAttachments(directory, leadId, attachments) {
  const savedFiles = [];
  let totalBytes = 0;

  for (const [index, data] of attachments.slice(0, 12).entries()) {
    const media = parseMedia(data, ATTACHMENT_LIMITS);
    if (media.error || totalBytes + media.buf.length > MAX_TOTAL_BYTES) {
      continue;
    }

    const filename = leadId + "_" + index + "." + media.ext;
    fs.writeFileSync(path.join(directory, filename), media.buf);
    savedFiles.push(filename);
    totalBytes += media.buf.length;
  }

  return savedFiles;
}

module.exports = { parseMedia, saveLeadAttachments };
