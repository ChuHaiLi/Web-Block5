const express = require("express");
const path = require("path");
const methodOverride = require("method-override");
const session = require("express-session");
const prisma = require("./prisma");
const { configuration, policy } = require("./config/authPolicy");
const { PrismaSessionStore } = require("./services/sessionStore");
const { prepare, csrf } = require("./middleware/csrf");
const { requireLogin, optionalUser, cookieOptions } = require("./middleware/requireLogin");
const { requireRole } = require("./middleware/requireRole");

const dishesRouter = require("./routes/dishes");
const adminDishesRouter = require("./routes/adminDishes");
const adminChefsRouter = require("./routes/adminChefs");
const adminIngredientsRouter = require("./routes/adminIngredients");

const app = express();
const config = configuration();
app.disable("x-powered-by");
app.set("trust proxy", config.trustProxy);
app.locals.currentUser = null;
app.locals.csrfToken = "";

// 1. Cấu hình EJS View Engine
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// 2. Biến dùng chung cho view. Đặt TRƯỚC body parser và session: lỗi xảy ra ở
// các bước đó (body quá lớn, session store mất kết nối DB) vẫn render được trang lỗi.
app.use((req, res, next) => {
  res.locals.currentPath = req.path;
  res.locals.isAdmin = req.path.startsWith("/admin");
  next();
});

// 3. Middlewares cốt lõi
// Parse payload form-data (application/x-www-form-urlencoded)
app.use(express.urlencoded({ extended: true, limit: "32kb" }));

// Ghi đè HTTP method từ query string ?_method=PATCH|DELETE
app.use(methodOverride("_method", { methods: ["POST"] }));

// Phục vụ các file tĩnh (CSS, hình ảnh, favicon)
app.use(express.static(path.join(__dirname, "../public")));
app.use(session({
  name: "sid", secret: config.secret, store: new PrismaSessionStore(prisma),
  resave: false, saveUninitialized: false, rolling: true,
  cookie: { ...cookieOptions(config), maxAge: policy.idle },
}));
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Referrer-Policy", "same-origin");
  next();
});
app.use(prepare);

// 4. Đăng ký Routes
app.use(require("./routes/auth")(prisma, config));
// Public menu/detail pages can identify a signed-in user without requiring login.
app.use("/dishes", optionalUser(prisma, config));
// Guard all admin methods before CSRF, including POST override PATCH/DELETE.
app.use("/admin", requireLogin(prisma, config), requireRole("admin"));
// Also reject unsafe unknown methods/paths without CSRF. Public auth POSTs above
// already validate their token; protected routes reach this only after the guard.
app.use(csrf(config));
// Trang chủ tự động chuyển về /dishes
app.get("/", (req, res) => {
  res.redirect(303, "/dishes");
});

// Truy cập /admin tự động chuyển về /admin/dishes
app.get("/admin", (req, res) => {
  res.redirect(303, "/admin/dishes");
});

// Route người dùng
app.use("/dishes", dishesRouter);

// Route quản trị CRUD
app.use("/admin/dishes", adminDishesRouter);
app.use("/admin/chefs", adminChefsRouter);
app.use("/admin/ingredients", adminIngredientsRouter);

// 4. Middleware xử lý 404 khi truy cập route không tồn tại
app.use((req, res) => {
  res.status(404).render("404", {
    title: "404 - Không Tìm Thấy Trang",
    message: `Đường dẫn "${req.path}" không tồn tại trên máy chủ.`,
  });
});

// 5. Middleware xử lý lỗi tập trung 500
app.use((err, req, res, next) => {
  // Client errors raised by middleware keep their status: 413 body too large,
  // 400 malformed URL/body. Everything else is a generic 500.
  const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 500 ? err.status : 500;
  // Do not log Prisma messages, request bodies or connection strings.
  console.error("Lỗi Server:", {
    type: err && err.name,
    status,
    code: err && typeof err.code === "string" && /^P\d{4}$/.test(err.code) ? err.code : undefined,
    method: req.method,
    route: req.route ? req.route.path : "unknown",
  });
  if (res.headersSent) return next(err);
  const pages = {
    413: ["413 - Dữ Liệu Quá Lớn", "Nội dung gửi lên vượt quá giới hạn cho phép."],
    500: ["500 - Lỗi Máy Chủ Nội Bộ", "Đã xảy ra sự cố trong quá trình xử lý yêu cầu. Vui lòng thử lại sau."],
  };
  const [title, message] = pages[status] || [`${status} - Yêu Cầu Không Hợp Lệ`, "Yêu cầu gửi lên không hợp lệ. Vui lòng kiểm tra lại đường dẫn hoặc dữ liệu."];
  res.status(status).render("404", { statusCode: status, title, message });
});

module.exports = app;
