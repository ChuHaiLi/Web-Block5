const { Prisma } = require("@prisma/client");
const { foldText } = require("./textFold");

// Tìm kiếm tiếng Việt không dấu: "pho" khớp "Phở", "DUNG" khớp "Dũng".
// Gấp chuỗi giống nhau ở JS (từ khóa, xem textFold.js) và ở Postgres (cột, foldSql bên dưới).
// Chỉ dùng hàm có sẵn của Postgres (lower, normalize, regexp_replace, translate): không cần extension/migration.

// Tên bảng/cột chỉ lấy từ danh sách cố định trong code, không bao giờ từ request.
const COLUMNS = { dishes: ["name", "description"] };
const foldSql = (column) =>
  Prisma.sql`translate(regexp_replace(normalize(lower(${Prisma.raw(`"${column}"`)}), NFD), '[\\u0300-\\u036f]', '', 'g'), 'đ', 'd')`;

// Trả về id các dòng có ít nhất một cột chứa từ khóa (đã gấp). Từ khóa đi vào SQL dưới dạng
// tham số ràng buộc ($1), % và _ trong từ khóa được escape để không thành ký tự đại diện.
// db mặc định được nạp lúc gọi (không phải lúc load module) để test có thể thay src/prisma.js.
async function matchingIds(table, columns, q, db = require("./prisma")) {
  if (!COLUMNS[table] || !columns.every((column) => COLUMNS[table].includes(column))) throw new Error("Cột tìm kiếm không hợp lệ");
  const pattern = `%${foldText(q).replace(/[\\%_]/g, "\\$&")}%`;
  const conditions = columns.map((column) => Prisma.sql`${foldSql(column)} LIKE ${pattern} ESCAPE '\\'`);
  const query = Prisma.sql`SELECT id FROM ${Prisma.raw(`"${table}"`)} WHERE ${Prisma.join(conditions, " OR ")}`;
  const rows = await db.$queryRaw(query);
  return rows.map((row) => row.id);
}

module.exports = { foldText, matchingIds };
