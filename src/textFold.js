// Gấp chuỗi tiếng Việt để tìm kiếm: chữ thường, tách dấu (NFD), bỏ dấu kết hợp U+0300–U+036F, đ → d.
// "Phở" → "pho", "ĐẬU" → "dau". Module thuần, không phụ thuộc database.
function foldText(text) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
}

module.exports = { foldText };
