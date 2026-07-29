import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from '../../app.module';
import { UsersService } from '../../modules/users/users.service';
import { UserRole } from '../../common/enums';

async function seedAdmin(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);
  const usersService = app.get(UsersService);
  const configService = app.get(ConfigService);

  const email = configService.get<string>('admin.email') || 'admin@ecommerce.com';
  const password = configService.get<string>('admin.password') || 'Admin@123456';

  try {
    const existing = await usersService.findByEmailWithPassword(email);
    if (existing) {
      console.log(`✅ Admin already exists: ${email}`);
    } else {
      await usersService.createUser({
        firstName: 'Super',
        lastName: 'Admin',
        email,
        password,
        role: UserRole.ADMIN,
      });
      console.log(`✅ Admin user created successfully`);
      console.log(`   Email: ${email}`);
      console.log(`   Password: ${password}`);
    }
  } catch (err) {
    console.error(' Error creating admin user:', err);
  }

  await app.close();
}

seedAdmin();