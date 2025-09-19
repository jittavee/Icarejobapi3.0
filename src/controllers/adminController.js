// api/src/controllers/adminController.js

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs'); // ต้อง import bcryptjs
const prisma = new PrismaClient();
const { createObjectCsvStringifier } = require('csv-writer');
const fs = require('fs');
const path = require('path');
// --- User Management Controllers ---


// --- Dashboard Controller ---
exports.getDashboardStats = async (req, res) => {
  try {
    // ใช้ Promise.all เพื่อดึงข้อมูลพร้อมกัน เพิ่มประสิทธิภาพ
    const [totalUsers, totalJobs, openJobs, totalApplications] = await Promise.all([
      prisma.user.count(),
      prisma.jobPost.count(),
      prisma.jobPost.count({ where: { status: 'OPEN' } }),
      prisma.jobApplication.count(),
    ]);

    res.status(200).json({
      totalUsers,
      totalJobs,
      openJobs,
      totalApplications,
    });
  } catch (error) {
    console.error("Admin: Error fetching dashboard stats:", error);
    res.status(500).json({ message: 'Error fetching dashboard stats.' });
  }
};


// --- User Management ---
exports.getAllUsers = async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      select: { 
        id: true, 
        username: true, 
        email: true, 
        role: true, 
        createdAt: true,
        isVerified: true,
        
        // --- เพิ่ม field ที่ขาดไปทั้งหมดที่นี่ ---
        firstName: true,
        lastName: true,
        phone: true,
        address: true,
        lineId: true // เพิ่ม lineId เข้ามาด้วยเผื่อปุ่ม Contact
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(users);
  } catch (error) {
    console.error("Admin: Error fetching users:", error);
    res.status(500).json({ message: 'Error fetching users.' });
  }
};

exports.toggleUserVerification = async (req, res) => {
  const { id } = req.params;
  try {
    const user = await prisma.user.findUnique({ where: { id }, select: { isVerified: true }});
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: { isVerified: !user.isVerified }, // สลับค่า true/false
      select: { id: true, isVerified: true }, // ส่งกลับเฉพาะข้อมูลที่จำเป็น
    });

    res.status(200).json(updatedUser);
  } catch (error) {
    console.error("Admin: Error toggling user verification:", error);
    res.status(500).json({ message: "Error updating user verification status." });
  }
};

exports.exportUsersToCsv = async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        username: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        address: true,
        lineId: true,
        isVerified: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    // --- ส่วนดีบัก: Log ข้อมูลที่ได้จาก DB ---
    // console.log("Data to be exported:", JSON.stringify(users, null, 2));

    if (users.length === 0) {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="no-users-${Date.now()}.csv"`);
      return res.status(200).send("No user data to export.");
    }

    // --- แก้ไข: จัดการข้อมูลก่อนส่งเข้า Stringifier ---
    const records = users.map(user => ({
      ...user,
      createdAt: user.createdAt.toISOString(), // แปลง Date object เป็น String
      // จัดการกับค่า null/undefined เพื่อไม่ให้เกิด Error
      phone: user.phone || '',
      address: user.address || '',
    }));
    
    const csvStringifier = createObjectCsvStringifier({
      header: [
        { id: 'id', title: 'ID' },
        { id: 'username', title: 'Username' },
        { id: 'email', title: 'Email' },
        { id: 'firstName', title: 'First Name' },
        { id: 'lastName', title: 'Last Name' },
        { id: 'phone', title: 'Phone' },
        { id: 'address', title: 'Address' },
        { id: 'lineId', title: 'Line ID' },
        { id: 'isVerified', title: 'Verified' },
        { id: 'createdAt', title: 'Registered Date' },
      ],
    });

    const csvHeader = csvStringifier.getHeaderString();
    const csvBody = csvStringifier.stringifyRecords(records); // ใช้ records ที่ผ่านการจัดการแล้ว
    const csvString = csvHeader + csvBody;
    
    // --- ส่วนดีบัก: Log CSV String ที่สร้างขึ้น ---
    console.log("Generated CSV String:", csvString.substring(0, 200) + "..."); // แสดงแค่ 200 ตัวอักษรแรก

    res.setHeader('Content-Type', 'text/csv; charset=utf-8'); // เพิ่ม charset=utf-8 สำหรับภาษาไทย
    res.setHeader('Content-Disposition', `attachment; filename="users-export-${Date.now()}.csv"`);
    
    res.status(200).send(csvString);

  } catch (error) {
    // --- จุดที่สำคัญที่สุด: ไปดู Log นี้ ---
    console.error("Admin: Fatal error during CSV export:", error);
    res.status(500).json({ message: "An internal server error occurred during CSV export." });
  }
};



exports.updateUser = async (req, res) => {
  const { id } = req.params;
  const { username, email, role } = req.body;
  try {
    const updatedUser = await prisma.user.update({
      where: { id },
      data: { username, email, role },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });
    res.status(200).json(updatedUser);
  } catch (error) {
    console.error('Error updating user:', error);
    res.status(500).json({ message: 'Error updating user.' });
  }
};

exports.resetPassword = async (req, res) => {
  const { id } = req.params;
  const { newPassword } = req.body;

  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters.' });
  }

  try {
    const hashedPassword = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({
      where: { id },
      data: { password: hashedPassword },
    });
    res.status(200).json({ message: "User's password has been reset successfully." });
  } catch (error) {
    console.error('Error resetting password:', error);
    res.status(500).json({ message: 'Error resetting password.' });
  }
};

exports.deleteUser = async (req, res) => {
  const { id } = req.params;
  try {
    await prisma.user.delete({ where: { id } });
    res.status(200).json({ message: 'User deleted successfully.' });
  } catch (error) {
    console.error('Error deleting user:', error);
    res.status(500).json({ message: 'Error deleting user.' });
  }
};


// --- Job Post Management Controllers ---

exports.getJobPostByIdForAdmin = async (req, res) => {
  const { id } = req.params;
  try {
    const jobPost = await prisma.jobPost.findUnique({
      where: { id },
      include: {
        author: { select: { id: true, username: true } },
        category: true,
        applications: {
          include: {
            applicant: { select: { id: true, username: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!jobPost) return res.status(404).json({ message: 'Job post not found.' });
    res.status(200).json(jobPost);
  } catch (error) {
    console.error('Error fetching job post for admin:', error);
    res.status(500).json({ message: 'Error fetching job post.' });
  }
};

// --- Job Post Management Controllers ---

exports.getAllJobPosts = async (req, res) => {
  try {
    const jobs = await prisma.jobPost.findMany({
      include: {
        author: { select: { username: true } },
        category: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    res.status(200).json(jobs);
  } catch (error) {
    console.error('Error fetching jobs for admin:', error);
    res.status(500).json({ message: 'Error fetching job posts.' });
  }
};

exports.deleteJobPost = async (req, res) => {
  const { id } = req.params;
  try {
    // 1. ค้นหาโพสต์เพื่อเอา URL รูปภาพก่อน
    const jobPost = await prisma.jobPost.findUnique({
      where: { id },
      select: { imageUrl: true },
    });

    // 2. ถ้าเจอโพสต์และโพสต์มีรูปภาพ ให้ทำการลบไฟล์
    if (jobPost && jobPost.imageUrl) {
      const imagePath = path.join(__dirname, '../..', jobPost.imageUrl);
      if (fs.existsSync(imagePath)) {
        try {
          fs.unlinkSync(imagePath);
          console.log(`Admin successfully deleted image file: ${imagePath}`);
        } catch (fileErr) {
          // ถ้าลบไฟล์ไม่สำเร็จ ให้ log ไว้ แต่ไม่ต้องหยุด
          console.error(`Admin failed to delete image file, but proceeding... Path: ${imagePath}`, fileErr);
        }
      }
    }

    // 3. ลบข้อมูลโพสต์ออกจากฐานข้อมูล
    await prisma.jobPost.delete({ where: { id } });

    // 4. ส่ง Response สำเร็จกลับไป
    res.status(200).json({ message: 'Job post deleted successfully by admin.' });

  } catch (error) {
    // 5. จัดการ Error ที่อาจเกิดขึ้น
    // ถ้า Prisma บอกว่าหา record ที่จะลบไม่เจอ (อาจจะถูกลบไปแล้ว)
    if (error.code === 'P2025') { 
       return res.status(404).json({ message: 'Job post not found.' });
    }
    // Error อื่นๆ
    console.error('Admin: Error deleting job post:', error);
    res.status(500).json({ message: 'Error deleting job post.' });
  }
};

// --- Application Management Controller ---

exports.approveApplication = async (req, res) => {
  const { applicationId } = req.params;

  try {
    // ใช้ transaction เพื่อความปลอดภัยของข้อมูล
    const result = await prisma.$transaction(async (tx) => {
      const application = await tx.jobApplication.findUnique({
        where: { id: applicationId },
        include: { jobPost: true },
      });

      if (!application) throw new Error('Application not found.');
      if (application.jobPost.status === 'CLOSED') throw new Error('Job is already closed.');

      // 1. ปิดสถานะของ Job Post นี้
      await tx.jobPost.update({
        where: { id: application.jobPostId },
        data: { status: 'CLOSED' },
      });

      // 2. อัปเดตสถานะของผู้สมัครที่ถูกเลือกเป็น 'ACCEPTED'
      const acceptedApp = await tx.jobApplication.update({
        where: { id: applicationId },
        data: { status: 'ACCEPTED' },
      });

      // 3. ปฏิเสธผู้สมัครคนอื่นๆ ทั้งหมดในงานเดียวกัน
      await tx.jobApplication.updateMany({
        where: {
          jobPostId: application.jobPostId,
          id: { not: applicationId },
        },
        data: { status: 'REJECTED' },
      });

      return acceptedApp;
    });

    res.status(200).json({ message: 'Application approved successfully!', application: result });
  } catch (error) {
    console.error('Admin approve application error:', error);
    res.status(500).json({ message: error.message || 'Error processing application.' });
  }
};

// --- เพิ่มฟังก์ชันใหม่นี้เข้าไป ---
exports.rejectApplication = async (req, res) => {
  const { applicationId } = req.params;

  try {
    // หาใบสมัครเพื่อตรวจสอบสถานะ
    const application = await prisma.jobApplication.findUnique({
      where: { id: applicationId },
      include: { jobPost: true },
    });

    if (!application) {
      return res.status(404).json({ message: 'Application not found.' });
    }
    // ป้องกันการ Reject งานที่ปิดไปแล้วหรือมีการตัดสินใจแล้ว
    if (application.jobPost.status === 'CLOSED' || application.status !== 'PENDING') {
      return res.status(400).json({ message: 'This application cannot be rejected at this time.' });
    }

    // อัปเดตสถานะเป็น REJECTED
    const rejectedApp = await prisma.jobApplication.update({
      where: { id: applicationId },
      data: { status: 'REJECTED' },
    });

    res.status(200).json({ message: 'Application rejected successfully!', application: rejectedApp });
  } catch (error) {
    console.error('Admin reject application error:', error);
    res.status(500).json({ message: 'Error processing application rejection.' });
  }
};

// --- System Settings Controllers ---

exports.getSettings = async (req, res) => {
  try {
    const settings = await prisma.systemSetting.findMany();
    const settingsMap = settings.reduce((acc, setting) => {
      acc[setting.key] = setting.value;
      return acc;
    }, {});
    res.status(200).json(settingsMap);
  } catch (error) {
    console.error('Error fetching settings:', error);
    res.status(500).json({ message: 'Error fetching settings.' });
  }
};

exports.updateSettings = async (req, res) => {
  const settingsToUpdate = req.body;
  try {
    const updatePromises = Object.entries(settingsToUpdate).map(([key, value]) =>
      prisma.systemSetting.update({
        where: { key },
        data: { value: String(value) },
      })
    );
    await Promise.all(updatePromises);
    res.status(200).json({ message: 'Settings updated successfully.' });
  } catch (error) {
    console.error('Error updating settings:', error);
    res.status(500).json({ message: 'Error updating settings.' });
  }
};