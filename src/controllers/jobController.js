const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const fs = require('fs');
const path = require('path');

// --- Job Category Controller ---
exports.getJobCategories = async (req, res) => {
  try {
    const categories = await prisma.jobCategory.findMany({
      orderBy: { name: 'asc' },
    });
    res.status(200).json(categories);
  } catch (error) {
    console.error("Error fetching job categories:", error);
    res.status(500).json({ message: 'Error fetching job categories.' });
  }
};

// --- Job Post Controllers (CRUD) ---
exports.createJobPost = async (req, res) => {
  const { title, description, categoryId, duration, budget, location } = req.body;
  const authorId = req.userId;
  const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;

  try {
    // แปลง budget ที่รับมาเป็น string ให้เป็น Decimal
    const budgetValue = budget ? parseFloat(budget) : null;

    const newJobPost = await prisma.jobPost.create({
      data: { 
        title, 
        description, 
        categoryId, 
        authorId, 
        imageUrl, 
        duration, 
        budget: budgetValue, 
        location 
      },
      include: { 
        author: { select: { id: true, username: true } }, 
        category: true 
      },
    });
    res.status(201).json(newJobPost);
  } catch (error) {
    console.error("Error creating job post:", error);
    res.status(500).json({ message: 'Error creating job post.' });
  }
};

exports.getAllJobPosts = async (req, res) => {
  const { categoryId } = req.query;
  const whereClause = categoryId ? { categoryId } : {};

  try {
    const jobPosts = await prisma.jobPost.findMany({
      where: whereClause,
      include: {
        author: { select: { id: true, username: true } },
        category: true,
        _count: { select: { applications: true, comments: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.status(200).json(jobPosts);
  } catch (error) {
    console.error("Error fetching job posts:", error);
    res.status(500).json({ message: 'Error fetching job posts.' });
  }
};

exports.getJobPostById = async (req, res) => {
  const { id } = req.params;
  try {
    const jobPost = await prisma.jobPost.findUnique({
      where: { id },
      include: {
        author: { select: { id: true, username: true, profileImageUrl: true } },
        category: true,
        applications: {
          include: { applicant: { select: { id: true, username: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!jobPost) {
      return res.status(404).json({ message: 'Job post not found.' });
    }
    res.status(200).json(jobPost);
  } catch (error) {
    console.error("Error fetching job post by id:", error);
    res.status(500).json({ message: 'Error fetching job post.' });
  }
};

exports.updateJobPost = async (req, res) => {
  const { id } = req.params;
  const { title, description, categoryId, duration, budget, location, status } = req.body;
  const userId = req.userId;

  try {
    const postToUpdate = await prisma.jobPost.findUnique({
      where: { id },
      select: { authorId: true },
    });

    if (!postToUpdate) {
      return res.status(404).json({ message: 'Job post not found.' });
    }

    if (postToUpdate.authorId !== userId) {
      return res.status(403).json({ message: 'You are not authorized to edit this post.' });
    }

    const budgetValue = budget ? parseFloat(budget) : undefined; // ใช้ undefined เพื่อไม่ให้อัปเดตถ้าไม่มีค่าส่งมา

    const updatedPost = await prisma.jobPost.update({
      where: { id },
      data: {
        title,
        description,
        categoryId,
        duration,
        budget: budgetValue,
        location,
        status,
      },
    });
    res.status(200).json(updatedPost);
  } catch (error) {
    console.error("Update Job Post Error:", error);
    res.status(500).json({ message: 'Error updating job post.' });
  }
};

exports.deleteJobPost = async (req, res) => {
  const { id } = req.params;
  const userId = req.userId;

  try {
    const jobPost = await prisma.jobPost.findUnique({
      where: { id },
      select: { authorId: true, imageUrl: true },
    });

    if (!jobPost) {
      return res.status(404).json({ message: 'Job post not found.' });
    }

    if (jobPost.authorId !== userId) {
      return res.status(403).json({ message: 'You are not authorized to delete this post.' });
    }

    if (jobPost.imageUrl) {
      const imagePath = path.join(__dirname, '../..', jobPost.imageUrl);
      if (fs.existsSync(imagePath)) {
        try {
          fs.unlinkSync(imagePath);
          console.log(`Successfully deleted image file: ${imagePath}`);
        } catch (fileErr) {
          console.error(`Could not delete image file, but proceeding... Path: ${imagePath}`, fileErr);
        }
      }
    }

    await prisma.jobPost.delete({ where: { id } });

    res.status(200).json({ message: 'Job post deleted successfully.' });
  } catch (error) {
    console.error('Error deleting job post:', error);
    res.status(500).json({ message: 'An error occurred while deleting the job post.' });
  }
};

// --- Job Application Controllers ---
exports.applyForJob = async (req, res) => {
  const { id: jobPostId } = req.params;
  const applicantId = req.userId;
  try {
    const jobPost = await prisma.jobPost.findUnique({
        where: {id: jobPostId },
        select: { status: true }
    });
    
    if (!jobPost || jobPost.status === 'CLOSED') {
        return res.status(400).json({ message: "This job is not accepting applications."})
    }
    
    const existingApplication = await prisma.jobApplication.findUnique({
      where: { jobPostId_applicantId: { jobPostId, applicantId } },
    });
    if (existingApplication) {
      return res.status(409).json({ message: 'You have already applied for this job.' });
    }

    const application = await prisma.jobApplication.create({
      data: { jobPostId, applicantId },
    });
    res.status(201).json(application);
  } catch (error) {
    console.error("Error applying for job:", error);
    res.status(500).json({ message: 'Error applying for job.' });
  }
};

// exports.acceptApplication = async (req, res) => {
//   const { applicationId } = req.params;
//   const ownerId = req.userId;

//   try {
//     const result = await prisma.$transaction(async (tx) => {
//       const application = await tx.jobApplication.findUnique({
//         where: { id: applicationId },
//         include: { jobPost: true },
//       });

//       if (!application) throw new Error('Application not found.');
//       if (application.jobPost.authorId !== ownerId) throw new Error('Unauthorized');
//       if (application.jobPost.status === 'CLOSED') throw new Error('Job is already closed.');

//       await tx.jobPost.update({
//         where: { id: application.jobPostId },
//         data: { status: 'CLOSED' },
//       });

//       const acceptedApp = await tx.jobApplication.update({
//         where: { id: applicationId },
//         data: { status: 'ACCEPTED' },
//       });

//       await tx.jobApplication.updateMany({
//         where: {
//           jobPostId: application.jobPostId,
//           id: { not: applicationId },
//         },
//         data: { status: 'REJECTED' },
//       });

//       return acceptedApp;
//     });

//     res.status(200).json({ message: 'Applicant hired successfully!', application: result });
//   } catch (error) {
//     console.error('Hiring process error:', error);
//     if (error.message === 'Unauthorized') return res.status(403).json({ message: 'You are not the owner of this job post.' });
//     if (error.message === 'Application not found.' || error.message === 'Job is already closed.') return res.status(404).json({ message: error.message });
//     res.status(500).json({ message: 'An error occurred while processing the application.' });
//   }
// };

// --- Comment Controllers ---
exports.getComments = async (req, res) => {
  const { id: jobPostId } = req.params;
  try {
    const comments = await prisma.comment.findMany({
      where: { jobPostId },
      include: { author: { select: { id: true, username: true, profileImageUrl: true } } },
      orderBy: { createdAt: 'asc' },
    });
    res.status(200).json(comments);
  } catch (error) {
    console.error("Error fetching comments:", error);
    res.status(500).json({ message: 'Error fetching comments.' });
  }
};

exports.addComment = async (req, res) => {
  const { id: jobPostId } = req.params;
  const { content } = req.body;
  const authorId = req.userId;

  if (!content || content.trim() === '') {
      return res.status(400).json({ message: "Comment content cannot be empty."})
  }
  
  try {
    const comment = await prisma.comment.create({
      data: { content, jobPostId, authorId },
      include: { author: { select: { id: true, username: true, profileImageUrl: true } } },
    });
    res.status(201).json(comment);
  } catch (error) {
    console.error("Error adding comment:", error);
    res.status(500).json({ message: 'Error adding comment.' });
  }
};