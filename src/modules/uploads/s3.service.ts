import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
} from '@aws-sdk/client-s3';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class S3Service {
  private readonly logger = new Logger(S3Service.name);
  private readonly s3Client: S3Client;
  private readonly bucketName: string;
  private readonly region: string;

  constructor(private configService: ConfigService) {
    this.region = this.configService.get<string>('aws.region')!;
    this.bucketName = this.configService.get<string>('aws.bucketName')!;

    this.s3Client = new S3Client({
      region: this.region,
      credentials: {
        accessKeyId: this.configService.get<string>('aws.accessKeyId')!,
        secretAccessKey: this.configService.get<string>('aws.secretAccessKey')!,
      },
    });
  }

  async uploadFile(file: Express.Multer.File, folder = 'products'): Promise<{ url: string; key: string }> {
    try {
      const extension = file.originalname.split('.').pop();
      const key = `${folder}/${uuidv4()}.${extension}`;

      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.bucketName,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype,
        }),
      );

      const url = `https://${this.bucketName}.s3.${this.region}.amazonaws.com/${key}`;
      return { url, key };
    } catch (err) {
      this.logger.error('S3 upload failed', err as Error);
      throw new InternalServerErrorException('فشل رفع الملف، حاول مرة أخرى');
    }
  }

  async uploadMultiple(files: Express.Multer.File[], folder = 'products') {
    return Promise.all(files.map((file) => this.uploadFile(file, folder)));
  }

  async deleteFile(key: string): Promise<void> {
    try {
      await this.s3Client.send(
        new DeleteObjectCommand({ Bucket: this.bucketName, Key: key }),
      );
    } catch (err) {
      this.logger.error('S3 delete failed', err as Error);
    }
  }

  async deleteMultiple(keys: string[]): Promise<void> {
    if (!keys.length) return;
    try {
      await this.s3Client.send(
        new DeleteObjectsCommand({
          Bucket: this.bucketName,
          Delete: { Objects: keys.map((Key) => ({ Key })) },
        }),
      );
    } catch (err) {
      this.logger.error('S3 bulk delete failed', err as Error);
    }
  }

  extractKeyFromUrl(url: string): string {
    const parts = url.split(`.amazonaws.com/`);
    return parts[1] || '';
  }
}
