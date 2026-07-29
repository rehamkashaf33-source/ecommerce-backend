import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Category, CategoryDocument } from './schemas/category.schema';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { S3Service } from '../uploads/s3.service';
import slugify from '../../common/utils/slugify';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectModel(Category.name) private categoryModel: Model<CategoryDocument>,
    private s3Service: S3Service,
  ) {}

  async create(dto: CreateCategoryDto, file?: Express.Multer.File): Promise<CategoryDocument> {
    const slug = slugify(dto.name);
    const existing = await this.categoryModel.findOne({ slug });
    if (existing) throw new BadRequestException('A category with this name already exists');

    let imageUrl: string | undefined;
    let imageKey: string | undefined;
    if (file) {
      const uploaded = await this.s3Service.uploadFile(file, 'categories');
      imageUrl = uploaded.url;
      imageKey = uploaded.key;
    }

    const category = new this.categoryModel({ ...dto, slug, imageUrl, imageKey });
    return category.save();
  }

  async findAll(includeInactive = false): Promise<CategoryDocument[]> {
    const filter = includeInactive ? {} : { isActive: true };
    return this.categoryModel.find(filter).populate('parent', 'name slug').sort({ name: 1 }).exec();
  }

  async findById(id: string): Promise<CategoryDocument> {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Category not found');
    const category = await this.categoryModel.findById(id).populate('parent', 'name slug').exec();
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  async findBySlug(slug: string): Promise<CategoryDocument> {
    const category = await this.categoryModel.findOne({ slug }).populate('parent', 'name slug').exec();
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  async update(id: string, dto: UpdateCategoryDto, file?: Express.Multer.File): Promise<CategoryDocument> {
    const category = await this.findById(id);

    if (dto.name && dto.name !== category.name) {
      const slug = slugify(dto.name);
      const existing = await this.categoryModel.findOne({ slug, _id: { $ne: id } });
      if (existing) throw new BadRequestException('A category with this name already exists');
      category.slug = slug;
    }

    if (file) {
      if (category.imageKey) await this.s3Service.deleteFile(category.imageKey);
      const uploaded = await this.s3Service.uploadFile(file, 'categories');
      category.imageUrl = uploaded.url;
      category.imageKey = uploaded.key;
    }

    Object.assign(category, dto);
    return category.save();
  }

  async remove(id: string): Promise<void> {
    const category = await this.findById(id);
    if (category.imageKey) await this.s3Service.deleteFile(category.imageKey);
    await this.categoryModel.findByIdAndDelete(id).exec();
  }
}