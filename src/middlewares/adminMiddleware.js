// api/src/middlewares/adminMiddleware.js
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const isAdmin = async (req, res, next) => {
  // --- เพิ่ม Log เพื่อดีบัก ---
  // console.log('--- Running isAdmin Middleware ---');
  // console.log(`Checking admin status for userId: ${req.userId}`);

  try {
    // ดึงข้อมูล User จาก DB โดยใช้ userId ที่ได้จาก verifyToken
    const user = await prisma.user.findUnique({ 
      where: { id: req.userId },
      select: { role: true } // ดึงมาแค่ role ก็พอ
    });

    // --- Log ข้อมูลที่ได้จาก DB ---
    // console.log('User data from DB:', user);

    // ตรวจสอบเงื่อนไข:
    // 1. ต้องหา user เจอ (!user)
    // 2. user.role ต้องเป็น 'ADMIN' (ตัวพิมพ์ใหญ่ทั้งหมด)
    if (!user || user.role !== 'ADMIN') {
      // console.log(`Access Denied: User role is "${user?.role}". Required "ADMIN".`);
      return res.status(403).json({ message: 'Access denied. Admin privileges required.' });
    }
    
    // ถ้าผ่านเงื่อนไข
    // console.log('isAdmin Check: SUCCESS. Proceeding to next handler.');
    next(); // <--- ส่งต่อไปยัง Controller

  } catch (error) {
    // console.error('isAdmin Middleware Error:', error);
    res.status(500).json({ message: 'Server error during admin check.' });
  }
};

module.exports = isAdmin;