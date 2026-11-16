import bcrypt from 'bcrypt';
import prisma from '../config/prisma.js';

export const registerUser = async (data) => {

  // 1. Hash password
  const hashedPassword = await bcrypt.hash(data.password, 10);

  // 2. Create user
  const user = await prisma.users.create({
    data: {
      email: data.email,
      password_hash: hashedPassword,
      first_name: data.first_name,
      last_name: data.last_name,
      phone: data.phone,
      birth_year: data.birth_year,
      role: data.role
    }
  });

  return user;
};