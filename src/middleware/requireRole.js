// Authorization for the admin portal: being signed in is not enough.
// Self-registered accounts are created with role "viewer" (routes/auth.js),
// so only the listed roles may read or change restaurant data under /admin.
const requireRole = (...roles) => (req, res, next) => {
  if (roles.includes(res.locals.currentUser?.role)) return next();
  res.status(403).render("404", {
    statusCode: 403,
    title: "403 - Không có quyền truy cập",
    message: "Tài khoản của bạn không có quyền vào cổng quản trị.",
  });
};

module.exports = { requireRole };
