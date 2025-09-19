// src/controllers/userController.js
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

exports.getProfile = async (req, res) => {
    
     try {
        const user = await prisma.user.findUnique({
            where: { id: req.userId },
            // ใช้ select เพื่อระบุ field ที่ต้องการทั้งหมดอย่างชัดเจน
            select: {
                id: true,
                username: true,
                email: true,
                firstName: true,
                lastName: true,
                phone: true,
                address: true,
                profileImageUrl: true,
                education: true,
                experience: true,
                skills: true,
                isVerified: true,
                role: true,
                lineId: true, // <-- Prisma Client จะรู้จัก field นี้แล้ว
                createdAt: true,
                updatedAt: true
            },
        });

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }
        
        // เราไม่ต้องใช้ { password, ... } อีกต่อไป เพราะเราไม่ได้ดึง password มาตั้งแต่แรก
        res.json(user);

    } catch (error) {
        console.error("Get Profile Error:", error);
        res.status(500).json({ message: 'Server error while fetching profile.' });
    }
};

exports.updateProfile = async (req, res) => {
    const userId = req.userId;
    // รับข้อมูลเฉพาะ field ที่อนุญาตให้อัปเดต
    const { 
        firstName, 
        lastName, 
        phone, 
        address, 
        education, 
        experience, 
        skills,
        lineId 
    } = req.body;

    try {
        // อัปเดตข้อมูลพื้นฐานของ User
        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: {
                firstName,
                lastName,
                phone,
                address,
                education,
                experience,
                skills,
                lineId    
            },
        });
        
        // ดึงข้อมูล User ทั้งหมดอีกครั้งเพื่อส่งกลับ (ไม่รวม password)
        const { password, ...userForClient } = updatedUser;
        
        res.json({ message: 'Profile updated successfully', user: userForClient });

    } catch (error) {
         console.error("Update Profile Error:", error); // <-- Log error ที่เกิดขึ้นจริง
        res.status(500).json({ message: 'Error updating profile' });
    }
};


    
// --- END: แก้ไขฟังก์ชัน updateProfile ---

exports.uploadProfilePicture = async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded.' });
    }
    try {
        const relativePath = `/uploads/${req.file.filename}`;

        const updatedUser = await prisma.user.update({
            where: { id: req.userId },
            data: { profileImageUrl: relativePath }, // เก็บแค่ Relative Path
        });
        
        // แปลง path เป็น Full URL ก่อนส่งกลับ
        updatedUser.profileImageUrl = createFullImageUrl(req, updatedUser.profileImageUrl);

        const { password: _, ...userToReturn } = updatedUser;

        res.status(200).json({
            message: 'Profile picture uploaded!',
            user: userToReturn, // ส่งข้อมูล user ที่อัปเดตแล้วและมี Full URL กลับไป
        });

    } catch (error) {
        console.error("[UPLOAD ERROR]", error);
        res.status(500).json({ message: 'Server error during file upload.', details: error.message });
    }
};

// ฟังก์ชันสำหรับสร้าง Full URL (แยกออกมาเพื่อใช้ซ้ำ)
const createFullImageUrl = (req, path) => {
    if (!path || path.startsWith('http')) {
        return path; // ถ้าไม่มี path หรือเป็น Full URL อยู่แล้ว ก็ไม่ต้องทำอะไร
    }
    const apiBaseUrl = process.env.API_BASE_URL || `${req.protocol}://${req.get('host')}`;
    return `${apiBaseUrl}${path}`;
};

// ... (ฟังก์ชันเดิม เช่น getProfile, updateProfile) ...

exports.getMyApplications = async (req, res) => {
  try {
    const applications = await prisma.jobApplication.findMany({
      where: { applicantId: req.userId },
      include: {
        jobPost: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.status(200).json(applications);
  } catch (error) {
    console.error("Error fetching user's applications:", error);
    res.status(500).json({ message: "Error fetching user's applications." });
  }
};